'use strict';
const $ = q => document.querySelector(q), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let stream, cap, vid, rec, chunks, t0, off, paused, pAt, tm, det, talk, slides, lastSig, worker, busy, lastOcr, roles, data, url = [];
const R0 = { s: { x: .02, y: .06, w: .72, h: .66 }, c: { x: .1, y: .74, w: .8, h: .16 } }; let R; try { R = JSON.parse(localStorage.areas) || R0; } catch (e) { R = structuredClone(R0); }
const now = () => (paused ? pAt : performance.now()) - t0 - off, name = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const show = id => ['setup', 'live', 'rev'].forEach(x => $('#' + x).hidden = x !== id);
const W = name => new URL('ocr/' + name, location.href).href;
async function ocr() { if (!worker) { await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'ocr/tesseract.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); }); worker = await Tesseract.createWorker('spa', 1, { workerPath: W('worker.min.js'), workerBlobURL: false, corePath: W('tesseract-core-simd-lstm.wasm.js'), langPath: W('').slice(0, -1), gzip: false, cacheMethod: 'none' }); } return worker; }
const read = async c => (await ocr()).recognize(Clase.prep(c), {}, { blocks: true, text: true });
const fail = t => { $('#err').textContent = t; };
$('#title').value = localStorage.title || ''; $('#prof').value = localStorage.prof || '';

$('#go').onclick = async () => {
  fail(''); localStorage.title = $('#title').value; localStorage.prof = $('#prof').value;
  if (!navigator.mediaDevices?.getDisplayMedia) return fail('Abre esta página en Chrome o Edge, en una computadora.');
  try { stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: $('#aud').checked, systemAudio: 'include', selfBrowserSurface: 'exclude' }); } catch (e) { return fail('No elegiste qué compartir. Toca de nuevo “Compartir la clase”.'); }
  const v = stream.getVideoTracks()[0]; v.onended = finish; vid = document.createElement('video'); vid.muted = true; vid.srcObject = new MediaStream([v]); await vid.play(); cap = window.ImageCapture ? new ImageCapture(v) : null;
  t0 = performance.now(); off = 0; paused = false; det = new Clase.Slides(); talk = new Clase.Talk([$('#prof').value.trim()]); slides = []; lastSig = null; lastOcr = -9e9; busy = false; chunks = []; rec = null; $('#th').innerHTML = ''; $('#talk').innerHTML = '<p class="hint">Cuando aparezcan subtítulos, verás el texto aquí.</p>';
  const a = stream.getAudioTracks(); if (a.length) { rec = new MediaRecorder(new MediaStream(a), { audioBitsPerSecond: 40000 }); rec.ondataavailable = e => e.data.size && chunks.push(e.data); rec.start(5000); }
  show('live'); place(); ocr().catch(() => {}); // el reloj va en un worker para que el navegador no lo frene en segundo plano
  tm = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),1000)'], { type: 'text/javascript' }))); tm.onmessage = beat; onbeforeunload = e => { e.preventDefault(); return ''; };
};
async function grab() { try { if (cap) { const b = await cap.grabFrame(); return { s: b, w: b.width, h: b.height }; } } catch (e) {} return vid.videoWidth ? { s: vid, w: vid.videoWidth, h: vid.videoHeight } : null; }
let inBeat = false;
async function beat() {
  $('#st').textContent = `${paused ? 'En pausa' : 'Capturando'} ${Clase.hms(now())}${rec ? '' : ', sin audio'}`; if (paused || inBeat || !stream) return; inBeat = true;
  try { const f = await grab(); if (!f) return; const cv = $('#cv'), k = Math.min(1, 1100 / f.w); if (cv.width !== Math.round(f.w * k)) { cv.width = Math.round(f.w * k); cv.height = Math.round(f.h * k); } cv.getContext('2d').drawImage(f.s, 0, 0, cv.width, cv.height);
    const t = now(), sc = Clase.crop(f.s, f.w, f.h, R.s, 1600); if (det.step(Clase.sig(sc))) keep(sc, Math.max(0, t - 1000));
    if (!busy && t - lastOcr > 1800) { const cc = Clase.crop(f.s, f.w, f.h, R.c), g = Clase.sig(cc); if (!lastSig || Clase.diff(g, lastSig, 7) > .01) { lastSig = g; lastOcr = t; busy = true; read(cc).then(r => { talk.add(t, Clase.lines(r)); drawTalk(); }).catch(() => {}).finally(() => { busy = false; }); } }
    f.s.close?.(); } finally { inBeat = false; }
}
function keep(c, t) { const s = { t, f: name('f') + '.jpg', on: true }; slides.push(s); s.p = new Promise(ok => c.toBlob(b => { s.b = b; s.u = URL.createObjectURL(b); url.push(s.u); const i = new Image(); i.src = s.u; i.alt = 'Diapositiva del minuto ' + Clase.hms(t); $('#th').prepend(i); ok(); }, 'image/jpeg', .84)); }
function drawTalk() { const r = Clase.roles([...new Set(talk.l.map(e => e.name))].filter(Boolean), $('#prof').value.trim()), e = $('#talk'), end = e.parentNode.scrollHeight - e.parentNode.scrollTop - e.parentNode.clientHeight < 80; if (talk.l.length) e.innerHTML = talk.l.slice(-60).map(x => `<p>${x.name ? `<b class="${r[x.name]}">${esc(x.name)}:</b> ` : ''}${esc(x.text)}</p>`).join(''); if (end) e.parentNode.scrollTop = 1e9; }
$('#shot').onclick = async () => { const f = await grab(); if (!f) return; const c = Clase.crop(f.s, f.w, f.h, R.s, 1600); det.force(Clase.sig(c)); keep(c, now()); };
$('#pause').onclick = () => { if (paused) { off += performance.now() - pAt; paused = false; rec?.resume(); } else { pAt = performance.now(); paused = true; rec?.pause(); } $('#pause').textContent = paused ? 'Continuar' : 'Pausar'; };
$('#end').onclick = finish;
async function finish() {
  if (!stream) return; const ms = now(), s = stream; stream = null; tm.terminate(); $('#st').textContent = 'Preparando tu clase…';
  let audio = null; if (rec) { await new Promise(ok => { rec.onstop = ok; rec.state === 'inactive' ? ok() : rec.stop(); }); if (chunks.length) audio = { f: name('a') + '.aud', b: new Blob(chunks), ms: Math.round(ms) }; } s.getTracks().forEach(t => t.stop()); await Promise.all(slides.map(x => x.p));
  for (let i = 0; i < 80 && busy; i++) await new Promise(r => setTimeout(r, 100));
  for (const [i, x] of slides.entries()) { $('#st').textContent = `Leyendo diapositivas: ${i + 1} de ${slides.length}`; try { const b = await createImageBitmap(x.b), r = await read(Clase.crop(b, b.width, b.height, { x: 0, y: 0, w: 1, h: 1 })); x.text = r.data.confidence > 45 ? Clase.lines(r).join('\n') : ''; } catch (e) { x.text = ''; } }
  const tk = talk.end(); data = { v: 1, title: $('#title').value.trim() || 'Clase del ' + new Date().toLocaleDateString('es-GT', { day: 'numeric', month: 'long' }), at: Date.now() - Math.round(ms), ms: Math.round(ms), talk: tk, slides, audio }; roles = Clase.roles([...new Set(tk.map(x => x.name).filter(Boolean))], $('#prof').value.trim()); data.roles = roles; review();
}
function review() {
  show('rev'); $('#st').textContent = 'Clase lista'; const n = Object.keys(roles); $('#sum').textContent = `${Clase.hms(data.ms)} de clase, ${slides.length} diapositivas, ${n.length} personas${data.audio ? ' y audio guardado' : ''}.`;
  $('#who').innerHTML = n.map((x, i) => `<div data-i="${i}"><input value="${esc(x)}" aria-label="Nombre"><button data-r="c" class="${roles[x] === 'c' ? 'on' : ''}">Catedrático</button><button data-r="a" class="${roles[x] === 'a' ? 'on' : ''}">Alumno</button></div>`).join('') || '<p class="hint">No se leyeron nombres. Revisa que los subtítulos estuvieran activados y dentro del cuadro naranja.</p>';
  $('#pick').innerHTML = slides.map((s, i) => `<button data-i="${i}" class="${s.on ? '' : 'off'}" aria-pressed="${s.on}"><img src="${s.u}" alt="">${Clase.hms(s.t)}${s.on ? '' : ', quitada'}</button>`).join(''); const d = { ...data, slides: slides.filter(s => s.on) }; $('#doc').innerHTML = `<h1>${esc(data.title)}</h1>` + Clase.html(d, esc); $('#doc').querySelectorAll('img').forEach(i => { i.src = slides.find(s => i.getAttribute('src').endsWith(s.f)).u; });
}
$('#who').onclick = e => { const b = e.target.closest('button'); if (!b) return; roles[Object.keys(roles)[b.parentNode.dataset.i]] = b.dataset.r; review(); };
$('#who').onchange = e => { const k = Object.keys(roles)[e.target.parentNode.dataset.i], v = e.target.value.trim(); if (!v || v === k) return; data.talk.forEach(x => { if (x.name === k) x.name = v; }); const r = {}; for (const x in roles) if (x === k) r[v] ??= roles[k]; else r[x] = roles[x]; data.roles = roles = r; review(); };
$('#pick').onclick = e => { const b = e.target.closest('button'); if (b) { slides[b.dataset.i].on ^= 1; review(); } };
$('#pdf').onclick = () => print(); $('#again').onclick = () => { if (confirm('¿Empezar otra clase? Descarga esta primero si todavía no lo hiciste.')) { onbeforeunload = null; location.reload(); } };

/* ----- Archivo para la app: un zip sin comprimir ----- */
const CT = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n; }), crc = u => { let c = -1; for (let i = 0; i < u.length; i++) c = CT[(c ^ u[i]) & 255] ^ c >>> 8; return (c ^ -1) >>> 0; };
function zip(files) { const parts = [], dir = []; let pos = 0; for (const [n, u] of files) { const nm = new TextEncoder().encode(n), c = crc(u), h = new DataView(new ArrayBuffer(30)), d = new DataView(new ArrayBuffer(46)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, c, true); h.setUint32(18, u.length, true); h.setUint32(22, u.length, true); h.setUint16(26, nm.length, true); d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true); d.setUint16(6, 20, true); d.setUint32(16, c, true); d.setUint32(20, u.length, true); d.setUint32(24, u.length, true); d.setUint16(28, nm.length, true); d.setUint32(42, pos, true); parts.push(h, nm, u); dir.push(d, nm); pos += 30 + nm.length + u.length; }
  const len = dir.reduce((a, x) => a + x.byteLength, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, len, true); e.setUint32(16, pos, true); return new Blob([...parts, ...dir, e], { type: 'application/zip' }); }
$('#save').onclick = async () => {
  const on = slides.filter(s => s.on), j = { v: 1, title: data.title, at: data.at, ms: data.ms, roles, talk: data.talk, slides: on.map(({ t, f, text }) => ({ t, f, text })), audio: data.audio && { f: data.audio.f, ms: data.audio.ms } }, u8 = async b => new Uint8Array(await b.arrayBuffer());
  const files = [['clase.json', new TextEncoder().encode(JSON.stringify(j))]]; for (const s of on) files.push(['img/' + s.f, await u8(s.b)]); if (data.audio) files.push(['aud/' + data.audio.f, await u8(data.audio.b)]);
  const a = document.createElement('a'); a.href = URL.createObjectURL(zip(files)); a.download = `Clase ${data.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim()} ${new Date(data.at).toLocaleDateString('sv')}.zip`; a.click(); onbeforeunload = null;
};
/* ----- Cuadros que se arrastran ----- */
function place() { for (const [k, id] of [['s', '#rs'], ['c', '#rc']]) { const e = $(id), r = R[k]; e.style.cssText = `left:${r.x * 100}%;top:${r.y * 100}%;width:${r.w * 100}%;height:${r.h * 100}%`; } }
for (const [k, id] of [['s', '#rs'], ['c', '#rc']]) $(id).onpointerdown = e => { e.preventDefault(); const b = $('#stage').getBoundingClientRect(), el = $(id), r = { ...R[k] }, sz = e.target.tagName === 'I', x0 = e.clientX, y0 = e.clientY, c = (v, a, z) => Math.max(a, Math.min(z, v)); el.setPointerCapture(e.pointerId);
  el.onpointermove = m => { const dx = (m.clientX - x0) / b.width, dy = (m.clientY - y0) / b.height; if (sz) { R[k].w = c(r.w + dx, .08, 1 - r.x); R[k].h = c(r.h + dy, .05, 1 - r.y); } else { R[k].x = c(r.x + dx, 0, 1 - r.w); R[k].y = c(r.y + dy, 0, 1 - r.h); } place(); }; el.onpointerup = () => { el.onpointermove = null; localStorage.areas = JSON.stringify(R); lastSig = null; if (k === 's') det.saved = det.saved.slice(0, 0); }; };
