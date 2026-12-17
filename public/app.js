/* Boutique en ligne : navigation par hash, panier en localStorage, commande, suivi. */
(function () {
  'use strict';
  var h = C.h, app = C.$('#app');
  var shop = { settings: {}, categories: [] };
  var CART_KEY = 'cart_v1', ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
  var STEPS = [['nouvelle', 'Reçue'], ['confirmee', 'Confirmée'], ['expediee', 'Expédiée'], ['livree', 'Livrée']];

  /* ---------- Panier ---------- */
  function readCart() {
    try {
      var a = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
      return Array.isArray(a) ? a.filter(function (l) { return l && ID_RE.test(String(l.id)) && +l.qty > 0; }).map(function (l) { return { id: String(l.id), qty: Math.min(99, Math.floor(+l.qty)) }; }) : [];
    } catch (e) { return []; }
  }
  function saveCart(c) { try { localStorage.setItem(CART_KEY, JSON.stringify(c)); } catch (e) { /* stockage indisponible */ } badge(); }
  function cartCount() { return readCart().reduce(function (n, l) { return n + l.qty; }, 0); }
  function badge() { var b = C.$('#cart-n'), n = cartCount(), old = b.textContent; b.textContent = n; b.hidden = n === 0; if (String(n) !== old) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); } }
  function addToCart(id, qty, max) {
    var c = readCart(), l = c.filter(function (x) { return x.id === id; })[0];
    if (l) l.qty = Math.min(max || 99, l.qty + qty); else c.push({ id: id, qty: Math.min(max || 99, qty) });
    saveCart(c);
  }
  function setQty(id, qty) {
    var c = readCart().filter(function (l) { return l.id !== id || qty > 0; });
    c.forEach(function (l) { if (l.id === id) l.qty = qty; });
    saveCart(c);
  }

  /* Recharge les produits du panier depuis le serveur : prix, stock et disponibilité à jour. */
  function loadCartLines() {
    var cart = readCart();
    if (!cart.length) return Promise.resolve([]);
    return C.api('GET', '/api/products?limit=200&ids=' + cart.map(function (l) { return encodeURIComponent(l.id); }).join('%2C')).then(function (list) {
      var by = {};
      list.forEach(function (p) { by[p.id] = p; });
      return cart.map(function (l) {
        var p = by[l.id];
        if (!p || p.soldOut) return { id: l.id, qty: l.qty, p: p || null, gone: true };
        return { id: l.id, qty: Math.min(l.qty, p.maxQty || 99), p: p, gone: false, clamped: l.qty > (p.maxQty || 99) };
      });
    });
  }

  /* ---------- Utilitaires d'affichage ---------- */
  function setTitle(t) { document.title = t ? t + ' · ' + (shop.settings.shopName || '') : (shop.settings.shopName || 'Boutique'); }
  function view(node, title) {
    app.replaceChildren(node);
    setTitle(title);
    window.scrollTo(0, 0);
    app.focus({ preventScroll: true });
    reveal();
  }
  var RV = '.sec-head, .page-title, .cat, .card, .about > *, .form-block, .panel-navy, .card-white, .chan, .line, .summary, .infol';
  var io = null;
  function reveal() {
    var els = C.$$(RV, app);
    if (!('IntersectionObserver' in window)) { els.forEach(function (e) { e.classList.add('rv', 'in'); }); return; }
    if (!io) io = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }); }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
    els.forEach(function (e, i) { e.style.setProperty('--i', String(Math.min(i % 4, 3))); e.classList.add('rv'); io.observe(e); });
  }
  function loading() { app.replaceChildren(h('p', { class: 'wrap loading' }, 'Chargement…')); }
  function failure(e) {
    view(h('div', { class: 'wrap page' }, h('h1', { class: 'page-title' }, 'Oups'), h('p', { class: 'alert', role: 'alert' }, e.message || 'Erreur.'), h('p', null, h('a', { class: 'btn btn-primary', href: '#/boutique' }, 'Retour à la boutique'))), 'Erreur');
  }
  function digits(s) { return String(s || '').replace(/\D/g, ''); }
  function priceEl(p) {
    return h('span', { class: 'price' }, C.fcfa(p.price), p.comparePrice > p.price ? h('s', null, C.fcfa(p.comparePrice)) : null);
  }
  function card(p) {
    var promo = p.comparePrice > p.price ? '-' + Math.round((1 - p.price / p.comparePrice) * 100) + ' %' : null;
    return h('article', { class: 'card' },
      h('a', { class: 'card-link', href: '#/produit/' + p.id },
        h('div', { class: 'media' }, C.productImg(p, 0),
          h('div', { class: 'badges' }, p.soldOut ? h('span', { class: 'badge dark' }, 'Épuisé') : promo ? h('span', { class: 'badge' }, promo) : p.lowStock ? h('span', { class: 'badge' }, 'Dernières pièces') : null)),
        h('span', { class: 'cat-name' }, p.category),
        h('h3', null, p.name),
        priceEl(p)));
  }
  function qtyBox(value, max, onChange) {
    var out = h('output', { 'aria-live': 'polite' }, value), v = value;
    var minus = h('button', { type: 'button', 'aria-label': 'Diminuer la quantité' }, '−');
    var plus = h('button', { type: 'button', 'aria-label': 'Augmenter la quantité' }, '+');
    function sync() { out.textContent = v; minus.disabled = v <= 1; plus.disabled = v >= max; }
    minus.addEventListener('click', function () { if (v > 1) { v--; sync(); onChange(v); } });
    plus.addEventListener('click', function () { if (v < max) { v++; sync(); onChange(v); } });
    sync();
    var box = h('div', { class: 'qty' }, minus, out, plus);
    box.get = function () { return v; };
    return box;
  }

  /* ---------- Vues ---------- */
  function home() {
    var s = shop.settings;
    return Promise.all([C.api('GET', '/api/products?featured=1&limit=8'), C.api('GET', '/api/products?sort=new&limit=8')]).then(function (r) {
      var feat = r[0].length ? r[0] : r[1];
      var hero = h('section', { class: 'hero' },
        C.HEX32.test(s.heroImage || '') ? h('img', { class: 'hero-img', src: C.blob(s.heroImage), alt: '' }) : null,
        h('div', { class: 'hero-shade' }),
        h('div', { class: 'wrap hero-inner' }, h('div', { class: 'hero-in' },
          h('h1', null, s.tagline || s.shopName || 'Boutique'),
          h('p', { class: 'lead' }, s.shopName ? 'Bienvenue chez ' + s.shopName + '. Commandez en quelques clics, nous finalisons avec vous sur WhatsApp.' : ''),
          h('div', { class: 'hero-actions' },
            h('a', { class: 'btn btn-primary', href: '#/boutique' }, 'Voir les produits'),
            h('a', { class: 'btn btn-ghost', href: '#/suivi' }, 'Suivre ma commande')))));
      var best = h('section', { class: 'sec alt' }, h('div', { class: 'wrap' },
        h('div', { class: 'sec-head' }, h('div', null, h('span', { class: 'eyebrow' }, 'Sélection'), h('h2', null, 'Nos produits phares')), h('a', { href: '#/boutique' }, 'Voir tout le catalogue →')),
        feat.length ? h('div', { class: 'grid' }, feat.map(card)) : h('p', { class: 'empty' }, 'Les premiers produits arrivent bientôt.')));
      var cats = shop.categories.length ? h('section', { class: 'sec' }, h('div', { class: 'wrap' },
        h('div', { class: 'sec-head' }, h('div', null, h('span', { class: 'eyebrow' }, 'Catégories'), h('h2', null, 'Nos gammes'))),
        h('div', { class: 'cats' }, shop.categories.map(function (c) {
          return h('a', { class: 'cat', href: '#/boutique?cat=' + encodeURIComponent(c.category) }, h('strong', null, c.category), h('span', null, c.n + (c.n > 1 ? ' articles' : ' article') + ' · Découvrir'));
        })))) : null;
      var about = s.aboutText ? h('section', { class: 'sec alt' }, h('div', { class: 'wrap about' },
        h('div', null, h('span', { class: 'eyebrow' }, 'À propos'), h('h2', null, 'Notre histoire'), s.aboutText.split(/\n{2,}/).map(function (t) { return h('p', null, t); })),
        h('div', { class: 'about-fig' }, C.HEX32.test(s.aboutImage || '') ? h('img', { src: C.blob(s.aboutImage), alt: '', loading: 'lazy' }) : C.ph(s.shopName || 'M')))) : null;
      view(h('div', null, hero, best, cats, about), '');
    });
  }

  function catalog(q) {
    var cat = q.cat || '', term = q.q || '', sort = q.sort || 'new';
    var url = '/api/products?limit=200&sort=' + encodeURIComponent(sort) + (cat ? '&cat=' + encodeURIComponent(cat) : '') + (term ? '&q=' + encodeURIComponent(term) : '');
    return C.api('GET', url).then(function (list) {
      function go(patch) {
        var n = { cat: cat, q: term, sort: sort };
        Object.keys(patch).forEach(function (k) { n[k] = patch[k]; });
        var parts = Object.keys(n).filter(function (k) { return n[k] && !(k === 'sort' && n[k] === 'new'); }).map(function (k) { return k + '=' + encodeURIComponent(n[k]); });
        location.hash = '#/boutique' + (parts.length ? '?' + parts.join('&') : '');
      }
      function chip(label, value) {
        var on = cat === value;
        return h('a', { class: 'chip' + (on ? ' on' : ''), href: '#/boutique' + (value ? '?cat=' + encodeURIComponent(value) : ''), 'aria-current': on ? 'true' : null }, label);
      }
      var search = h('input', { type: 'search', id: 'q', value: term, placeholder: 'Rechercher un produit…', autocomplete: 'off', onsearch: function () { go({ q: this.value.trim() }); } });
      var sel = h('select', { id: 'sort', onchange: function () { go({ sort: this.value }); } },
        [['new', 'Nouveautés'], ['price_asc', 'Prix croissant'], ['price_desc', 'Prix décroissant']].map(function (o) { return h('option', { value: o[0], selected: sort === o[0] }, o[1]); }));
      sel.value = sort;
      var form = h('form', { class: 'tools', role: 'search', onsubmit: function (e) { e.preventDefault(); go({ q: search.value.trim() }); } },
        h('div', { class: 'field' }, h('label', { class: 'lbl', for: 'q' }, 'Recherche'), search),
        h('div', { class: 'field tools-sort' }, h('label', { class: 'lbl', for: 'sort' }, 'Trier par'), sel));
      view(h('div', { class: 'wrap page' },
        h('h1', { class: 'page-title' }, cat || 'Toute la boutique'),
        h('nav', { class: 'chips', 'aria-label': 'Catégories' }, chip('Tout', ''), shop.categories.map(function (c) { return chip(c.category, c.category); })),
        form,
        list.length ? h('p', { class: 'muted small', style: 'margin-bottom:16px', 'aria-live': 'polite' }, list.length + (list.length > 1 ? ' produits' : ' produit')) : null,
        list.length ? h('div', { class: 'grid' }, list.map(card)) : h('p', { class: 'empty' }, 'Aucun produit ne correspond à votre recherche. Essayez un autre mot ou une autre catégorie.')), cat || 'Boutique');
    });
  }

  function product(id) {
    return C.api('GET', '/api/products/' + encodeURIComponent(id)).then(function (p) {
      return C.api('GET', '/api/products?limit=5&cat=' + encodeURIComponent(p.category)).then(function (rel) {
        rel = rel.filter(function (x) { return x.id !== p.id; }).slice(0, 4);
        var main = h('div', { class: 'media' }, C.productImg(p, 0));
        var thumbs = h('div', { class: 'thumbs' });
        function showImg(i) {
          main.replaceChildren(C.productImg(p, i, p.name + ' — photo ' + (i + 1)));
          C.$$('button', thumbs).forEach(function (b, j) { b.setAttribute('aria-current', j === i ? 'true' : 'false'); });
        }
        if (p.images && p.images.length > 1) p.images.forEach(function (_, i) {
          thumbs.append(h('button', { type: 'button', 'aria-label': 'Voir la photo ' + (i + 1), 'aria-current': i === 0 ? 'true' : 'false', onclick: function () { showImg(i); } }, C.productImg(p, i, '')));
        });
        var max = p.maxQty || 1, qty = qtyBox(1, max, function () {});
        var msg = h('p', { class: 'small muted', role: 'status' });
        var add = h('button', {
          class: 'btn btn-gold', type: 'button', disabled: p.soldOut, onclick: function () {
            addToCart(p.id, qty.get(), max); C.toast('Ajouté au panier');
            msg.replaceChildren(h('a', { href: '#/panier' }, 'Voir le panier'), ' ou ', h('a', { href: '#/boutique' }, 'continuer mes achats'));
          }
        }, p.soldOut ? 'Épuisé' : 'Ajouter au panier');
        var stock = p.soldOut ? h('p', { class: 'stock out' }, 'Épuisé pour le moment') : p.lowStock ? h('p', { class: 'stock low' }, 'Plus que ' + p.maxQty + ' en stock') : h('p', { class: 'stock in' }, 'En stock');
        var s = shop.settings;
        view(h('div', { class: 'wrap page' },
          h('p', { class: 'crumbs' }, h('a', { href: '#/boutique' }, 'Boutique'), ' / ', h('a', { href: '#/boutique?cat=' + encodeURIComponent(p.category) }, p.category), ' / ', p.name),
          h('div', { class: 'pdp' },
            h('div', { class: 'gallery' }, main, thumbs),
            h('div', null,
              h('span', { class: 'cat-name' }, p.category),
              h('h1', null, p.name),
              priceEl(p), stock,
              h('div', { class: 'desc' }, String(p.description || '').split(/\n{2,}/).filter(Boolean).map(function (t) { return h('p', null, t); })),
              h('div', { class: 'buy' }, p.soldOut ? null : qty, add), msg,
              h('ul', { class: 'perks' },
                h('li', null, s.freeDeliveryFrom > 0 ? 'Livraison offerte dès ' + C.fcfa(s.freeDeliveryFrom) : 'Livraison à domicile'),
                s.pickupEnabled ? h('li', null, 'Retrait gratuit en boutique') : null,
                h('li', null, 'Paiement convenu avec le vendeur sur WhatsApp')))),
          rel.length ? h('section', { style: 'margin-top:64px' }, h('h2', { class: 'page-title', style: 'font-size:1.6rem' }, 'Vous aimerez aussi'), h('div', { class: 'grid' }, rel.map(card))) : null), p.name);
      });
    });
  }

  function cartView() {
    return loadCartLines().then(function (lines) {
      var body;
      function render() {
        var ok = lines.filter(function (l) { return !l.gone; });
        var sub = ok.reduce(function (n, l) { return n + l.p.price * l.qty; }, 0);
        if (!lines.length) {
          body = h('div', { class: 'empty' }, h('p', null, 'Votre panier est vide.'), h('p', { style: 'margin-top:16px' }, h('a', { class: 'btn btn-primary', href: '#/boutique' }, 'Découvrir la boutique')));
        } else {
          var fd = shop.settings.freeDeliveryFrom;
          body = h('div', { class: 'cartgrid' },
            h('div', null, lines.map(function (l) {
              if (l.gone) return h('div', { class: 'line gone' }, h('div', { class: 'media' }, l.p ? C.productImg(l.p, 0) : C.ph('?')),
                h('div', null, h('h3', null, l.p ? l.p.name : 'Produit retiré de la boutique'), h('p', { class: 'err small' }, l.p ? 'Épuisé : il ne sera pas commandé.' : 'Ce produit n’est plus disponible.'),
                  h('button', { class: 'linkbtn', type: 'button', onclick: function () { setQty(l.id, 0); lines = lines.filter(function (x) { return x !== l; }); render(); } }, 'Retirer')), h('span'));
              var subEl = h('div', { class: 'sub' }, C.fcfa(l.p.price * l.qty));
              return h('div', { class: 'line' },
                h('a', { class: 'media', href: '#/produit/' + l.id }, C.productImg(l.p, 0)),
                h('div', null, h('h3', null, h('a', { href: '#/produit/' + l.id, style: 'text-decoration:none' }, l.p.name)), h('p', { class: 'muted small' }, C.fcfa(l.p.price) + ' l’unité', l.clamped ? ' · quantité ajustée au stock' : ''),
                  h('div', { class: 'ctl' }, qtyBox(l.qty, l.p.maxQty || 99, function (v) { l.qty = v; setQty(l.id, v); render(); }),
                    h('button', { class: 'linkbtn', type: 'button', onclick: function () { setQty(l.id, 0); lines = lines.filter(function (x) { return x !== l; }); render(); } }, 'Retirer'))),
                subEl);
            })),
            h('aside', { class: 'summary' }, h('h2', null, 'Récapitulatif'),
              h('div', { class: 'row' }, h('span', null, 'Sous-total'), h('span', null, C.fcfa(sub))),
              h('p', { class: 'hint' }, fd > 0 && sub < fd ? 'Plus que ' + C.fcfa(fd - sub) + ' pour la livraison offerte. ' : '', 'Les frais de livraison sont calculés à l’étape suivante.'),
              h('p', { style: 'margin-top:16px' }, ok.length ? h('a', { class: 'btn btn-gold btn-block', href: '#/commande' }, 'Commander') : h('span', { class: 'btn btn-gold btn-block', 'aria-disabled': 'true', style: 'opacity:.45' }, 'Commander'))));
        }
        var y = window.scrollY;
        view(h('div', { class: 'wrap page' }, h('h1', { class: 'page-title' }, 'Mon panier'), body), 'Panier');
        window.scrollTo(0, y);
      }
      render();
    });
  }

  function checkout() {
    return loadCartLines().then(function (lines) {
      lines = lines.filter(function (l) { return !l.gone; });
      if (!lines.length) { location.hash = '#/panier'; return; }
      var s = shop.settings, sub = lines.reduce(function (n, l) { return n + l.p.price * l.qty; }, 0);
      var delivery = 'livraison', installment = false, duration = 3;
      var err = h('p', { class: 'alert', role: 'alert', hidden: true });
      var feeEl = h('span'), totEl = h('span'), depRow = h('div', { class: 'row', hidden: true }), depVal = h('span');
      depRow.append(h('span', null, 'Acompte minimum'), depVal);
      var addrBox = h('div', { class: 'fgrid' }), instBox = h('div', { class: 'inst-box', hidden: true });
      var f = {
        name: h('input', { type: 'text', id: 'f-name', required: true, autocomplete: 'name' }),
        phone: h('input', { type: 'tel', id: 'f-phone', required: true, autocomplete: 'tel', inputmode: 'tel', placeholder: '07 00 00 00 00' }),
        city: h('input', { type: 'text', id: 'f-city', autocomplete: 'address-level2', placeholder: 'Ex. Abidjan, Cocody' }),
        address: h('input', { type: 'text', id: 'f-addr', autocomplete: 'street-address', placeholder: 'Quartier, rue, repère' }),
        note: h('textarea', { id: 'f-note', placeholder: 'Précision pour la livraison, taille, couleur…' })
      };
      var durSel = h('select', { id: 'f-dur', onchange: function () { duration = Number(this.value) || 3; totals(); } },
        [[1, '1 mois'], [2, '2 mois'], [3, '3 mois'], [6, '6 mois']].map(function (o) { return h('option', { value: o[0], selected: o[0] === duration }, o[1]); }));
      var instInfo = h('p', { class: 'hint' });
      instBox.append(h('div', { class: 'field' }, h('label', { class: 'lbl', for: 'f-dur' }, 'Durée maximale pour solder'), durSel), instInfo);
      function fee() { return delivery === 'retrait' ? 0 : (s.freeDeliveryFrom > 0 && sub >= s.freeDeliveryFrom ? 0 : (s.deliveryFee || 0)); }
      function totals() {
        var d = fee(), tot = sub + d;
        feeEl.textContent = d ? C.fcfa(d) : 'Offerte';
        totEl.textContent = C.fcfa(tot);
        var pct = s.installmentMinPercent || 30;
        var dep = Math.ceil(tot * pct / 100);
        var due = C.addMonths(new Date(), duration);
        depRow.hidden = !installment;
        depVal.textContent = C.fcfa(dep);
        instBox.hidden = !installment;
        instInfo.textContent = 'Acompte minimum conseillé : ' + C.fcfa(dep) + ' (' + pct + ' %) · À solder avant le ' + C.day(due.toISOString()) + '. Vous récupérez votre produit dès que la commande est soldée.';
      }
      function field(label, el, cls, hint) { return h('div', { class: 'field ' + (cls || '') }, h('label', { class: 'lbl', for: el.id }, label), el, hint ? h('p', { class: 'hint' }, hint) : null); }
      function drawAddr() {
        addrBox.replaceChildren();
        if (delivery === 'livraison') addrBox.append(field('Ville ou commune *', f.city, null), field('Adresse de livraison *', f.address, null));
      }
      function choice(name, value, title, text, checked, onSel) {
        return h('label', { class: 'choice' }, h('input', { type: 'radio', name: name, value: value, checked: checked, onchange: function () { onSel(value); } }), h('div', null, h('strong', null, title), h('span', null, text)));
      }
      var delOpts = h('div', null,
        choice('delivery', 'livraison', 'Livraison à domicile', (s.freeDeliveryFrom > 0 ? 'Offerte dès ' + C.fcfa(s.freeDeliveryFrom) + ', sinon ' : '') + C.fcfa(s.deliveryFee || 0), true, function (v) { delivery = v; drawAddr(); totals(); }),
        s.pickupEnabled ? choice('delivery', 'retrait', 'Retrait en boutique', 'Gratuit' + (s.address ? ' · ' + s.address : ''), false, function (v) { delivery = v; drawAddr(); totals(); }) : null);
      var payBlock = s.installmentEnabled !== false ? h('section', { class: 'form-block' }, h('h2', null, 'Mode de paiement'),
        choice('paymode', 'full', 'Paiement complet', 'Réglez la totalité à la confirmation ou à la livraison.', true, function () { installment = false; totals(); }),
        choice('paymode', 'inst', 'Payer petit à petit', 'Réservez votre article maintenant et soldez à votre rythme (jusqu’à 6 mois) avant de le récupérer.', false, function () { installment = true; totals(); }),
        instBox) : null;
      var btn = h('button', { class: 'btn btn-gold btn-block', type: 'submit' }, 'Envoyer ma commande');
      var form = h('form', {
        novalidate: true, onsubmit: function (e) {
          e.preventDefault();
          err.hidden = true;
          var miss = [];
          if (!f.name.value.trim()) miss.push('votre nom');
          if (digits(f.phone.value).length < 8) miss.push('un numéro de téléphone valide');
          if (delivery === 'livraison' && (!f.address.value.trim() || !f.city.value.trim())) miss.push('l’adresse et la ville de livraison');
          if (miss.length) { err.textContent = 'Merci de renseigner ' + miss.join(', ') + '.'; err.hidden = false; err.scrollIntoView({ block: 'center' }); return; }
          btn.disabled = true; btn.textContent = 'Envoi en cours…';
          C.api('POST', '/api/orders', {
            items: lines.map(function (l) { return { id: l.id, qty: l.qty }; }),
            customer: { name: f.name.value.trim(), phone: f.phone.value.trim(), email: '', address: delivery === 'livraison' ? f.address.value.trim() : '', city: delivery === 'livraison' ? f.city.value.trim() : '', note: f.note.value.trim() },
            delivery: delivery, payment: 'cash', installment: installment, durationMonths: installment ? duration : undefined
          }).then(function (o) {
            o.customer = { name: f.name.value.trim(), phone: f.phone.value.trim(), address: delivery === 'livraison' ? f.address.value.trim() : '', city: delivery === 'livraison' ? f.city.value.trim() : '', note: f.note.value.trim() };
            try { sessionStorage.setItem('lastOrder', JSON.stringify(o)); } catch (x) { /* ignoré */ }
            saveCart([]);
            location.hash = '#/merci/' + o.code;
          }, function (x) {
            err.textContent = x.message + (x.status === 409 ? ' Retournez au panier pour ajuster vos quantités.' : '');
            err.hidden = false; err.scrollIntoView({ block: 'center' });
            btn.disabled = false; btn.textContent = 'Envoyer ma commande';
          });
        }
      },
        err,
        h('section', { class: 'form-block' }, h('h2', null, 'Vos coordonnées'),
          h('div', { class: 'fgrid' }, field('Nom complet *', f.name), field('Téléphone *', f.phone, null, 'Utilisé pour vous joindre et suivre la commande.'))),
        h('section', { class: 'form-block' }, h('h2', null, 'Livraison'), delOpts, addrBox, h('div', { class: 'field', style: 'margin-top:12px' }, h('label', { class: 'lbl', for: 'f-note' }, 'Remarque (facultatif)'), f.note)),
        payBlock,
        h('section', { class: 'form-block' }, h('h2', null, 'Et ensuite ?'), h('p', null, 'Aucun paiement en ligne. Après validation, vous envoyez votre commande au vendeur sur WhatsApp : il confirme la disponibilité, les versements et la remise de votre colis.')));
      drawAddr(); totals();
      var summary = h('aside', { class: 'summary' }, h('h2', null, 'Votre commande'),
        h('ul', { class: 'sumlist' }, lines.map(function (l) { return h('li', null, h('span', null, l.qty + ' × ' + l.p.name), h('span', null, C.fcfa(l.p.price * l.qty))); })),
        h('div', { class: 'row' }, h('span', null, 'Sous-total'), h('span', null, C.fcfa(sub))),
        h('div', { class: 'row' }, h('span', null, 'Livraison'), feeEl),
        h('div', { class: 'row total' }, h('span', null, 'Total'), totEl),
        depRow,
        h('p', { style: 'margin-top:16px' }, btn), h('p', { class: 'hint' }, 'Le vendeur finalise la vente avec vous sur WhatsApp. ', h('a', { href: '#/panier' }, 'Modifier le panier')));
      btn.setAttribute('form', 'checkout-form'); form.id = 'checkout-form';
      view(h('div', { class: 'wrap page' }, h('h1', { class: 'page-title' }, 'Finaliser la commande'), h('div', { class: 'checkout' }, form, summary)), 'Commande');
    });
  }

  function waMessage(code, o) {
    var c = o.customer || {}, L = [];
    L.push('Bonjour, je souhaite finaliser ma commande ' + code + ' :', '');
    (o.items || []).forEach(function (i) { L.push('• ' + i.qty + ' × ' + i.name + ' — ' + C.fcfa(i.price * i.qty)); });
    L.push('', 'Sous-total : ' + C.fcfa(o.subtotal), 'Livraison : ' + (o.deliveryFee ? C.fcfa(o.deliveryFee) : 'offerte'), 'Total : ' + C.fcfa(o.total));
    if (o.installment) {
      L.push('Mode : Paiement petit à petit (' + o.durationMonths + ' mois)', 'Acompte minimum : ' + C.fcfa(o.minDeposit), 'À solder avant le : ' + C.day(o.dueAt));
    }
    L.push('', o.delivery === 'retrait' ? 'Retrait en boutique' : 'Livraison : ' + [c.address, c.city].filter(Boolean).join(', '));
    L.push('Nom : ' + (c.name || o.name || ''), 'Téléphone : ' + (c.phone || o.phone || ''));
    if (c.note) L.push('Remarque : ' + c.note);
    return L.join('\n');
  }

  function thanks(code) {
    var o = null, s = shop.settings;
    try { o = JSON.parse(sessionStorage.getItem('lastOrder') || 'null'); } catch (e) { /* ignoré */ }
    if (!o || o.code !== code) o = null;
    var wa = digits(s.whatsapp);
    var link = wa ? 'https://wa.me/' + wa + '?text=' + encodeURIComponent(o ? waMessage(code, o) : 'Bonjour, je souhaite finaliser ma commande ' + code + '.') : '';
    view(h('div', { class: 'wrap page done' },
      h('h1', { class: 'page-title' }, 'Dernière étape : envoyez votre commande'),
      h('p', null, 'Votre commande est enregistrée sous le numéro :'), h('div', { class: 'code' }, code),
      wa ? h('p', null, h('a', { class: 'btn btn-primary', href: link, target: '_blank', rel: 'noopener' }, 'Envoyer ma commande sur WhatsApp'))
        : h('p', { class: 'note' }, 'Le vendeur vous contactera par téléphone pour finaliser la vente.'),
      h('p', { class: 'muted', style: 'margin:12px 0 20px' }, 'Le message est déjà rédigé : il ne reste qu’à l’envoyer. Le vendeur confirme avec vous le paiement et la livraison pour terminer la vente.'),
      o ? h('div', { class: 'form-block' }, h('h2', null, 'Récapitulatif'),
        h('ul', { class: 'sumlist' }, (o.items || []).map(function (i) { return h('li', null, h('span', null, i.qty + ' × ' + i.name), h('span', null, C.fcfa(i.price * i.qty))); })),
        h('div', { class: 'row' }, h('span', null, 'Livraison'), h('span', null, o.deliveryFee ? C.fcfa(o.deliveryFee) : 'Offerte')),
        h('div', { class: 'row total' }, h('span', null, 'Total'), h('span', null, C.fcfa(o.total))),
        o.installment ? h('div', { class: 'inst-note' }, h('strong', null, 'Paiement petit à petit (' + o.durationMonths + ' mois)'), h('span', null, 'Acompte minimum : ' + C.fcfa(o.minDeposit) + ' · À solder avant le ' + C.day(o.dueAt))) : null) : null,
      h('div', { class: 'hero-actions', style: 'margin-top:0' },
        h('a', { class: 'btn btn-ghost', href: '#/suivi?code=' + encodeURIComponent(code) }, 'Suivre ma commande'),
        h('a', { class: 'btn btn-ghost', href: '#/boutique' }, 'Continuer mes achats'))), 'Commande enregistrée');
  }

  function tracking(q) {
    var code = h('input', { type: 'text', id: 't-code', value: q.code || '', placeholder: 'CMD-1001', autocapitalize: 'characters', required: true });
    var phone = h('input', { type: 'tel', id: 't-phone', placeholder: 'Le numéro utilisé pour la commande', required: true, inputmode: 'tel' });
    var out = h('div', { 'aria-live': 'polite', style: 'margin-top:24px' });
    var form = h('form', {
      class: 'form-block', style: 'max-width:520px', onsubmit: function (e) {
        e.preventDefault();
        out.replaceChildren(h('p', { class: 'muted' }, 'Recherche…'));
        C.api('GET', '/api/orders/lookup?code=' + encodeURIComponent(code.value.trim()) + '&phone=' + encodeURIComponent(phone.value.trim())).then(function (o) {
          var idx = STEPS.map(function (x) { return x[0]; }).indexOf(o.status);
          var rem = Math.max(0, o.total - (o.amountPaid || 0));
          var pct = o.total > 0 ? Math.min(100, Math.round((o.amountPaid || 0) * 100 / o.total)) : 0;
          var wa = digits(shop.settings.whatsapp);
          var payLink = wa && rem > 0 ? 'https://wa.me/' + wa + '?text=' + encodeURIComponent('Bonjour, je souhaite effectuer un versement pour ma commande ' + o.code + ' (reste à payer : ' + C.fcfa(rem) + ').') : '';
          var instEl = o.installment ? h('div', { class: 'inst-track' },
            h('div', { class: 'row' }, h('strong', null, 'Paiement petit à petit (' + o.durationMonths + ' mois)'), h('span', null, pct + ' %')),
            h('div', { class: 'prog' }, h('div', { class: 'prog-bar', style: 'width:' + pct + '%' })),
            h('div', { class: 'row small' }, h('span', null, 'Déjà payé : ' + C.fcfa(o.amountPaid)), h('strong', null, rem > 0 ? 'Reste à payer : ' + C.fcfa(rem) : 'Commande soldée')),
            o.dueAt && rem > 0 ? h('p', { class: 'hint' }, 'À solder avant le ' + C.day(o.dueAt) + ' pour récupérer votre commande.') : null,
            (o.payments && o.payments.length) ? h('ul', { class: 'paylist' }, o.payments.map(function (p) {
              return h('li', null, h('span', null, C.day(p.created) + (p.method ? ' · ' + p.method : '') + (p.note ? ' (' + p.note + ')' : '')), h('strong', null, '+ ' + C.fcfa(p.amount)));
            })) : h('p', { class: 'hint' }, 'Aucun versement encore enregistré.'),
            payLink && o.status !== 'annulee' ? h('p', { style: 'margin-top:12px' }, h('a', { class: 'btn btn-gold btn-sm', href: payLink, target: '_blank', rel: 'noopener' }, 'Envoyer un versement sur WhatsApp')) : null) : null;
          out.replaceChildren(h('div', { class: 'form-block' },
            h('h2', null, 'Commande ' + o.code), h('p', { class: 'muted small' }, 'Passée le ' + C.date(o.created)),
            h('ol', { class: 'steps', 'aria-label': 'Avancement' }, o.status === 'annulee' ? h('li', { class: 'cancel' }, 'Annulée') : STEPS.map(function (st, i) { return h('li', { class: i < idx ? 'done-step' : i === idx ? 'cur' : '', 'aria-current': i === idx ? 'step' : null }, st[1]); })),
            h('ul', { class: 'sumlist' }, (o.items || []).map(function (i) { return h('li', null, h('span', null, i.qty + ' × ' + i.name), h('span', null, C.fcfa(i.price * i.qty))); })),
            h('div', { class: 'row total' }, h('span', null, 'Total'), h('span', null, C.fcfa(o.total))),
            instEl,
            h('p', { class: 'small muted', style: 'margin-top:8px' }, (o.delivery === 'retrait' ? 'Retrait en boutique' : 'Livraison à domicile'))));
        }, function (x) { out.replaceChildren(h('p', { class: 'alert', role: 'alert' }, x.message)); });
      }
    },
      h('div', { class: 'field' }, h('label', { class: 'lbl', for: 't-code' }, 'Numéro de commande'), code),
      h('div', { class: 'field', style: 'margin-top:14px' }, h('label', { class: 'lbl', for: 't-phone' }, 'Téléphone'), phone),
      h('p', { style: 'margin-top:16px' }, h('button', { class: 'btn btn-primary', type: 'submit' }, 'Suivre')));
    view(h('div', { class: 'wrap page' }, h('h1', { class: 'page-title' }, 'Suivi de commande'), form, out), 'Suivi de commande');
    return Promise.resolve();
  }

  var IC = {
    chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z',
    mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
    tel: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2z',
    pin: 'M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    box: 'M3 7.5 12 3l9 4.5v9L12 21l-9-4.5zM3 7.5 12 12l9-4.5M12 12v9'
  };
  function icon(n) {
    var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), p = document.createElementNS(ns, 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); p.setAttribute('d', IC[n]); svg.append(p); return svg;
  }
  function chan(ic, title, line, sub, href, ext) {
    return h('a', { class: 'chan', href: href, target: ext ? '_blank' : null, rel: ext ? 'noopener' : null }, h('span', { class: 'ic' }, icon(ic)), h('span', null, h('strong', null, title), h('span', null, line), h('br'), h('small', null, sub)));
  }
  function contact() {
    var s = shop.settings, wa = digits(s.whatsapp);
    view(h('div', { class: 'wrap page' },
      h('div', { class: 'contact-top' },
        h('div', { class: 'panel-navy' }, h('span', { class: 'eyebrow' }, 'Contact'), h('h1', null, 'Parlons de votre commande.'),
          h('p', null, 'Nous vous accompagnons pour choisir vos articles, régler et organiser la livraison.'),
          h('div', { class: 'minis' },
            h('div', null, h('small', null, 'Horaires'), h('b', null, s.hours || 'Sur demande')),
            h('div', null, h('small', null, 'Livraison'), h('b', null, s.deliveryFee ? C.fcfa(s.deliveryFee) : 'Offerte')),
            h('div', null, h('small', null, 'Retrait'), h('b', null, s.pickupEnabled ? 'Disponible' : 'Non')))),
        h('div', { class: 'card-white' }, h('h2', null, 'Canaux directs'),
          wa ? chan('chat', 'WhatsApp', s.phone || '+' + wa, 'Réponse rapide', 'https://wa.me/' + wa, true) : null,
          s.email ? chan('mail', 'E-mail', s.email, 'Réponse sous 24 h', 'mailto:' + s.email) : null,
          s.phone ? chan('tel', 'Téléphone', s.phone, s.hours || '', 'tel:' + digits(s.phone)) : null)),
      h('div', { class: 'contact-bot' },
        h('div', { class: 'card-white' }, h('h2', null, 'Livraison et commande'),
          h('ul', { class: 'infol' },
            h('li', null, icon('box'), h('span', null, 'Livraison à domicile : ' + C.fcfa(s.deliveryFee || 0) + (s.freeDeliveryFrom > 0 ? ', offerte dès ' + C.fcfa(s.freeDeliveryFrom) + '.' : '.'))),
            s.pickupEnabled ? h('li', null, icon('pin'), h('span', null, 'Retrait gratuit en boutique' + (s.address ? ' : ' + s.address : '') + '.')) : null,
            h('li', null, icon('chat'), h('span', null, 'Pas de paiement en ligne : le vendeur finalise la vente avec vous sur WhatsApp.')),
            s.hours ? h('li', null, icon('clock'), h('span', null, s.hours)) : null)),
        h('div', { class: 'panel-navy' }, h('span', { class: 'eyebrow' }, 'Priorité'), h('h2', { style: 'font-size:1.9rem' }, 'Besoin d’une réponse immédiate ?'),
          h('p', { style: 'margin-bottom:20px;opacity:.9' }, 'Contactez directement la boutique sur WhatsApp.'),
          wa ? h('a', { class: 'btn btn-white', href: 'https://wa.me/' + wa, target: '_blank', rel: 'noopener' }, 'Ouvrir WhatsApp') : h('a', { class: 'btn btn-white', href: '#/boutique' }, 'Voir la boutique')))), 'Contact');
    return Promise.resolve();
  }

  /* ---------- Pied de page, en-tête, routeur ---------- */
  function chrome() {
    var s = shop.settings, tk = C.$('#ticker'), items = String(s.announcement || '').split(/\s*[|\n]\s*/).filter(Boolean);
    tk.hidden = !items.length;
    if (items.length) {
      var reps = Math.max(2, Math.ceil(6 / items.length)), row = [];
      for (var k = 0; k < reps * 2; k++) items.forEach(function (t) { row.push(h('span', null, t)); });
      C.$('#track').replaceChildren.apply(C.$('#track'), row);
    }
    C.$('#brand').textContent = s.shopName || 'Boutique';
    var wa = digits(s.whatsapp);
    C.$('#foot').replaceChildren(h('div', { class: 'wrap' },
      h('div', { class: 'foot-grid' },
        h('div', null, h('h2', null, s.shopName || ''), h('p', null, s.tagline || '')),
        h('div', null, h('h2', null, 'Contact'), s.phone ? h('p', null, s.phone) : null, wa ? h('p', null, h('a', { href: 'https://wa.me/' + wa, target: '_blank', rel: 'noopener' }, 'WhatsApp')) : null, s.email ? h('p', null, s.email) : null),
        h('div', null, h('h2', null, 'Passer nous voir'), s.address ? h('p', null, s.address) : null, s.hours ? h('p', null, s.hours) : null)),
      h('div', { class: 'foot-end' }, h('span', null, '© ' + new Date().getFullYear() + ' ' + (s.shopName || '')), h('a', { href: '/admin' }, 'Espace administrateur'))));
  }

  function parse() {
    var raw = location.hash.replace(/^#\/?/, ''), qs = {}, i = raw.indexOf('?');
    if (i >= 0) {
      raw.slice(i + 1).split('&').forEach(function (kv) { var p = kv.split('='); if (p[0]) { try { qs[p[0]] = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); } catch (e) { qs[p[0]] = p[1]; } } });
      raw = raw.slice(0, i);
    }
    var seg = raw.split('/').filter(Boolean);
    return { name: seg[0] || '', arg: seg[1] || '', q: qs };
  }

  var token = 0;
  function route() {
    var r = parse(), my = ++token;
    C.$$('[data-nav]').forEach(function (a) {
      var on = a.getAttribute('data-nav') === (r.name === 'produit' ? 'boutique' : r.name);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    loading();
    var p;
    if (r.name === '') p = home();
    else if (r.name === 'boutique') p = catalog(r.q);
    else if (r.name === 'produit' && ID_RE.test(r.arg)) p = product(r.arg);
    else if (r.name === 'panier') p = cartView();
    else if (r.name === 'commande') p = checkout();
    else if (r.name === 'merci' && /^CMD-\d+$/.test(r.arg)) p = Promise.resolve(thanks(r.arg));
    else if (r.name === 'suivi') p = tracking(r.q);
    else if (r.name === 'contact') p = contact();
    else p = Promise.resolve(view(h('div', { class: 'wrap page' }, h('h1', { class: 'page-title' }, 'Page introuvable'), h('p', null, h('a', { class: 'btn btn-primary', href: '#/boutique' }, 'Aller à la boutique'))), 'Introuvable'));
    p.catch(function (e) { if (my === token) failure(e); });
  }

  document.documentElement.classList.add('js');
  window.addEventListener('scroll', function () { C.$('#top').classList.toggle('scrolled', window.scrollY > 24); }, { passive: true });
  badge();
  C.api('GET', '/api/shop').then(function (d) { shop = d; chrome(); route(); }, failure);
  window.addEventListener('hashchange', function () { if (shop.settings && shop.settings.shopName !== undefined) route(); });
  window.addEventListener('storage', badge);
})();
