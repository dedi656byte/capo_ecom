/* Espace administrateur : tableau de bord, produits, commandes, réglages. */
(function () {
  'use strict';
  var h = C.h, root = C.$('#root');
  var STATUS = { nouvelle: 'Nouvelle', confirmee: 'Confirmée', expediee: 'Expédiée', livree: 'Livrée', annulee: 'Annulée' };
  var TABS = [['tableau', 'Tableau de bord'], ['produits', 'Produits'], ['commandes', 'Commandes'], ['reglages', 'Réglages']];
  var token = 0;

  function parse() {
    var seg = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    return { tab: seg[0] || 'tableau', arg: seg[1] || '' };
  }

  /* ---------- Connexion ---------- */
  function loginView(msg) {
    var pw = h('input', { type: 'password', id: 'pw', autocomplete: 'current-password', required: true });
    var err = h('p', { class: 'alert', role: 'alert', hidden: !msg }, msg || '');
    var btn = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Se connecter');
    root.replaceChildren(h('div', { class: 'wrap' }, h('div', { class: 'login' },
      h('h1', null, 'Espace administrateur'), h('p', { class: 'muted' }, 'Entrez le mot de passe de la boutique.'),
      h('form', {
        onsubmit: function (e) {
          e.preventDefault(); btn.disabled = true; err.hidden = true;
          C.api('POST', '/api/login', { password: pw.value }).then(start, function (x) { err.textContent = x.message; err.hidden = false; btn.disabled = false; pw.select(); });
        }
      }, err, h('div', { class: 'field' }, h('label', { class: 'lbl', for: 'pw' }, 'Mot de passe'), pw), btn),
      h('p', { style: 'margin-top:24px' }, h('a', { href: '/' }, '← Retour à la boutique')))));
    pw.focus();
  }

  /* ---------- Coque ---------- */
  function shell(tab, content) {
    root.replaceChildren(h('header', { class: 'adm-top' }, h('div', { class: 'wrap adm-bar' },
      h('span', { class: 'brand' }, 'Administration'),
      h('nav', { class: 'tabs', 'aria-label': 'Sections' }, TABS.map(function (t) { return h('a', { href: '#/' + t[0], 'aria-current': t[0] === tab ? 'page' : null }, t[1]); })),
      h('div', { class: 'adm-right' },
        h('a', { class: 'btn btn-ghost btn-sm', href: '/', target: '_blank', rel: 'noopener' }, 'Voir la boutique'),
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: function () { C.api('POST', '/api/logout', {}).then(function () { loginView(); }); } }, 'Déconnexion')))),
      h('main', { class: 'wrap adm', id: 'main', tabindex: '-1' }, content));
    window.scrollTo(0, 0);
  }
  function busy() { var m = C.$('#main'); if (m) m.replaceChildren(h('p', { class: 'loading' }, 'Chargement…')); }
  function handle(e, my) {
    if (my !== token) return;
    if (e.status === 401) return loginView('Session expirée. Reconnectez-vous.');
    var m = C.$('#main') || root;
    m.replaceChildren(h('p', { class: 'alert', role: 'alert' }, e.message));
  }

  /* ---------- Tableau de bord ---------- */
  function dashboard() {
    return C.api('GET', '/api/admin/stats').then(function (s) {
      function stat(label, val, hot) { return h('div', { class: 'stat' + (hot ? ' alert-on' : '') }, h('span', { class: 'muted small' }, label), h('b', null, val)); }
      shell('tableau', h('div', null, h('h1', null, 'Tableau de bord'),
        h('div', { class: 'stats' },
          stat('Nouvelles commandes', s.orders.nouvelles, s.orders.nouvelles > 0),
          stat('Commandes au total', s.orders.total),
          stat('Chiffre d’affaires (30 jours)', C.fcfa(s.orders.revenue30)),
          stat('Chiffre d’affaires total', C.fcfa(s.orders.revenue)),
          stat('Produits en ligne', s.products.actifs + ' / ' + s.products.total)),
        h('div', { class: 'two' },
          h('section', { class: 'panel' }, h('h2', null, 'Stock bas'),
            s.lowStock.length ? h('ul', { class: 'plist' }, s.lowStock.map(function (p) { return h('li', null, h('a', { href: '#/produits/' + p.id }, p.name), h('span', { class: p.stock ? 'pill warn' : 'pill no' }, p.stock ? p.stock + ' restant' + (p.stock > 1 ? 's' : '') : 'Épuisé')); })) : h('p', { class: 'muted' }, 'Aucun produit en rupture ou presque.')),
          h('section', { class: 'panel' }, h('h2', null, 'Actions rapides'),
            h('div', { class: 'form-actions', style: 'margin-top:0' },
              h('a', { class: 'btn btn-gold', href: '#/produits/nouveau' }, 'Ajouter un produit'),
              h('a', { class: 'btn btn-ghost', href: '#/commandes' }, 'Voir les commandes'))))));
    });
  }

  /* ---------- Produits : liste ---------- */
  function productList() {
    return C.api('GET', '/api/admin/products').then(function (list) {
      function row(p) {
        var confirmBox = h('span', { hidden: true, class: 'acts' }),
          acts = h('div', { class: 'acts' });
        function reset() { confirmBox.hidden = true; acts.hidden = false; }
        confirmBox.append(h('span', { class: 'small err' }, 'Supprimer ?'),
          h('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: function () { C.api('DELETE', '/api/admin/products/' + encodeURIComponent(p.id)).then(function () { C.toast('Produit supprimé'); render(list = list.filter(function (x) { return x.id !== p.id; })); }, function (e) { C.toast(e.message, true); }); } }, 'Oui, supprimer'),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: reset }, 'Annuler'));
        var sw = h('input', { type: 'checkbox', checked: p.active, 'aria-label': 'Visible dans la boutique : ' + p.name, onchange: function () {
          var box = this; C.api('PATCH', '/api/admin/products/' + encodeURIComponent(p.id), { active: box.checked }).then(function (r) { p.active = r.active; C.toast(r.active ? 'Produit visible' : 'Produit masqué'); }, function (e) { box.checked = !box.checked; C.toast(e.message, true); });
        } });
        acts.append(h('label', { class: 'switch' }, sw, 'En ligne'),
          h('a', { class: 'btn btn-ghost btn-sm', href: '#/produits/' + p.id }, 'Modifier'),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: function () { acts.hidden = true; confirmBox.hidden = false; } }, 'Supprimer'));
        return h('div', { class: 'arow' },
          h('div', { class: 'thumb' }, C.productImg(p, 0, '')),
          h('div', { class: 'main' }, h('div', { class: 'title' }, h('strong', null, p.name), h('span', { class: 'muted small' }, p.category)),
            h('div', { class: 'small' }, C.fcfa(p.price), p.comparePrice > p.price ? h('span', { class: 'muted' }, ' (barré ' + C.fcfa(p.comparePrice) + ')') : null, ' · ',
              p.trackStock === false ? 'stock illimité' : (p.stock > 0 ? p.stock + ' en stock' : h('span', { class: 'err' }, 'épuisé')), p.featured ? ' · ★ à la une' : '')),
          h('div', null, acts, confirmBox));
      }
      function render() {
        var box = C.$('#plist'); if (!box) return;
        box.replaceChildren.apply(box, list.length ? list.map(row) : [h('p', { class: 'muted' }, 'Aucun produit pour l’instant. Ajoutez le premier !')]);
      }
      shell('produits', h('div', null, h('div', { class: 'sec-head' }, h('h1', { style: 'margin:0' }, 'Produits (' + list.length + ')'), h('a', { class: 'btn btn-gold', href: '#/produits/nouveau' }, '+ Nouveau produit')),
        h('div', { class: 'panel', id: 'plist' })));
      render();
    });
  }

  /* ---------- Produits : formulaire ---------- */
  function productForm(id) {
    var isNew = id === 'nouveau';
    var load = isNew ? Promise.resolve({ name: '', category: '', description: '', price: '', comparePrice: '', trackStock: true, stock: 0, active: true, featured: false, images: [] })
      : C.api('GET', '/api/admin/products').then(function (l) { var p = l.filter(function (x) { return x.id === id; })[0]; if (!p) { var e = new Error('Produit introuvable.'); e.status = 404; throw e; } return p; });
    return Promise.all([load, C.api('GET', '/api/admin/products')]).then(function (r) {
      var p = r[0], cats = Array.from(new Set(r[1].map(function (x) { return x.category; }))).sort();
      var images = (p.images || []).slice();
      var inp = {
        name: h('input', { type: 'text', id: 'p-name', value: p.name, required: true, maxlength: 80 }),
        category: h('input', { type: 'text', id: 'p-cat', value: p.category, required: true, maxlength: 40, list: 'cats' }),
        description: h('textarea', { id: 'p-desc', maxlength: 2000 }),
        price: h('input', { type: 'number', id: 'p-price', value: p.price, required: true, min: 0, step: 1, inputmode: 'numeric' }),
        compare: h('input', { type: 'number', id: 'p-cmp', value: p.comparePrice || '', min: 0, step: 1, inputmode: 'numeric' }),
        stock: h('input', { type: 'number', id: 'p-stock', value: p.stock, min: 0, step: 1, inputmode: 'numeric' }),
        track: h('input', { type: 'checkbox', id: 'p-track', checked: p.trackStock !== false }),
        active: h('input', { type: 'checkbox', id: 'p-active', checked: p.active !== false }),
        featured: h('input', { type: 'checkbox', id: 'p-feat', checked: !!p.featured })
      };
      inp.description.value = p.description || '';
      var err = h('p', { class: 'alert', role: 'alert', hidden: true });
      var gal = h('div', { class: 'imgs' }), file = h('input', { type: 'file', accept: 'image/*', multiple: true, id: 'p-files' });
      function stockSync() { inp.stock.disabled = !inp.track.checked; }
      inp.track.addEventListener('change', stockSync); stockSync();
      function drawImgs() {
        var kids = images.map(function (iid, i) {
          return h('figure', null, h('img', { src: C.blob(iid), alt: 'Photo ' + (i + 1), width: 110, height: 110 }),
            h('figcaption', null, i === 0 ? h('span', { class: 'pill ok' }, 'Principale') : h('button', { class: 'linkbtn', type: 'button', onclick: function () { images.splice(i, 1); images.unshift(iid); drawImgs(); } }, 'Principale'),
              h('button', { class: 'linkbtn', type: 'button', onclick: function () { images.splice(i, 1); drawImgs(); } }, 'Retirer')));
        });
        if (!images.length) kids.push(h('p', { class: 'muted small' }, 'Aucune photo : une image de remplacement sera affichée.'));
        gal.replaceChildren.apply(gal, kids);
      }
      drawImgs();
      file.addEventListener('change', function () {
        var files = Array.prototype.slice.call(file.files), room = 6 - images.length;
        if (files.length > room) { C.toast('6 photos au maximum par produit.', true); files = files.slice(0, Math.max(room, 0)); }
        file.value = '';
        files.reduce(function (pr, f) {
          return pr.then(function () { return C.upload(f, 1200).then(function (iid) { images.push(iid); drawImgs(); }); });
        }, Promise.resolve()).catch(function (e) { C.toast(e.message, true); });
      });
      var btn = h('button', { class: 'btn btn-primary', type: 'submit' }, isNew ? 'Créer le produit' : 'Enregistrer');
      function field(label, el, hint, cls) { return h('div', { class: 'field ' + (cls || '') }, h('label', { class: 'lbl', for: el.id }, label), el, hint ? h('p', { class: 'hint' }, hint) : null); }
      var form = h('form', {
        onsubmit: function (e) {
          e.preventDefault(); err.hidden = true; btn.disabled = true;
          var body = {
            name: inp.name.value.trim(), category: inp.category.value.trim(), description: inp.description.value.trim(),
            price: Number(inp.price.value), comparePrice: inp.compare.value === '' ? null : Number(inp.compare.value),
            trackStock: inp.track.checked, stock: Number(inp.stock.value || 0), active: inp.active.checked, featured: inp.featured.checked, images: images
          };
          if (!isNew && p.order != null) body.order = p.order;
          var req = isNew ? C.api('POST', '/api/admin/products', body) : C.api('PUT', '/api/admin/products/' + encodeURIComponent(id), body);
          req.then(function () { C.toast(isNew ? 'Produit créé' : 'Produit enregistré'); location.hash = '#/produits'; }, function (x) {
            if (x.status === 401) return loginView('Session expirée. Reconnectez-vous.');
            err.textContent = x.message; err.hidden = false; btn.disabled = false; err.scrollIntoView({ block: 'center' });
          });
        }
      }, err,
        h('section', { class: 'panel' }, h('h2', null, 'Informations'),
          h('div', { class: 'fgrid' }, field('Nom du produit *', inp.name, null, 'full'), field('Catégorie *', inp.category, 'Choisissez une catégorie existante ou tapez-en une nouvelle.'),
            h('datalist', { id: 'cats' }, cats.map(function (c) { return h('option', { value: c }); })),
            field('Prix (FCFA) *', inp.price), field('Prix barré (FCFA)', inp.compare, 'Facultatif : ancien prix affiché barré pour une promotion.'),
            field('Description', inp.description, null, 'full'))),
        h('section', { class: 'panel' }, h('h2', null, 'Photos'), gal, h('div', { style: 'margin-top:14px' }, h('label', { class: 'lbl', for: 'p-files' }, 'Ajouter des photos (6 max)'), file, h('p', { class: 'hint' }, 'Les photos sont réduites automatiquement avant l’envoi. La première est la photo principale.'))),
        h('section', { class: 'panel' }, h('h2', null, 'Stock et visibilité'),
          h('div', { class: 'checks' }, h('label', null, inp.track, 'Suivre le stock'), h('label', null, inp.active, 'Visible dans la boutique'), h('label', null, inp.featured, 'Mettre à la une (accueil)')),
          h('div', { class: 'field', style: 'max-width:240px;margin-top:14px' }, h('label', { class: 'lbl', for: 'p-stock' }, 'Quantité en stock'), inp.stock, h('p', { class: 'hint' }, 'Décochez « Suivre le stock » pour un produit toujours disponible.'))),
        h('div', { class: 'form-actions' }, btn, h('a', { class: 'btn btn-ghost', href: '#/produits' }, 'Annuler')));
      shell('produits', h('div', null, h('p', { class: 'crumbs' }, h('a', { href: '#/produits' }, '← Produits')), h('h1', null, isNew ? 'Nouveau produit' : 'Modifier : ' + p.name), form));
    });
  }

  /* ---------- Commandes ---------- */
  function orders() {
    return C.api('GET', '/api/admin/orders').then(function (all) {
      var filter = 'toutes', openIds = {};
      var listBox = h('div');
      function isOverdue(o) { return o.installment && !o.paid && o.status !== 'annulee' && o.dueAt && new Date(o.dueAt) < new Date(); }
      function pillFor(st) { return h('span', { class: 'pill ' + (st === 'nouvelle' ? 'warn' : st === 'annulee' ? 'no' : st === 'livree' ? 'ok' : '') }, STATUS[st] || st); }
      function card(o) {
        var sel = h('select', { 'aria-label': 'Statut de la commande ' + o.code, disabled: o.status === 'annulee' },
          Object.keys(STATUS).filter(function (k) { return o.status !== 'annulee' || k === 'annulee'; }).map(function (k) { return h('option', { value: k, selected: k === o.status }, STATUS[k]); }));
        sel.value = o.status;
        var cancelBox = h('div', { class: 'form-actions', hidden: true });
        function patch(body) {
          return C.api('PATCH', '/api/admin/orders/' + o.id, body).then(function (r) { Object.assign(o, r); C.toast('Commande mise à jour'); draw(); }, function (e) { C.toast(e.message, true); draw(); });
        }
        sel.addEventListener('change', function () {
          if (sel.value === 'annulee') { cancelBox.hidden = false; return; }
          patch({ status: sel.value });
        });
        cancelBox.append(h('span', { class: 'small err' }, 'Annuler remet les articles en stock et ne peut pas être défait.'),
          h('button', { class: 'btn btn-danger btn-sm', type: 'button', onclick: function () { patch({ status: 'annulee' }); } }, 'Oui, annuler la commande'),
          h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: function () { sel.value = o.status; cancelBox.hidden = true; } }, 'Non'));
        var paid = h('input', { type: 'checkbox', checked: o.paid, disabled: o.status === 'annulee', onchange: function () { patch({ paid: this.checked }); } });
        var wa = String(o.phone || '').replace(/\D/g, '');
        var rem = Math.max(0, o.total - (o.amountPaid || 0));
        var overdue = isOverdue(o);
        var payBox = null;
        if (o.installment) {
          var pAmt = h('input', { type: 'number', min: 1, max: Math.max(1, rem), step: 1, inputmode: 'numeric', value: o.payments && !o.payments.length && o.minDeposit > 0 && o.minDeposit < rem ? o.minDeposit : rem });
          var pMet = h('select', null, ['Wave', 'Orange Money', 'MTN', 'Moov', 'Espèces', 'Autre'].map(function (m) { return h('option', { value: m }, m); }));
          var pNote = h('input', { type: 'text', placeholder: 'Référence ou note (facultatif)', maxlength: 160 });
          var pBtn = h('button', { class: 'btn btn-gold btn-sm', type: 'submit' }, 'Enregistrer le versement');
          var pForm = rem > 0 && o.status !== 'annulee' ? h('form', {
            class: 'pay-form', onsubmit: function (e) {
              e.preventDefault();
              pBtn.disabled = true;
              C.api('POST', '/api/admin/orders/' + o.id + '/payments', { amount: Number(pAmt.value || 0), method: pMet.value, note: pNote.value.trim() }).then(function (r) {
                Object.assign(o, r); C.toast('Versement enregistré'); draw();
              }, function (x) { pBtn.disabled = false; C.toast(x.message, true); });
            }
          }, h('div', { class: 'pay-row' }, pAmt, pMet), pNote, pBtn) : null;
          payBox = h('div', { class: 'inst-admin' },
            h('p', { class: 'small' }, h('strong', null, o.paid ? 'Soldée : ' : 'Payé : '), C.fcfa(o.amountPaid || 0) + ' / ' + C.fcfa(o.total), rem > 0 ? ' (reste ' + C.fcfa(rem) + ')' : ''),
            o.dueAt ? h('p', { class: 'small ' + (overdue ? 'err' : 'muted') }, (overdue ? 'Échéance dépassée : ' : 'Échéance : ') + C.day(o.dueAt)) : null,
            (o.payments && o.payments.length) ? h('ul', { class: 'paylist' }, o.payments.map(function (p) {
              return h('li', null,
                h('span', null, C.day(p.created) + (p.method ? ' · ' + p.method : '') + (p.note ? ' (' + p.note + ')' : '') + ' — ' + C.fcfa(p.amount)),
                o.status !== 'annulee' ? h('button', {
                  class: 'linkbtn small', type: 'button', onclick: function () {
                    C.api('DELETE', '/api/admin/orders/' + o.id + '/payments/' + p.id).then(function (r) {
                      Object.assign(o, r); C.toast('Versement supprimé'); draw();
                    }, function (x) { C.toast(x.message, true); });
                  }
                }, 'Retirer') : null);
            })) : h('p', { class: 'hint' }, 'Aucun versement enregistré.'),
            pForm);
        }
        return h('details', { class: 'order', open: !!openIds[o.id], ontoggle: function () { if (this.open) openIds[o.id] = true; else delete openIds[o.id]; } },
          h('summary', null, h('strong', null, o.code),
            h('span', null, o.name + ' · ' + (o.installment ? C.fcfa(o.amountPaid || 0) + ' / ' + C.fcfa(o.total) : C.fcfa(o.total))),
            h('span', { style: 'display:flex;gap:6px;flex-wrap:wrap' }, pillFor(o.status), overdue ? h('span', { class: 'pill no' }, 'En retard') : o.installment && !o.paid ? h('span', { class: 'pill warn' }, 'Échelonnée') : null),
            h('span', { class: 'muted small' }, C.date(o.created))),
          h('div', { class: 'odetail' },
            h('div', null, h('h3', null, 'Client'), h('p', null, o.name), h('p', null, h('a', { href: 'tel:' + wa }, o.phone)), o.email ? h('p', null, o.email) : null,
              h('p', null, o.delivery === 'retrait' ? 'Retrait en boutique' : [o.address, o.city].filter(Boolean).join(', ')), o.note ? h('p', { class: 'muted' }, 'Remarque : ' + o.note) : null,
              wa ? h('p', null, h('a', { class: 'btn btn-primary btn-sm', href: 'https://wa.me/' + wa + '?text=' + encodeURIComponent('Bonjour ' + o.name + ', c’est la boutique à propos de votre commande ' + o.code + (o.installment && rem > 0 ? ' (reste à solder : ' + C.fcfa(rem) + ').' : ' (' + C.fcfa(o.total) + ').')), target: '_blank', rel: 'noopener' }, 'Répondre au client sur WhatsApp')) : null),
            h('div', null, h('h3', null, 'Articles'), h('ul', { class: 'sumlist' }, (o.items || []).map(function (i) { return h('li', null, h('span', null, i.qty + ' × ' + i.name), h('span', null, C.fcfa(i.price * i.qty))); })),
              h('div', { class: 'row' }, h('span', null, 'Livraison'), h('span', null, C.fcfa(o.deliveryFee))), h('div', { class: 'row total' }, h('span', null, 'Total'), h('span', null, C.fcfa(o.total)))),
            h('div', null, h('h3', null, 'Traitement'),
              h('div', { class: 'field', style: 'margin:10px 0' }, h('label', { class: 'lbl' }, 'Statut'), sel), cancelBox,
              o.installment ? payBox : h('label', { class: 'switch' }, paid, 'Paiement reçu'))));
      }
      var chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filtrer les commandes' });
      function drawChips() {
        var defs = [['toutes', 'Toutes (' + all.length + ')'],
          ['echelonnees', 'Échelonnées (' + all.filter(function (o) { return o.installment && !o.paid && o.status !== 'annulee'; }).length + ')'],
          ['retard', 'En retard (' + all.filter(isOverdue).length + ')']
        ].concat(Object.keys(STATUS).map(function (k) {
          return [k, STATUS[k] + ' (' + all.filter(function (o) { return o.status === k; }).length + ')'];
        }));
        chips.replaceChildren.apply(chips, defs.map(function (f) {
          var on = f[0] === filter;
          return h('button', { class: 'chip' + (on ? ' on' : ''), type: 'button', 'aria-pressed': on, onclick: function () { filter = f[0]; draw(); } }, f[1]);
        }));
      }
      function draw() {
        var shown = all.filter(function (o) {
          if (filter === 'toutes') return true;
          if (filter === 'echelonnees') return o.installment && !o.paid && o.status !== 'annulee';
          if (filter === 'retard') return isOverdue(o);
          return o.status === filter;
        });
        listBox.replaceChildren.apply(listBox, shown.length ? shown.map(card) : [h('p', { class: 'muted' }, 'Aucune commande.')]);
        drawChips();
      }
      shell('commandes', h('div', null, h('div', { class: 'sec-head' }, h('h1', { style: 'margin:0' }, 'Commandes'), h('a', { class: 'btn btn-ghost', href: '/api/admin/orders.csv' }, 'Exporter en CSV')), chips, listBox));
      draw();
    });
  }

  /* ---------- Réglages ---------- */
  function settings() {
    return C.api('GET', '/api/admin/settings').then(function (s) {
      var hero = s.heroImage || '', about = s.aboutImage || '';
      var f = {}, err = h('p', { class: 'alert', role: 'alert', hidden: true });
      function text(key, label, hint, area, type) {
        var el = h(area ? 'textarea' : 'input', area ? { id: 's-' + key } : { id: 's-' + key, type: type || 'text' });
        el.value = s[key] == null ? '' : s[key]; f[key] = el;
        return h('div', { class: 'field' }, h('label', { class: 'lbl', for: 's-' + key }, label), el, hint ? h('p', { class: 'hint' }, hint) : null);
      }
      function imgPicker(label, get, set, key) {
        var box = h('div');
        function draw() {
          var inp = h('input', { type: 'file', accept: 'image/*', id: 's-' + key, onchange: function () {
            var file = inp.files[0]; if (!file) return;
            C.upload(file, 1800).then(function (iid) { set(iid); draw(); }, function (e) { C.toast(e.message, true); });
          } });
          box.replaceChildren(h('label', { class: 'lbl', for: 's-' + key }, label),
            get() ? h('div', { class: 'imgs', style: 'margin-bottom:10px' }, h('figure', { style: 'width:200px' }, h('img', { src: C.blob(get()), alt: '', style: 'width:200px;height:130px' }), h('figcaption', null, h('button', { class: 'linkbtn', type: 'button', onclick: function () { set(''); draw(); } }, 'Retirer')))) : h('p', { class: 'hint', style: 'margin:0 0 8px' }, 'Aucune image.'), inp);
        }
        draw(); return box;
      }
      var pickup = h('input', { type: 'checkbox', id: 's-pickup', checked: s.pickupEnabled });
      var instEn = h('input', { type: 'checkbox', id: 's-inst', checked: s.installmentEnabled !== false });
      var btn = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Enregistrer les réglages');
      var form = h('form', {
        onsubmit: function (e) {
          e.preventDefault(); err.hidden = true; btn.disabled = true;
          var body = { pickupEnabled: pickup.checked, installmentEnabled: instEn.checked, heroImage: hero, aboutImage: about };
          ['shopName', 'tagline', 'phone', 'whatsapp', 'email', 'address', 'hours', 'announcement', 'aboutText'].forEach(function (k) { body[k] = f[k].value.trim(); });
          body.deliveryFee = Number(f.deliveryFee.value || 0); body.freeDeliveryFrom = Number(f.freeDeliveryFrom.value || 0);
          body.installmentMinPercent = Number(f.installmentMinPercent.value || 30);
          C.api('PUT', '/api/admin/settings', body).then(function () { C.toast('Réglages enregistrés'); btn.disabled = false; }, function (x) {
            if (x.status === 401) return loginView('Session expirée. Reconnectez-vous.');
            err.textContent = x.message; err.hidden = false; btn.disabled = false; err.scrollIntoView({ block: 'center' });
          });
        }
      }, err,
        h('section', { class: 'panel' }, h('h2', null, 'La boutique'), h('div', { class: 'fgrid' },
          text('shopName', 'Nom de la boutique *'), text('tagline', 'Slogan'), text('announcement', 'Bandeau défilant (annonces)', 'Séparez plusieurs annonces par le signe |. Elles défilent en haut du site. Laissez vide pour masquer le bandeau.', true), text('aboutText', 'Notre histoire', 'Séparez les paragraphes par une ligne vide.', true))),
        h('section', { class: 'panel' }, h('h2', null, 'Images'), h('div', { class: 'fgrid' }, imgPicker('Image d’accueil (bannière)', function () { return hero; }, function (v) { hero = v; }, 'hero'), imgPicker('Image « Notre histoire »', function () { return about; }, function (v) { about = v; }, 'about'))),
        h('section', { class: 'panel' }, h('h2', null, 'Contact'), h('div', { class: 'fgrid' },
          text('phone', 'Téléphone'), text('whatsapp', 'WhatsApp de la boutique *', 'Les commandes arrivent sur ce numéro. Format international sans « + », ex. 2250700000000.'), text('email', 'E-mail', null, false, 'email'), text('address', 'Adresse'), text('hours', 'Horaires'))),
        h('section', { class: 'panel' }, h('h2', null, 'Livraison'), h('div', { class: 'fgrid' },
          text('deliveryFee', 'Frais de livraison (FCFA)', null, false, 'number'), text('freeDeliveryFrom', 'Livraison offerte dès (FCFA)', '0 pour ne jamais offrir la livraison.', false, 'number'),
          h('div', { class: 'full checks' }, h('label', null, pickup, 'Proposer le retrait en boutique')))),
        h('section', { class: 'panel' }, h('h2', null, 'Paiement petit à petit'), h('div', { class: 'fgrid' },
          h('div', { class: 'full checks' }, h('label', null, instEn, 'Autoriser les clients à payer en plusieurs versements (max 6 mois)')),
          text('installmentMinPercent', 'Acompte minimum conseillé (%)', 'Entre 5 % et 90 % du total de la commande.', false, 'number'))),
        h('div', { class: 'form-actions' }, btn));
      shell('reglages', h('div', null, h('h1', null, 'Réglages'), form));
    });
  }

  /* ---------- Routeur ---------- */
  function route() {
    var r = parse(), my = ++token, p;
    if (r.tab === 'produits') p = r.arg ? productForm(r.arg) : productList();
    else if (r.tab === 'commandes') p = orders();
    else if (r.tab === 'reglages') p = settings();
    else p = dashboard();
    if (C.$('#main')) busy();
    p.catch(function (e) { handle(e, my); });
  }
  function start() { route(); }
  window.addEventListener('hashchange', function () { if (C.$('#main')) route(); });

  C.api('GET', '/api/me').then(function (m) { if (m.admin) start(); else loginView(); }, function (e) { root.replaceChildren(h('p', { class: 'wrap alert' }, e.message)); });
})();
