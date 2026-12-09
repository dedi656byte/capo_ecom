'use strict';

const express = require('express');
const crypto = require('crypto');
const path = require('path');
const { Pool } = require('pg');
const SEED = require('./seed');

const PORT = process.env.PORT || 3000;
const PROD = process.env.NODE_ENV === 'production';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const COOKIE = 'boutique_session';
const SESSION_MS = 7 * 24 * 3600 * 1000;
const HEX32 = /^[0-9a-f]{32}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const STATUSES = ['nouvelle', 'confirmee', 'expediee', 'livree', 'annulee'];

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL manque : indiquez l’adresse de la base PostgreSQL.');
  process.exit(1);
}
if (!ADMIN_PASSWORD) console.warn('ADMIN_PASSWORD manque : personne ne pourra se connecter à l’administration.');
else if (ADMIN_PASSWORD.length < 10) console.warn('ADMIN_PASSWORD est court : choisissez au moins 10 caractères.');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined
});

const SCHEMA = `
CREATE TABLE IF NOT EXISTS products (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  price integer NOT NULL DEFAULT 0,
  compare_price integer,
  category text NOT NULL DEFAULT 'Divers',
  stock integer NOT NULL DEFAULT 0,
  track_stock boolean NOT NULL DEFAULT true,
  images text[] NOT NULL DEFAULT '{}',
  active boolean NOT NULL DEFAULT true,
  featured boolean NOT NULL DEFAULT false,
  sort bigint NOT NULL DEFAULT 0,
  created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS images (
  id text PRIMARY KEY,
  type text NOT NULL,
  data bytea NOT NULL,
  created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
  id serial PRIMARY KEY,
  code text UNIQUE,
  customer_name text NOT NULL,
  phone text NOT NULL,
  email text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  delivery text NOT NULL,
  payment text NOT NULL,
  paid boolean NOT NULL DEFAULT false,
  subtotal integer NOT NULL,
  delivery_fee integer NOT NULL DEFAULT 0,
  total integer NOT NULL,
  status text NOT NULL DEFAULT 'nouvelle',
  items jsonb NOT NULL,
  created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_created_idx ON orders (created DESC);
CREATE INDEX IF NOT EXISTS products_active_idx ON products (active, sort);`;

const DEFAULT_SETTINGS = {
  shopName: 'Maison Adjoua',
  tagline: 'Mode, beauté et décoration faites main en Côte d’Ivoire.',
  phone: '+225 07 00 00 00 00',
  whatsapp: '2250700000000',
  email: '',
  address: 'Riviera Palmeraie, Cocody, Abidjan',
  hours: 'Lundi au samedi, 9h à 19h',
  deliveryFee: 2000,
  freeDeliveryFrom: 50000,
  pickupEnabled: true,
  mobileMoneyInfo: 'Orange Money, MTN, Moov ou Wave au 07 00 00 00 00 (Maison Adjoua). Indiquez votre numéro de commande en référence.',
  announcement: 'Livraison offerte dès 50 000 FCFA à Abidjan | Commande simple et rapide sur WhatsApp | Produits sélectionnés avec soin',
  aboutText: 'Nous réunissons des artisans de Côte d’Ivoire autour de pièces faites main : tissus wax, maroquinerie, soins au karité et objets pour la maison. Chaque produit est choisi pour sa qualité et son histoire.',
  heroImage: '',
  aboutImage: ''
};
const STR_FIELDS = {
  shopName: 60, tagline: 140, phone: 30, email: 120, address: 160, hours: 120,
  mobileMoneyInfo: 300, announcement: 500, aboutText: 800
};
const INT_FIELDS = { deliveryFee: [0, 1000000], freeDeliveryFrom: [0, 100000000] };

async function getSettings() {
  const r = await pool.query("SELECT value FROM settings WHERE key = 'shop'");
  return Object.assign({}, DEFAULT_SETTINGS, r.rowCount ? r.rows[0].value : {});
}

async function initDb() {
  await pool.query(SCHEMA);
  const done = await pool.query("SELECT 1 FROM settings WHERE key = 'seeded'");
  if (done.rowCount) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const n = await client.query('SELECT count(*)::int AS c FROM products');
    if (n.rows[0].c === 0) {
      for (const p of SEED) {
        await client.query(
          'INSERT INTO products (id, name, description, price, compare_price, category, stock, featured, sort) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
          [p.id, p.name, p.description, p.price, p.comparePrice, p.category, p.stock, p.featured, p.sort]
        );
      }
    }
    await client.query("INSERT INTO settings (key, value) VALUES ('seeded', 'true') ON CONFLICT (key) DO NOTHING");
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

/* ---------- Session administrateur ---------- */
function sign(v) { return crypto.createHmac('sha256', SESSION_SECRET).update(v).digest('base64url'); }
function makeSession() { const v = String(Date.now() + SESSION_MS); return v + '.' + sign(v); }
function isAdmin(req) {
  const m = new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]+)').exec(req.headers.cookie || '');
  if (!m) return false;
  const parts = m[1].split('.');
  if (parts.length !== 2) return false;
  try {
    if (!crypto.timingSafeEqual(Buffer.from(parts[1]), Buffer.from(sign(parts[0])))) return false;
  } catch (e) { return false; }
  return Number(parts[0]) > Date.now();
}
function cookieHeader(value, maxAgeSec) {
  return COOKIE + '=' + value + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' + maxAgeSec + (PROD ? '; Secure' : '');
}
function requireAdmin(req, res, next) {
  if (!isAdmin(req)) return res.status(401).json({ error: 'Connexion requise.' });
  next();
}

const hits = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  const a = hits.get(key);
  if (!a || a.reset < now) { hits.set(key, { n: 1, reset: now + windowMs }); return false; }
  a.n += 1;
  return a.n > max;
}
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (v.reset < now) hits.delete(k); }, 600000).unref();

/* ---------- Validation ---------- */
class HttpError extends Error {
  constructor(msg, status) { super(msg); this.status = status || 400; }
}
function bad(msg, status) { throw new HttpError(msg, status); }
const str = (v, max, label, required) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) bad(label + ' manquant.');
  if (s.length > max) bad(label + ' trop long.');
  return s;
};
const intIn = (v, min, max, label) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) bad(label + ' invalide.');
  return n;
};
const digitsOf = (v) => String(v || '').replace(/\D/g, '');

function cleanProduct(b, partial) {
  if (!b || typeof b !== 'object') bad('Données invalides.');
  const has = (k) => Object.prototype.hasOwnProperty.call(b, k);
  const o = {};
  if (has('name') || !partial) o.name = str(b.name, 120, 'Nom', true);
  if (has('category') || !partial) o.category = str(b.category, 40, 'Catégorie', true);
  if (has('description')) o.description = str(b.description, 2000, 'Description');
  else if (!partial) o.description = '';
  if (has('price') || !partial) o.price = intIn(b.price, 0, 100000000, 'Prix');
  if (has('comparePrice')) {
    if (b.comparePrice === null || b.comparePrice === '' || b.comparePrice === undefined) o.compare_price = null;
    else o.compare_price = intIn(b.comparePrice, 0, 100000000, 'Prix barré');
  } else if (!partial) o.compare_price = null;
  if (has('trackStock')) o.track_stock = b.trackStock === true;
  else if (!partial) o.track_stock = true;
  if (has('stock') || !partial) o.stock = intIn(b.stock === undefined ? 0 : b.stock, 0, 1000000, 'Stock');
  if (has('active')) o.active = b.active === true;
  else if (!partial) o.active = true;
  if (has('featured')) o.featured = b.featured === true;
  else if (!partial) o.featured = false;
  if (has('order')) o.sort = intIn(b.order, 0, 9007199254740, 'Ordre');
  else if (!partial) o.sort = Date.now();
  if (has('images')) {
    if (!Array.isArray(b.images) || b.images.length > 6 || b.images.some((x) => typeof x !== 'string' || !HEX32.test(x))) bad('Images invalides.');
    o.images = b.images;
  } else if (!partial) o.images = [];
  if (o.compare_price != null && o.price != null && o.compare_price <= o.price) {
    // un prix barré n'a de sens que s'il est supérieur au prix de vente
    if (has('comparePrice') && b.comparePrice !== null && b.comparePrice !== '') bad('Le prix barré doit être supérieur au prix de vente.');
  }
  return o;
}

function productOut(r, admin) {
  const soldOut = r.track_stock && r.stock <= 0;
  const out = {
    id: r.id, name: r.name, description: r.description, price: r.price,
    comparePrice: r.compare_price, category: r.category, images: r.images,
    featured: r.featured, order: Number(r.sort), soldOut,
    lowStock: r.track_stock && r.stock > 0 && r.stock <= 5 ? r.stock : null,
    maxQty: r.track_stock ? Math.max(0, r.stock) : null
  };
  if (admin) {
    out.stock = r.stock; out.trackStock = r.track_stock; out.active = r.active;
    out.created = r.created;
  }
  return out;
}

async function upsertProduct(id, o) {
  const cols = Object.keys(o);
  const sql =
    'INSERT INTO products (id, ' + cols.join(', ') + ') VALUES ($1, ' + cols.map((_, i) => '$' + (i + 2)).join(', ') + ') ' +
    'ON CONFLICT (id) DO UPDATE SET ' + cols.map((c) => c + ' = EXCLUDED.' + c).join(', ') + ' RETURNING *';
  return (await pool.query(sql, [id].concat(cols.map((c) => o[c])))).rows[0];
}

function sniffImage(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length > 8 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length > 6 && buf.slice(0, 4).toString('latin1') === 'GIF8') return 'image/gif';
  if (buf.length > 12 && buf.slice(0, 4).toString('latin1') === 'RIFF' && buf.slice(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function orderOut(r) {
  return {
    id: r.id, code: r.code, name: r.customer_name, phone: r.phone, email: r.email,
    address: r.address, city: r.city, note: r.note, delivery: r.delivery, payment: r.payment,
    paid: r.paid, subtotal: r.subtotal, deliveryFee: r.delivery_fee, total: r.total,
    status: r.status, items: r.items, created: r.created
  };
}

function deliveryFor(s, subtotal, delivery) {
  if (delivery === 'retrait') return 0;
  if (s.freeDeliveryFrom > 0 && subtotal >= s.freeDeliveryFrom) return 0;
  return s.deliveryFee;
}

/* ---------- Application ---------- */
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
    "font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
  );
  if (req.path.startsWith('/admin') || req.path.startsWith('/api/admin')) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

app.get('/healthz', wrap(async (req, res) => { await pool.query('SELECT 1'); res.json({ ok: true }); }));

app.get('/api/me', (req, res) => { res.setHeader('Cache-Control', 'no-store'); res.json({ admin: isAdmin(req) }); });

app.post('/api/login', express.json({ limit: '2kb' }), (req, res) => {
  const ip = req.ip || 'inconnu';
  if (limited('login:' + ip, 8, 10 * 60 * 1000)) return res.status(429).json({ error: 'Trop d’essais. Réessayez dans quelques minutes.' });
  const pw = req.body && typeof req.body.password === 'string' ? req.body.password : '';
  const a = crypto.createHash('sha256').update(pw).digest();
  const b = crypto.createHash('sha256').update(ADMIN_PASSWORD).digest();
  if (!ADMIN_PASSWORD || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'Mot de passe incorrect.' });
  res.setHeader('Set-Cookie', cookieHeader(makeSession(), SESSION_MS / 1000));
  res.json({ admin: true });
});
app.post('/api/logout', (req, res) => {
  res.setHeader('Set-Cookie', cookieHeader('', 0));
  res.json({ admin: false });
});

/* ----- Boutique (public) ----- */
app.get('/api/shop', wrap(async (req, res) => {
  const s = await getSettings();
  const c = await pool.query('SELECT category, count(*)::int AS n FROM products WHERE active GROUP BY category ORDER BY category');
  res.setHeader('Cache-Control', 'no-store');
  res.json({ settings: s, categories: c.rows });
}));

app.get('/api/products', wrap(async (req, res) => {
  const where = ['active'], params = [];
  if (typeof req.query.cat === 'string' && req.query.cat) { params.push(req.query.cat.slice(0, 40)); where.push('category = $' + params.length); }
  if (typeof req.query.q === 'string' && req.query.q.trim()) {
    const q = req.query.q.trim().slice(0, 60).replace(/[\\%_]/g, (m) => '\\' + m);
    params.push('%' + q + '%'); where.push('(name ILIKE $' + params.length + ' OR description ILIKE $' + params.length + ')');
  }
  if (typeof req.query.ids === 'string' && req.query.ids) {
    const ids = req.query.ids.split(',').filter((x) => ID_RE.test(x)).slice(0, 30);
    params.push(ids); where.push('id = ANY($' + params.length + ')');
  }
  if (req.query.featured === '1') where.push('featured');
  const orders = { new: 'created DESC', price_asc: 'price ASC, name', price_desc: 'price DESC, name' };
  const order = orders[req.query.sort] || 'sort, name';
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 200);
  const r = await pool.query('SELECT * FROM products WHERE ' + where.join(' AND ') + ' ORDER BY ' + order + ' LIMIT ' + limit, params);
  res.setHeader('Cache-Control', 'no-store');
  res.json(r.rows.map((p) => productOut(p, false)));
}));

app.get('/api/products/:id', wrap(async (req, res) => {
  if (!ID_RE.test(req.params.id)) return res.status(404).json({ error: 'Produit introuvable.' });
  const r = await pool.query('SELECT * FROM products WHERE id = $1 AND active', [req.params.id]);
  if (!r.rowCount) return res.status(404).json({ error: 'Produit introuvable.' });
  res.setHeader('Cache-Control', 'no-store');
  res.json(productOut(r.rows[0], false));
}));

app.post('/api/orders', express.json({ limit: '32kb' }), wrap(async (req, res) => {
  if (limited('order:' + req.ip, 12, 3600 * 1000)) bad('Trop de commandes depuis cette connexion. Réessayez plus tard.', 429);
  const b = req.body || {};
  const s = await getSettings();

  if (!Array.isArray(b.items) || !b.items.length || b.items.length > 30) bad('Votre panier est vide.');
  const want = new Map();
  for (const it of b.items) {
    if (!it || typeof it.id !== 'string' || !ID_RE.test(it.id)) bad('Panier invalide.');
    const q = intIn(it.qty, 1, 99, 'Quantité');
    want.set(it.id, (want.get(it.id) || 0) + q);
  }

  const c = b.customer || {};
  const name = str(c.name, 80, 'Nom', true);
  if (name.length < 2) bad('Nom trop court.');
  const phone = str(c.phone, 30, 'Téléphone', true);
  const digits = digitsOf(phone);
  if (digits.length < 8 || digits.length > 15) bad('Numéro de téléphone invalide.');
  const email = str(c.email, 120, 'E-mail');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) bad('Adresse e-mail invalide.');
  const note = str(c.note, 300, 'Note');
  const delivery = b.delivery === 'retrait' ? 'retrait' : 'livraison';
  if (delivery === 'retrait' && !s.pickupEnabled) bad('Le retrait en boutique n’est pas proposé.');
  const payment = b.payment === 'mobile' ? 'mobile' : 'cash';
  let address = '', city = '';
  if (delivery === 'livraison') {
    address = str(c.address, 200, 'Adresse', true);
    if (address.length < 5) bad('Adresse trop courte. Indiquez le quartier et un repère.');
    city = str(c.city, 60, 'Ville', true);
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await client.query('SELECT * FROM products WHERE id = ANY($1) ORDER BY id FOR UPDATE', [[...want.keys()]]);
    const byId = new Map(r.rows.map((p) => [p.id, p]));
    const lines = [];
    let subtotal = 0;
    for (const [id, qty] of want) {
      const p = byId.get(id);
      if (!p || !p.active) bad('Un article de votre panier n’est plus disponible. Mettez votre panier à jour.', 409);
      if (p.track_stock && p.stock < qty) {
        bad(p.stock > 0 ? 'Il ne reste que ' + p.stock + ' « ' + p.name + ' » en stock.' : '« ' + p.name + ' » est épuisé.', 409);
      }
      lines.push({ id, name: p.name, price: p.price, qty, image: p.images[0] || '' });
      subtotal += p.price * qty;
    }
    const fee = deliveryFor(s, subtotal, delivery);
    const total = subtotal + fee;
    const ins = await client.query(
      'INSERT INTO orders (customer_name, phone, email, address, city, note, delivery, payment, subtotal, delivery_fee, total, items) ' +
      'VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id',
      [name, phone, email, address, city, note, delivery, payment, subtotal, fee, total, JSON.stringify(lines)]
    );
    const code = 'CMD-' + (1000 + ins.rows[0].id);
    await client.query('UPDATE orders SET code = $1 WHERE id = $2', [code, ins.rows[0].id]);
    for (const l of lines) await client.query('UPDATE products SET stock = stock - $1 WHERE id = $2 AND track_stock', [l.qty, l.id]);
    await client.query('COMMIT');
    res.status(201).json({
      code, status: 'nouvelle', delivery, payment, subtotal, deliveryFee: fee, total, items: lines,
      name, phone
    });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}));

app.get('/api/orders/lookup', wrap(async (req, res) => {
  if (limited('lookup:' + req.ip, 20, 10 * 60 * 1000)) bad('Trop d’essais. Réessayez dans quelques minutes.', 429);
  const code = typeof req.query.code === 'string' ? req.query.code.trim().toUpperCase().slice(0, 20) : '';
  const phone = digitsOf(req.query.phone).slice(-8);
  if (!code || phone.length < 8) bad('Indiquez le numéro de commande et le téléphone utilisé.');
  const r = await pool.query('SELECT * FROM orders WHERE code = $1', [code]);
  const o = r.rows[0];
  if (!o || digitsOf(o.phone).slice(-8) !== phone) return res.status(404).json({ error: 'Aucune commande ne correspond à ces informations.' });
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    code: o.code, status: o.status, paid: o.paid, payment: o.payment, delivery: o.delivery,
    subtotal: o.subtotal, deliveryFee: o.delivery_fee, total: o.total, items: o.items, created: o.created
  });
}));

app.get('/_blob/:id', wrap(async (req, res) => {
  if (!HEX32.test(req.params.id)) return res.status(404).end();
  const r = await pool.query('SELECT type, data FROM images WHERE id = $1', [req.params.id]);
  if (!r.rowCount) return res.status(404).end();
  res.setHeader('Content-Type', r.rows[0].type);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.end(r.rows[0].data);
}));

/* ----- Administration ----- */
const admin = express.Router();
admin.use(requireAdmin);
admin.use((req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

admin.get('/stats', wrap(async (req, res) => {
  const o = await pool.query(
    "SELECT count(*)::int AS total, " +
    "count(*) FILTER (WHERE status = 'nouvelle')::int AS nouvelles, " +
    "COALESCE(sum(total) FILTER (WHERE status <> 'annulee'), 0)::bigint AS revenue, " +
    "COALESCE(sum(total) FILTER (WHERE status <> 'annulee' AND created > now() - interval '30 days'), 0)::bigint AS revenue30 FROM orders"
  );
  const p = await pool.query('SELECT count(*) FILTER (WHERE active)::int AS actifs, count(*)::int AS total FROM products');
  const low = await pool.query('SELECT id, name, stock FROM products WHERE active AND track_stock AND stock <= 3 ORDER BY stock, name LIMIT 10');
  res.json({
    orders: { total: o.rows[0].total, nouvelles: o.rows[0].nouvelles, revenue: Number(o.rows[0].revenue), revenue30: Number(o.rows[0].revenue30) },
    products: p.rows[0], lowStock: low.rows
  });
}));

admin.get('/products', wrap(async (req, res) => {
  const r = await pool.query('SELECT * FROM products ORDER BY sort, name');
  res.json(r.rows.map((p) => productOut(p, true)));
}));
admin.post('/products', express.json({ limit: '16kb' }), wrap(async (req, res) => {
  const o = cleanProduct(req.body, false);
  res.status(201).json(productOut(await upsertProduct(crypto.randomUUID(), o), true));
}));
admin.put('/products/:id', express.json({ limit: '16kb' }), wrap(async (req, res) => {
  if (!ID_RE.test(req.params.id)) bad('Identifiant invalide.');
  res.json(productOut(await upsertProduct(req.params.id, cleanProduct(req.body, false)), true));
}));
admin.patch('/products/:id', express.json({ limit: '16kb' }), wrap(async (req, res) => {
  if (!ID_RE.test(req.params.id)) bad('Identifiant invalide.');
  const o = cleanProduct(req.body, true);
  const cols = Object.keys(o);
  if (!cols.length) bad('Rien à modifier.');
  const r = await pool.query(
    'UPDATE products SET ' + cols.map((c, i) => c + ' = $' + (i + 2)).join(', ') + ' WHERE id = $1 RETURNING *',
    [req.params.id].concat(cols.map((c) => o[c]))
  );
  if (!r.rowCount) return res.status(404).json({ error: 'Produit introuvable.' });
  res.json(productOut(r.rows[0], true));
}));
admin.delete('/products/:id', wrap(async (req, res) => {
  if (!ID_RE.test(req.params.id)) bad('Identifiant invalide.');
  await pool.query('DELETE FROM products WHERE id = $1', [req.params.id]);
  res.status(204).end();
}));

admin.get('/orders', wrap(async (req, res) => {
  const r = await pool.query('SELECT * FROM orders ORDER BY created DESC LIMIT 500');
  res.json(r.rows.map(orderOut));
}));

admin.patch('/orders/:id', express.json({ limit: '2kb' }), wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) bad('Commande invalide.');
  const b = req.body || {};
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cur = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [id]);
    if (!cur.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Commande introuvable.' }); }
    const o = cur.rows[0];
    let status = o.status, paid = o.paid;
    if (b.status !== undefined) {
      if (!STATUSES.includes(b.status)) bad('Statut invalide.');
      if (o.status === 'annulee' && b.status !== 'annulee') bad('Une commande annulée ne peut pas être rouverte.');
      if (b.status === 'annulee' && o.status !== 'annulee') {
        for (const l of o.items) await client.query('UPDATE products SET stock = stock + $1 WHERE id = $2 AND track_stock', [l.qty, l.id]);
      }
      status = b.status;
    }
    if (b.paid !== undefined) paid = b.paid === true;
    const r = await client.query('UPDATE orders SET status = $1, paid = $2 WHERE id = $3 RETURNING *', [status, paid, id]);
    await client.query('COMMIT');
    res.json(orderOut(r.rows[0]));
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}));

function csvCell(v) {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
admin.get('/orders.csv', wrap(async (req, res) => {
  const r = await pool.query('SELECT * FROM orders ORDER BY created DESC');
  const head = ['Commande', 'Date', 'Statut', 'Client', 'Téléphone', 'E-mail', 'Ville', 'Adresse', 'Livraison', 'Paiement', 'Payée', 'Sous-total', 'Frais de livraison', 'Total', 'Articles', 'Note'];
  const rows = r.rows.map((o) => [
    o.code, new Date(o.created).toISOString(), o.status, o.customer_name, o.phone, o.email, o.city, o.address,
    o.delivery === 'retrait' ? 'Retrait' : 'Livraison', o.payment === 'mobile' ? 'Mobile Money' : 'À la livraison', o.paid ? 'oui' : 'non',
    o.subtotal, o.delivery_fee, o.total, o.items.map((i) => i.qty + ' x ' + i.name).join(' | '), o.note
  ]);
  const csv = '﻿' + [head].concat(rows).map((row) => row.map(csvCell).join(';')).join('\r\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="commandes.csv"');
  res.send(csv);
}));

admin.get('/settings', wrap(async (req, res) => { res.json(await getSettings()); }));
admin.put('/settings', express.json({ limit: '8kb' }), wrap(async (req, res) => {
  const b = req.body || {};
  const cur = await getSettings();
  const out = Object.assign({}, cur);
  for (const k of Object.keys(STR_FIELDS)) {
    if (Object.prototype.hasOwnProperty.call(b, k)) out[k] = str(b[k], STR_FIELDS[k], k, k === 'shopName');
  }
  for (const k of Object.keys(INT_FIELDS)) {
    if (Object.prototype.hasOwnProperty.call(b, k)) out[k] = intIn(b[k], INT_FIELDS[k][0], INT_FIELDS[k][1], k);
  }
  if (Object.prototype.hasOwnProperty.call(b, 'pickupEnabled')) out.pickupEnabled = b.pickupEnabled === true;
  if (Object.prototype.hasOwnProperty.call(b, 'whatsapp')) {
    const d = digitsOf(b.whatsapp);
    if (d && (d.length < 8 || d.length > 15)) bad('Numéro WhatsApp invalide. Format international, par exemple 2250700000000.');
    out.whatsapp = d;
  }
  for (const k of ['heroImage', 'aboutImage']) {
    if (Object.prototype.hasOwnProperty.call(b, k)) {
      const v = typeof b[k] === 'string' ? b[k] : '';
      if (v && !HEX32.test(v)) bad('Image invalide.');
      out[k] = v;
    }
  }
  await pool.query(
    "INSERT INTO settings (key, value) VALUES ('shop', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
    [JSON.stringify(out)]
  );
  res.json(out);
}));

admin.post('/upload',
  express.raw({ type: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'], limit: '8mb' }),
  wrap(async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !req.body.length) bad('Envoyez une image JPG, PNG, WebP ou GIF.', 415);
    const type = sniffImage(req.body);
    if (!type) bad('Format d’image non reconnu.', 415);
    const id = crypto.randomBytes(16).toString('hex');
    await pool.query('INSERT INTO images (id, type, data) VALUES ($1, $2, $3)', [id, type, req.body]);
    res.status(201).json({ id });
  })
);
app.use('/api/admin', admin);

app.use(express.static(path.join(__dirname, 'public'), { maxAge: '5m', extensions: ['html'] }));

app.use((err, req, res, next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'Fichier trop volumineux.' });
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Requête invalide.' });
  if (err && err.type === 'entity.verify.failed') return res.status(400).json({ error: 'Requête invalide.' });
  console.error(err);
  res.status(500).json({ error: 'Erreur du serveur.' });
});

initDb()
  .then(() => app.listen(PORT, () => console.log('Boutique prête sur le port ' + PORT)))
  .catch((e) => { console.error('Démarrage impossible :', e.message); process.exit(1); });
