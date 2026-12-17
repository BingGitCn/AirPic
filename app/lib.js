// app/lib.js — shared utilities: DOM, room id, QR, PeerJS config, FS Access, bytes,
// thumbnails, wake lock, and the transfer engine (Link) that both sides run.

// ---------------- DOM ----------------
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
export const show = (node) => { if (node) node.hidden = false; };
export const hide = (node) => { if (node) node.hidden = true; };

// ---------------- room id / routing ----------------
const ROOM_PREFIX = 'airpic-';

export function genRoomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return ROOM_PREFIX + [...bytes].map((b) => b.toString(36).padStart(2, '0')).join('');
}

export function roomUrl(roomId) {
  return location.origin + location.pathname + '#r=' + encodeURIComponent(roomId);
}

export function roomIdFromHash() {
  const m = location.hash.match(/[#&]r=([^&]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

// ---------------- QR ----------------
// Square modules with a quiet zone on plain white — the most reliable combination for phone scanners.
export function renderQr(canvas, data) {
  if (!canvas || !window.qrcode) return;
  const qr = window.qrcode(0, 'M'); // type 0 = auto, ecLevel 'M'
  qr.addData(data || '');
  qr.make();
  const count = qr.getModuleCount();
  const margin = 4;              // quiet zone, in modules
  const size = 256;
  const cell = size / (count + margin * 2);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.width = size;
  canvas.height = size;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#111111';
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) ctx.fillRect((c + margin) * cell, (r + margin) * cell, cell, cell);
    }
  }
}

// ---------------- PeerJS (uses global window.Peer from UMD build) ----------------
export const ICE_CONFIG = {
  // Two STUN sources: Google is unreachable from some networks, the Xiaomi one is public and domestic.
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.miwifi.com:3478' },
  ],
  sdpSemantics: 'unified-plan',
};

export function newPeer(id) {
  if (!window.Peer) throw new Error('PeerJS not loaded');
  return new window.Peer(id, { debug: 1, config: ICE_CONFIG });
}

// ---------------- IndexedDB (tiny kv, for FileSystemDirectoryHandle persistence) ----------------
const IDB_NAME = 'airpic';
const IDB_STORE = 'kv';

function idb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGet(key) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const r = db.transaction(IDB_STORE).objectStore(IDB_STORE).get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function idbSet(key, value) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const r = db.transaction(IDB_STORE, 'readwrite').objectStore(IDB_STORE).put(value, key);
    r.onsuccess = () => resolve();
    r.onerror = () => reject(r.error);
  });
}

// ---------------- File System Access ----------------
export const fsSupported = typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';

export async function pickDirectory() {
  const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
  await idbSet('dir', handle);
  return handle;
}

export async function getStoredDir() {
  try {
    return (await idbGet('dir')) || null;
  } catch {
    return null;
  }
}

// True when the handle is already writable — never prompts (safe outside a user gesture).
export async function canWrite(handle) {
  try {
    return typeof handle.queryPermission !== 'function'
      || await handle.queryPermission({ mode: 'readwrite' }) === 'granted';
  } catch {
    return false;
  }
}

// Needs a user gesture (call from a click).
export async function requestWrite(handle) {
  if (await canWrite(handle)) return true;
  try {
    return typeof handle.requestPermission === 'function'
      && await handle.requestPermission({ mode: 'readwrite' }) === 'granted';
  } catch {
    return false;
  }
}

export function sanitizeName(name) {
  const base = String(name || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/\s+/g, ' ').replace(/^\.+/, '').trim();
  return base.slice(0, 180) || 'file';
}

// Resolve a non-clobbering file handle inside dirHandle for the given desired name.
export async function uniqueFileHandle(dirHandle, name) {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  let candidate = name;
  let i = 1;
  for (;;) {
    try {
      // exists? throws NotFoundError if not
      await dirHandle.getFileHandle(candidate, { create: false });
      candidate = `${stem} (${i})${ext}`;
      i++;
    } catch (err) {
      if (err && err.name === 'TypeMismatchError') { // a directory has this name
        candidate = `${stem} (${i})${ext}`;
        i++;
        continue;
      }
      // NotFoundError → free name
      return dirHandle.getFileHandle(candidate, { create: true });
    }
  }
}

// ---------------- bytes / time ----------------
export function fmtBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1073741824) return `${(n / 1048576).toFixed(1)} MB`;
  return `${(n / 1073741824).toFixed(2)} GB`;
}

export function fmtRate(bytes, ms) {
  if (ms <= 0 || bytes <= 0) return '';
  return `${fmtBytes(bytes / (ms / 1000))}/s`;
}

export function clock(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

// 2026-12-17 14.32.05 — used for pasted screenshots, which arrive as "image.png"
export function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`;
}

export function isImage(mime = '', name = '') {
  return /^image\//.test(mime) || /\.(jpe?g|png|gif|webp|bmp|heic|heif|avif|svg)$/i.test(name);
}

export function fileKind(name = '', mime = '') {
  if (isImage(mime, name)) return 'image';
  if (/^video\//.test(mime) || /\.(mp4|mov|m4v|webm|mkv|3gp|avi)$/i.test(name)) return 'video';
  if (/^audio\//.test(mime) || /\.(mp3|m4a|aac|wav|flac|ogg)$/i.test(name)) return 'audio';
  if (/\.(zip|rar|7z|tar|gz)$/i.test(name)) return 'archive';
  if (/\.(pdf|docx?|xlsx?|pptx?|txt|md|csv)$/i.test(name)) return 'doc';
  return 'file';
}

const ICONS = {
  image: '<svg class="i" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-9 9"/></svg>',
  video: '<svg class="i" viewBox="0 0 24 24"><rect x="3" y="5" width="13" height="14" rx="2"/><path d="M16 10l5-3v10l-5-3z"/></svg>',
  audio: '<svg class="i" viewBox="0 0 24 24"><path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/></svg>',
  archive: '<svg class="i" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 5v3m0 2v3m0 2v3"/></svg>',
  doc: '<svg class="i" viewBox="0 0 24 24"><path d="M14 3v5h5"/><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M9 13h6M9 17h6"/></svg>',
  file: '<svg class="i" viewBox="0 0 24 24"><path d="M14 3v5h5"/><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/></svg>',
};
export function fileIcon(name, mime) {
  return ICONS[fileKind(name, mime)];
}

// ---------------- thumbnails ----------------
// Downscaled copy, so picking fifty 12-megapixel photos doesn't decode fifty full-size images.
export async function makeThumb(blob, max = 480) {
  try {
    if (typeof createImageBitmap !== 'function') return null;
    const bmp = await createImageBitmap(blob);
    const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale));
    const h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(bmp, 0, 0, w, h);
    if (bmp.close) bmp.close();
    const out = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.82));
    return URL.createObjectURL(out || blob);
  } catch {
    return null;   // not a decodable image — the caller shows a file card instead
  }
}

// ---------------- wake lock ----------------
let wakeLock = null;
export async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
    } else if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch {
    wakeLock = null;   // unsupported or refused — transfers simply continue without it
  }
}

// ---------------- download ----------------
// Trigger a browser download for a blob.
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ---------------- transfer engine ----------------
// Control frames are JSON:  {t:'start'|'end'|'ack'|'text'|'ping', …}
// Payload frames are ArrayBuffers:  [u32 transfer id LE][u32 chunk index LE][bytes]
// Every chunk names its transfer and position, so interleaved or missing chunks are
// detected instead of being glued onto whatever file happens to be receiving.
const HEADER = 8;
export const CHUNK_SIZE = 15 * 1024;        // under PeerJS's own 16300-byte frame limit
const BLOCK = 1024 * 1024;                  // the file is read 1 MiB at a time
const HIGH_WATER = 4 * 1024 * 1024;         // pause above this …
const LOW_WATER = 1024 * 1024;              // … resume below it (hysteresis keeps throughput up)
const ACK_TIMEOUT = 120000;
const PING_EVERY = 5000;
const DEAD_AFTER = 30000;
const CLOSED = { ok: false, reason: 'closed' };

// Collects a transfer in memory; commit() yields a Blob.
export function memorySink(mime) {
  const parts = [];
  return {
    write: (buf) => { parts.push(buf); },
    commit: async () => ({ blob: new Blob(parts, { type: mime || 'application/octet-stream' }) }),
    abort: () => { parts.length = 0; },
  };
}

export class Link {
  // handlers: onStart(meta) → sink | Promise<sink>, onProgress(meta, received), onDone(meta, ok, result),
  //           onText(text), onClose()
  constructor(conn, handlers = {}) {
    this.conn = conn;
    this.h = handlers;
    this.seq = 0;
    this.incoming = new Map();   // id → { meta, sink, count, received, held, chain, failed }
    this.acks = new Map();       // id → settle()
    this.jobs = [];              // files waiting their turn
    this.pumping = false;
    this.closed = false;
    this.lastRx = Date.now();
    if (conn.dataChannel) { try { conn.dataChannel.binaryType = 'arraybuffer'; } catch {} }
    conn.on('data', (d) => this.onData(d));
    conn.on('close', () => this.close());
    conn.on('error', () => {});
    this.timer = setInterval(() => this.tick(), PING_EVERY);
  }

  get open() {
    return !this.closed && !!(this.conn && this.conn.open);
  }

  tick() {
    if (this.closed) return;
    if (Date.now() - this.lastRx > DEAD_AFTER) { this.close(); return; }   // silent link = dead link
    this.send({ t: 'ping' });
  }

  send(obj) {
    try { if (this.open) this.conn.send(obj); } catch { /* heartbeat notices a dead link */ }
  }

  sendText(text) {
    if (!this.open) return false;
    this.send({ t: 'text', text });
    return true;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    for (const slot of this.acks.values()) slot.settle({ ok: false, reason: 'closed' });
    for (const rec of this.incoming.values()) {
      rec.failed = rec.failed || 'closed';
      try { rec.sink && rec.sink.abort && rec.sink.abort(); } catch {}
    }
    this.incoming.clear();
    try { if (this.conn.open) this.conn.close(); } catch {}
    if (this.h.onClose) this.h.onClose();
  }

  // ---- outgoing: one file on the wire at a time ----
  sendFile(file, onProgress) {
    return new Promise((resolve, reject) => {
      this.jobs.push({ file, onProgress, resolve, reject });
      this.pump();
    });
  }

  async pump() {
    if (this.pumping) return;
    this.pumping = true;
    try {
      while (this.jobs.length) {
        if (!this.open) break;
        const job = this.jobs.shift();
        try { job.resolve(await this.pushFile(job)); } catch (e) { job.reject(e); }
      }
      if (!this.open) for (const job of this.jobs.splice(0)) job.reject(CLOSED);
    } finally {
      this.pumping = false;
    }
  }

  async pushFile(job) {
    const { file, onProgress } = job;
    const id = ++this.seq;
    const start = performance.now();
    let lastPaint = 0;

    const verdict = new Promise((resolve) => {
      const slot = {
        done: false,
        timer: 0,
        settle: (v) => {
          if (slot.done) return;
          slot.done = true;
          clearTimeout(slot.timer);
          this.acks.delete(id);
          resolve(v);
        },
      };
      slot.timer = setTimeout(() => slot.settle({ ok: false, reason: 'timeout' }), ACK_TIMEOUT);
      this.acks.set(id, slot);
    });

    const meta = { t: 'start', id, name: file.name || `file-${id}`, size: file.size, mime: file.type || '' };
    this.send(meta);
    const dc = this.conn.dataChannel;
    if (dc) { try { dc.bufferedAmountLowThreshold = LOW_WATER; } catch {} }

    let offset = 0;
    let n = 0;
    while (offset < file.size && this.open && this.acks.has(id)) {
      const blockEnd = Math.min(offset + BLOCK, file.size);
      const block = new Uint8Array(await file.slice(offset, blockEnd).arrayBuffer());
      for (let p = 0; p < block.length; p += CHUNK_SIZE) {
        await this.drain();
        if (!this.open) throw CLOSED;
        const part = block.subarray(p, Math.min(p + CHUNK_SIZE, block.length));
        const frame = new Uint8Array(HEADER + part.length);
        const head = new DataView(frame.buffer);
        head.setUint32(0, id, true);
        head.setUint32(4, n, true);
        frame.set(part, HEADER);
        this.conn.send(frame.buffer);
        n++;
      }
      offset = blockEnd;
      const now = performance.now();
      if (onProgress && (offset === file.size || now - lastPaint > 120)) {
        lastPaint = now;
        onProgress(offset, file.size, start);
      }
    }
    if (!this.open) throw CLOSED;

    if (!this.acks.has(id)) return verdict;        // refused while we were still sending
    this.send({ t: 'end', id, chunks: n });
    return verdict;
  }

  // Wait until the socket has drained below LOW_WATER. Event-driven; the timer is only a safety net
  // (background tabs delay events).
  drain() {
    const dc = this.conn.dataChannel;
    if (!dc || dc.bufferedAmount <= HIGH_WATER) return Promise.resolve();
    return new Promise((resolve) => {
      const finish = () => {
        dc.removeEventListener('bufferedamountlow', finish);
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(finish, 800);
      dc.addEventListener('bufferedamountlow', finish);
    });
  }

  // ---- incoming ----
  onData(d) {
    this.lastRx = Date.now();
    if (d instanceof ArrayBuffer) return this.onChunk(d);
    if (ArrayBuffer.isView(d)) return this.onChunk(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength));
    if (!d || typeof d !== 'object') return;
    switch (d.t) {
      case 'start': return this.onStart(d);
      case 'end': return this.onEnd(d.id, d.chunks);
      case 'ack': {
        const slot = this.acks.get(d.id);
        if (slot) slot.settle(d.ok ? { ok: true } : { ok: false, reason: d.reason || 'refused' });
        return;
      }
      case 'text': if (this.h.onText) this.h.onText(String(d.text || '').slice(0, 4000)); return;
      default: return;   // ping
    }
  }

  onStart(meta) {
    const rec = { meta, sink: null, count: 0, received: 0, held: [], chain: Promise.resolve(), failed: null, ready: null };
    // The sink may take a moment to open (a new file on disk); chunks that arrive first are held.
    rec.ready = Promise.resolve()
      .then(() => (this.h.onStart ? this.h.onStart(meta) : memorySink(meta.mime)))
      .then(async (sink) => {
        // The transfer was refused or cut off before the sink was ready.
        if (rec.failed || this.closed) {
          try { sink.abort && sink.abort(); } catch {}
          return sink;
        }
        rec.sink = sink;
        this.flush(rec);
        return sink;
      })
      .catch(() => {
        rec.failed = 'sink';
        rec.held = [];
        this.send({ t: 'ack', id: meta.id, ok: false, reason: 'sink' });
      });
    this.incoming.set(meta.id, rec);
  }

  onChunk(buf) {
    if (buf.byteLength <= HEADER) return;
    const rec = this.incoming.get(new DataView(buf).getUint32(0, true));
    if (!rec) return;                                   // belongs to a transfer that already ended or was refused
    rec.count += 1;
    rec.received += buf.byteLength - HEADER;
    rec.held.push(buf.slice(HEADER));
    this.flush(rec);
    if (this.h.onProgress) this.h.onProgress(rec.meta, rec.received);
  }

  flush(rec) {
    if (!rec.sink || !rec.held.length) return;
    const chunks = rec.held;
    rec.held = [];
    rec.chain = rec.chain
      .then(async () => { for (const c of chunks) await rec.sink.write(c); })
      .catch(() => { rec.failed = 'write'; });
  }

  async onEnd(id, chunks) {
    const rec = this.incoming.get(id);
    this.incoming.delete(id);
    if (!rec) { this.send({ t: 'ack', id, ok: false, reason: 'unknown' }); return; }
    await rec.ready.catch(() => {});                    // small files arrive before the sink is open
    await rec.chain;
    let ok = !rec.failed && rec.count === chunks && rec.received === rec.meta.size && !rec.held.length;
    let result = null;
    if (ok) {
      try { result = await rec.sink.commit(); } catch { ok = false; rec.failed = 'write'; }
    } else {
      try { rec.sink && rec.sink.abort && await rec.sink.abort(); } catch {}
    }
    const reason = ok ? undefined : (rec.failed || 'incomplete');
    this.send({ t: 'ack', id, ok, reason });
    if (this.h.onDone) this.h.onDone(rec.meta, ok, ok ? result : { reason });
  }
}
