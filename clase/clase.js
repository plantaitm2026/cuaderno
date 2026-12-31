'use strict';
/* ===== Modo clase: lógica común de la tablet y la computadora ===== */
const Clase = (() => {
  const GW = 32, GH = 18, nz = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
  
  /** Recorta una parte (en proporción 0..1) de una imagen, video o lienzo. */
  function crop(src, W, H, r, maxW) { const w = W * r.w, k = Math.min(1, (maxW || 1e9) / w), c = mk(w * k, H * r.h * k); c.getContext('2d', { willReadFrequently: true }).drawImage(src, W * r.x, H * r.y, w, H * r.h, 0, 0, c.width, c.height); return c; }
  function sig(c) { const s = mk(GW, GH), x = s.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, GW, GH); const d = x.getImageData(0, 0, GW, GH).data, o = new Uint8Array(GW * GH); for (let i = 0; i < o.length; i++) o[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11; return o; }
  const diff = (a, b, t = 9) => { let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > t) n++; return n / a.length; };
  /** Avisa cuando aparece una diapositiva nueva y ya se quedó quieta. */
  class Slides { constructor() { this.saved = []; this.prev = null; this.still = 0; }
    step(s) { this.still = this.prev && diff(s, this.prev, 6) < .04 ? this.still + 1 : 0; this.prev = s; if (this.still < 1 || this.saved.some((x, i) => diff(s, x) < (i === this.saved.length - 1 ? .07 : .035))) return false; this.saved.push(s); return true; }
    force(s) { this.saved.push(s); } }
  /** Limpia el recorte para leerlo: empareja la luz y deja letra negra sobre blanco. */
  function prep(c) {
    const k = Math.min(3, Math.max(1, 1500 / c.width)), w = Math.round(c.width * k), h = Math.round(c.height * k), o = mk(w, h), x = o.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, w, h);
    const D = x.getImageData(0, 0, w, h), d = D.data; let m = 0, n = 0; for (let i = 0; i < d.length; i += 64) { m += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; n++; } const dark = m / n < 128;
    let lo = 255, hi = 0; const H = new Uint32Array(256); for (let i = 0; i < d.length; i += 4) { const v = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11 | 0; d[i] = v; H[v]++; } let a = 0; const T = d.length / 4; for (let i = 0; i < 256; i++) { a += H[i]; if (a > T * .01) { lo = i; break; } } a = 0; for (let i = 255; i >= 0; i--) { a += H[i]; if (a > T * .01) { hi = i; break; } }
    for (let i = 0; i < d.length; i += 4) { let v = Math.max(0, Math.min(255, (d[i] - lo) * 255 / Math.max(1, hi - lo))); if (dark) v = 255 - v; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; } x.putImageData(D, 0, 0); return o;
  }
  const lines = r => (r.data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines)).filter(l => l.confidence > 35).map(l => l.text.replace(/\s+/g, ' ').trim()).filter(t => /[\p{L}\p{N}]{2}/u.test(t));

  const LOW = /^(de|del|la|las|los|y|e|da|do|dos|van|von)$/;
  const trimName = t => t.replace(/^[^\p{L}]+/u, '').replace(/[^\p{L}.)]+$/u, '').trim();
  function looksName(t) { const n = trimName(t), w = n.split(' '); return n.length > 2 && n.length < 42 && w.length < 7 && !/[,;:!?¿¡]/.test(n) && !/[^.]\.\s*$/.test(n.replace(/\b\p{L}{1,4}\.$/u, '')) && w.every(x => LOW.test(x) || /^\p{Lu}/u.test(x) || /^\(/.test(x)) && w.some(x => x.length > 2); }
  /** Lee los renglones de subtítulos: el nombre va arriba del texto (Meet) o antes de dos puntos (Zoom). */
  function parse(ls, known) {
    const out = [], K = n => known.find(k => near(k, n)); let cur = null;
    ls.forEach((l, i) => { const m = l.match(/^([^:]{3,40}):\s+(.{2,})$/), nm = m && looksName(m[1]) ? trimName(m[1]) : null; if (nm) { cur = { name: K(nm) || nm, text: m[2] }; out.push(cur); return; }
      const k = trimName(l); if (K(k) || (looksName(l) && i < ls.length - 1)) { cur = { name: K(k) || k, text: '' }; out.push(cur); return; } if (!cur) { cur = { name: '', text: '' }; out.push(cur); } cur.text += (cur.text ? ' ' : '') + l; });
    return out.filter(b => b.text);
  }
  function lev(a, b) { const p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let q = p[0]; p[0] = i; for (let j = 1; j <= b.length; j++) { const t = p[j]; p[j] = Math.min(p[j] + 1, p[j - 1] + 1, q + (a[i - 1] === b[j - 1] ? 0 : 1)); q = t; } } return p[b.length]; }
  const near = (a, b) => { a = nz(a).replace(/[^a-z0-9ñ ]/g, ''); b = nz(b).replace(/[^a-z0-9ñ ]/g, ''); return !!a && !!b && (a === b || lev(a, b) <= Math.max(1, Math.floor(Math.min(a.length, b.length) / 6))); };
  const wd = s => s.split(/\s+/).filter(Boolean), kw = w => nz(w).replace(/[^\p{L}\p{N}]/gu, '');
  /** Une lecturas seguidas: los subtítulos avanzan, se repiten y se corrigen solos. */
  function join(old, neu) {
    const A = wd(old), B = wd(neu); if (!A.length) return neu; const a = A.map(kw), b = B.map(kw), from = Math.max(0, a.length - 90); let best = 0, at = -1;
    for (let i = from; i < a.length; i++) { const n = Math.min(a.length - i, b.length); let ok = 0; for (let j = 0; j < n; j++) if (a[i + j] === b[j] || (a[i + j].length > 4 && lev(a[i + j], b[j]) < 2)) ok++; const sc = ok / n; if ((ok >= Math.min(3, b.length) && sc >= .55 || !i && sc >= .8) && ok > best) { best = ok; at = i; } }
    if (at >= 0) return b.length >= a.length - at ? [...A.slice(0, at), ...B].join(' ') : old;
    if (a.slice(from).join(' ').includes(b.join(' '))) return old; const mid = b.findIndex((_, i) => i && b.slice(i, i + 4).length > 2 && a.slice(-4).join(' ') === b.slice(i, i + 4).join(' ')); return mid > 0 ? old + ' ' + B.slice(mid + 4).join(' ') : null;
  }
  class Talk { constructor(known = []) { this.l = []; this.n = {}; this.known = known.filter(Boolean); }
    add(t, ls) { const names = [...this.known, ...Object.keys(this.n).filter(k => this.n[k] > 1)];
      for (const b of parse(ls, names)) {
        if (b.name) { const k = Object.keys(this.n).find(x => near(x, b.name)); if (k) b.name = k; this.n[b.name] = (this.n[b.name] || 0) + 1; }
        let done = false; for (let i = this.l.length - 1; i >= Math.max(0, this.l.length - 4); i--) { const e = this.l[i]; if (b.name && e.name !== b.name) continue; const j = join(e.text, b.text); if (j != null) { if (j !== e.text) e.last = t; e.text = j; done = true; break; } if (b.name) break; }
        if (!done) { const e = this.l.at(-1); if (!b.name && e && t - e.last < 20000) b.name = e.name; if (e && e.name === b.name && t - e.last < 20000) { e.text += ' ' + b.text; e.last = t; } else this.l.push({ t, name: b.name, text: b.text, last: t }); }
      } }
    end() { // un nombre visto una sola vez casi siempre es un error de lectura
      const out = []; for (const e of this.l) { let { t, name, text, last } = e; if (name && this.n[name] < 2 && !this.known.some(k => near(k, name))) { text = name + ' ' + text; name = out.at(-1)?.name || ''; } const p = out.at(-1); if (p && p.name === name) { p.text += ' ' + text; p.end = last; } else out.push({ t, name, text, end: last }); } return out; } }
  const roles = (names, prof) => Object.fromEntries(names.map(n => [n, prof && (near(n, prof) || nz(n).split(' ').filter(w => w.length > 3 && nz(prof).split(/\W+/).includes(w)).length > 1 || (nz(prof).split(/\W+/).filter(w => w.length > 3).length === 1 && nz(n).split(' ').includes(nz(prof).split(/\W+/).filter(w => w.length > 3)[0]))) ? 'c' : 'a']));
  const hms = ms => { const s = Math.round(ms / 1000), p = n => String(n).padStart(2, '0'), h = s / 3600 | 0; return (h ? h + ':' + p((s / 60 | 0) % 60) : (s / 60 | 0)) + ':' + p(s % 60); };
  /** Arma la nota: cada diapositiva seguida de lo que se dijo mientras estaba en pantalla. */
  function html(d, e) {
    const ev = [...d.slides.map(s => ({ t: s.t, s })), ...d.talk.flatMap(k => split(k).map(x => ({ t: x.t, k: x })))].sort((a, b) => a.t - b.t || (a.s ? -1 : 1)); let who = null;
    return ev.map(x => { if (x.s) { who = null; return `<img src="/img/${x.s.f}" alt="Diapositiva"><div class="s1"><span class="s1">Diapositiva, minuto ${hms(x.t)}</span></div>${x.s.text ? `<div class="n1 g1">${x.s.text.split('\n').map(l => e(l)).join('<br>')}</div>` : ''}`; }
      const k = x.k, r = d.roles[k.name], tag = k.name ? `${r === 'c' ? 'Catedrático' : 'Alumno'} (${k.name})` : '', h = tag && who !== k.name ? `<span class="b1 ${r === 'c' ? 'c1' : 'c6'}">${e(tag)}:</span> ` : ''; who = k.name; return `<div class="g1">${h}${e(k.text)}</div>`; }).join('');
  }
  /** Reparte un turno largo en párrafos para que quede junto a su diapositiva. */
  function split(k) { const s = k.text.match(/[^.?!]+[.?!]*\s*/g) || [k.text], out = []; const total = k.text.length || 1, dur = Math.max(0, (k.end || k.t) - k.t); let b = '', pos = 0, at = 0; for (const x of s) { b += x; pos += x.length; if (b.length > 320) { out.push({ t: k.t + dur * at / total, name: k.name, text: b.trim() }); b = ''; at = pos; } } if (b.trim()) out.push({ t: k.t + dur * at / total, name: k.name, text: b.trim() }); return out; }
  return { crop, sig, diff, Slides, prep, lines, parse, join, Talk, roles, html, near, hms, GW, GH };
})();
