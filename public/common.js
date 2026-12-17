/* Outils partagés par la boutique et l'administration. */
(function () {
  'use strict';
  var C = (window.C = {});
  C.HEX32 = /^[0-9a-f]{32}$/;
  C.$ = function (s, r) { return (r || document).querySelector(s); };
  C.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* Construit un élément. Les textes passent toujours par createTextNode : jamais de HTML venant des données. */
  C.h = function (tag, props) {
    var e = document.createElement(tag), kids = Array.prototype.slice.call(arguments, 2), pv = null;
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') e.className = v;
      else if (k === 'value') pv = v;
      else if (k === 'checked') e.checked = true;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    (function add(list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (c == null || c === false) continue;
        if (Array.isArray(c)) add(c);
        else e.append(c.nodeType ? c : document.createTextNode(String(c)));
      }
    })(kids);
    if (pv != null) e.value = pv;
    return e;
  };

  C.fcfa = function (n) { return new Intl.NumberFormat('fr-FR').format(Math.round(n || 0)) + ' FCFA'; };
  C.blob = function (id) { return '/_blob/' + id; };
  C.date = function (iso) {
    try { return new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Abidjan' }); }
    catch (e) { return String(iso); }
  };
  C.day = function (iso) {
    try { return new Date(iso).toLocaleDateString('fr-FR', { dateStyle: 'medium', timeZone: 'Africa/Abidjan' }); }
    catch (e) { return String(iso); }
  };
  C.addMonths = function (d, months) {
    var out = new Date(d), day = out.getDate();
    out.setDate(1);
    out.setMonth(out.getMonth() + months);
    var last = new Date(out.getFullYear(), out.getMonth() + 1, 0).getDate();
    out.setDate(Math.min(day, last));
    return out;
  };

  C.api = function (method, url, body, raw) {
    var opts = { method: method, credentials: 'same-origin', headers: {} };
    if (raw) { opts.body = raw; opts.headers['Content-Type'] = raw.type; }
    else if (body !== undefined) { opts.body = JSON.stringify(body); opts.headers['Content-Type'] = 'application/json'; }
    return fetch(url, opts).then(function (r) {
      if (r.status === 204) return null;
      return r.json().catch(function () { return null; }).then(function (j) {
        if (!r.ok) {
          var e = new Error((j && j.error) || 'Une erreur est survenue. Réessayez.');
          e.status = r.status;
          throw e;
        }
        return j;
      });
    }, function () { throw new Error('Connexion impossible. Vérifiez votre réseau.'); });
  };

  /* Image de remplacement : motif et couleur selon le nom du produit, initiale au centre. */
  var PALETTE = [['#3D5470', '#C9B07A'], ['#526A88', '#2F435C'], ['#677E9B', '#B89D65'], ['#7A6332', '#C9B07A'], ['#3D5470', '#5C6778'], ['#4A5D75', '#C9B07A']];
  C.ph = function (name, category) {
    var s = String(name || '?'), sum = 0, i;
    for (i = 0; i < s.length; i++) sum = (sum * 31 + s.charCodeAt(i)) >>> 0;
    var p = PALETTE[sum % PALETTE.length];
    var el = C.h('div', { class: 'ph', 'aria-hidden': 'true' }, C.h('span', null, (s.trim().charAt(0) || '?').toUpperCase()));
    el.style.setProperty('--c1', p[0]); el.style.setProperty('--c2', p[1]);
    return el;
  };

  /* Image d'un produit, avec repli sur l'image de remplacement si le fichier est introuvable. */
  C.productImg = function (p, idx, alt) {
    var id = p.images && p.images[idx == null ? 0 : idx];
    if (!id || !C.HEX32.test(id)) return C.ph(p.name, p.category);
    return C.h('img', {
      src: C.blob(id), alt: alt == null ? p.name : alt, loading: 'lazy',
      onerror: function () { if (this.parentNode) this.parentNode.replaceChild(C.ph(p.name, p.category), this); }
    });
  };

  C.toast = function (msg, isBad) {
    var t = C.$('#toast');
    if (!t) { t = C.h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(t); }
    t.textContent = msg;
    t.className = 'toast show' + (isBad ? ' bad' : '');
    clearTimeout(C._tt);
    C._tt = setTimeout(function () { t.className = 'toast'; }, isBad ? 5000 : 2600);
  };

  /* Réduit une photo avant envoi (1200 px de côté par défaut) et l'envoie. Réservé à l'administrateur. */
  function toBlob(canvas) { return new Promise(function (res) { canvas.toBlob(res, 'image/jpeg', 0.86); }); }
  C.prepImage = function (file, maxSide) {
    if (!/^image\//.test(file.type)) return Promise.reject(new Error('Choisissez une image JPG, PNG ou WebP.'));
    return createImageBitmap(file).then(function (bmp) {
      var k = Math.min(1, (maxSide || 1200) / Math.max(bmp.width, bmp.height));
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      return toBlob(c).then(function (b) { return b || file; });
    }, function () { return file; });
  };
  C.upload = function (file, maxSide) {
    return C.prepImage(file, maxSide).then(function (blob) {
      return C.api('POST', '/api/admin/upload', undefined, blob);
    }).then(function (r) { return r.id; });
  };
})();
