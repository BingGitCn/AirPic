// app/chat.js — the conversation view shared by both sides: message bubbles,
// the send queue (Outbox), receive progress (Inbox), lightbox and toast.
import * as lib from './lib.js?v=25';
import { t, has } from './i18n.js?v=25';

const ICO_CHECK = '<svg class="i" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const ICO_CLOSE = '<svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';

export function reasonText(reason) {
  const key = 'reason.' + reason;
  return has(key) ? t(key) : t('reason.refused');
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast(t('chat.copied'));
  } catch { /* clipboard blocked */ }
}

let toastTimer = 0;
export function toast(text) {
  const node = lib.$('#toast');
  if (!node) return;
  node.textContent = text;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, 2200);
}

// Full-screen image preview with optional action buttons.
export function openLightbox(url, name, actions = [], hint = '') {
  closeLightbox();
  const node = lib.el(`
    <div class="lightbox" role="dialog" aria-label="${name}">
      <img alt="">
      <div class="lb-bar">
        <span class="lb-name"></span>
        <span class="lb-hint"></span>
        <span class="lb-actions"></span>
        <button class="lb-btn lb-close" type="button" aria-label="Close">${ICO_CLOSE}</button>
      </div>
    </div>`);
  node.querySelector('img').src = url;
  node.querySelector('.lb-name').textContent = name;
  node.querySelector('.lb-hint').textContent = hint;
  const box = node.querySelector('.lb-actions');
  for (const a of actions) {
    const b = lib.el('<button class="lb-btn lb-primary" type="button"></button>');
    b.textContent = a.label;
    b.addEventListener('click', a.fn);
    box.appendChild(b);
  }
  node.addEventListener('click', (e) => { if (e.target === node || e.target.tagName === 'IMG') closeLightbox(); });
  node.querySelector('.lb-close').addEventListener('click', closeLightbox);
  document.body.appendChild(node);
  return node;
}

export function closeLightbox() {
  const node = lib.$('.lightbox');
  if (node) node.remove();
}

// ---------------- conversation stream ----------------
export class Stream {
  // scroller: element that scrolls the conversation ('window' on the phone, the stream itself on desktop)
  constructor(root, scroller = null) {
    this.root = root;
    this.win = scroller === 'window';
    this.used = false;
    this.pinned = true;
    this.inner = lib.el('<div class="stream-inner"></div>');
    this.empty = lib.el('<div class="empty"></div>');
    this.inner.appendChild(this.empty);
    root.appendChild(this.inner);
    const mark = () => { this.pinned = this.atBottom(); };
    (this.win ? window : root).addEventListener('scroll', mark, { passive: true });
  }

  get scroller() { return this.win ? document.documentElement : this.root; }

  atBottom() {
    const s = this.scroller;
    return s.scrollHeight - s.scrollTop - s.clientHeight < 90;
  }

  toBottom() {
    if (this.win) window.scrollTo({ top: this.scroller.scrollHeight, behavior: 'smooth' });
    else this.root.scrollTo({ top: this.root.scrollHeight, behavior: 'smooth' });
  }

  add(node, soft = false) {
    const stick = this.pinned;
    // Notices written while the empty state is still up go above it, like a time stamp at the top of a chat.
    if (soft && !this.used) this.inner.insertBefore(node, this.empty);
    else {
      if (!soft) { this.used = true; this.empty.hidden = true; }
      this.inner.appendChild(node);
    }
    if (stick) requestAnimationFrame(() => this.toBottom());
  }

  // Shown until the first real message arrives.
  setEmpty(title, body, hints = []) {
    if (this.used) return;
    this.empty.hidden = false;
    this.empty.replaceChildren();
    const card = lib.el(`
      <div class="empty-card">
        <div class="empty-ico">${ICO_ARROWS}</div>
        <h2></h2>
        <p></p>
      </div>`);
    card.querySelector('h2').textContent = title;
    card.querySelector('p').textContent = body;
    if (hints.length) {
      const row = lib.el('<div class="chips"></div>');
      for (const h of hints) {
        const c = lib.el('<span class="chip"></span>');
        c.textContent = h;
        row.appendChild(c);
      }
      card.appendChild(row);
    }
    this.empty.replaceChildren(card);
  }

  // Centre-aligned grey notice, like a chat time stamp. Notices don't count as content.
  sys(text) {
    const node = lib.el('<div class="sys"></div>');
    node.textContent = text;
    this.add(node, true);
  }

  text(side, text) {
    const node = lib.el(`<div class="msg ${side} text"><div class="bubble text"></div></div>`);
    const bubble = node.querySelector('.bubble');
    bubble.textContent = text;
    bubble.title = t('chat.clickToCopy');
    bubble.addEventListener('click', () => copyText(text));
    this.add(node);
    return node;
  }

  file(side, info) {
    const msg = new FileMsg(side, info);
    this.add(msg.node);
    return msg;
  }
}

const ICO_ARROWS = '<svg class="i" viewBox="0 0 24 24"><path d="M4 8h13M14 4.5L17.5 8 14 11.5"/><path d="M20 16H7M10 12.5L6.5 16l3.5 3.5"/></svg>';

// One file bubble. Same shape on both sides: "me" = sent by this device, "them" = received.
class FileMsg {
  constructor(side, info) {
    this.side = side;
    this.info = info;
    this.image = !!info.image;
    this.kind = 'queued';
    this._onOpen = null;
    this.node = this.build();
  }

  set onOpen(fn) {
    this._onOpen = fn;
    const thumb = this.node.querySelector('.thumb');
    if (thumb) thumb.classList.toggle('openable', !!fn);
  }

  get onOpen() { return this._onOpen; }

  build() {
    const sideCol = this.side === 'me'
      ? `<div class="mside"><span class="mico"></span><span class="mtext"></span><button class="mact" type="button" hidden></button></div>`
      : '';
    const foot = `<div class="ifoot"><span class="iname"></span><button class="faction" type="button" hidden></button></div>`;
    const bubble = this.image
      ? `<div class="bubble image"><div class="thumb noimg">${lib.fileIcon(this.info.name, this.info.mime)}<img alt=""><div class="pbar"><i></i></div><span class="pct"></span></div>${this.side === 'them' ? foot : ''}</div>`
      : `<div class="bubble file"><span class="ficon">${lib.fileIcon(this.info.name, this.info.mime)}</span>
           <div class="fmeta"><div class="fname"></div><div class="fsub"></div><div class="pbar"><i></i></div></div>
           <button class="faction" type="button" hidden></button></div>`;
    const node = lib.el(`<div class="msg ${this.side} ${this.image ? 'image' : 'file'}">${sideCol}${bubble}</div>`);
    const nameEl = node.querySelector('.fname, .iname');
    if (nameEl) nameEl.textContent = this.info.name || '';
    const sub = node.querySelector('.fsub');
    if (sub) sub.textContent = lib.fmtBytes(this.info.size || 0);
    node.dataset.kind = lib.fileKind(this.info.name, this.info.mime);
    if (this.image) {
      const thumb = node.querySelector('.thumb');
      thumb.addEventListener('click', () => { if (this._onOpen) this._onOpen(); });
    }
    return node;
  }

  setImage(url) {
    if (!this.image || !url) return;
    const thumb = this.node.querySelector('.thumb');
    const img = thumb.querySelector('img');
    img.addEventListener('error', () => this.toCard(), { once: true });
    img.addEventListener('load', () => thumb.classList.remove('noimg'), { once: true });
    img.src = url;
  }

  // The thumbnail could not be decoded (e.g. HEIC on a PC) — show a plain file card instead.
  toCard() {
    const node = this.node;
    const card = lib.el(`<div class="bubble file"><span class="ficon">${lib.fileIcon(this.info.name, this.info.mime)}</span>
        <div class="fmeta"><div class="fname"></div><div class="fsub"></div><div class="pbar"><i></i></div></div>
        <button class="faction" type="button" hidden></button></div>`);
    card.querySelector('.fname').textContent = this.info.name || '';
    const oldSub = node.querySelector('.fsub, .iname');
    card.querySelector('.fsub').textContent = oldSub ? oldSub.textContent : lib.fmtBytes(this.info.size || 0);
    if (this.side === 'them') {
      const oldBtn = node.querySelector('.faction');
      const btn = card.querySelector('.faction');
      btn.textContent = oldBtn ? oldBtn.textContent : '';
      btn.hidden = !oldBtn || oldBtn.hidden;
      btn.onclick = () => { const f = this.saveFn; if (f) f(); };
    }
    const bar = node.querySelector('.pbar i');
    if (bar) card.querySelector('.pbar i').style.width = bar.style.width;
    node.querySelector('.bubble').replaceWith(card);
    this.image = false;
    node.classList.remove('image');
    node.classList.add('file');
  }

  setSave(fn, label) {
    this.saveFn = fn;
    this.action(label || t('msg.save'), fn);
  }

  progress(done, total, rate) {
    const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 100;
    this.node.querySelectorAll('.pbar i').forEach((i) => { i.style.width = pct + '%'; });
    const speed = rate ? ` · ${rate}` : '';
    const p = this.node.querySelector('.pct');
    if (p) p.textContent = pct + '%' + speed;
    const sub = this.node.querySelector('.fsub');
    if (sub) sub.textContent = `${lib.fmtBytes(done)} / ${lib.fmtBytes(total)}${speed}`;
    const tx = this.node.querySelector('.mtext');
    if (tx && !this.image) tx.textContent = `${t('chat.sending')} ${pct}%`;
  }

  // kind: queued | sending | done | failed | interrupted
  state(kind, label) {
    this.kind = kind;
    this.node.dataset.state = kind;
    const ico = this.node.querySelector('.mico');
    if (ico) ico.className = 'mico ' + (kind === 'done' ? 'ok' : kind === 'failed' ? 'err' : 'spin');
    if (ico && kind === 'done') ico.innerHTML = ICO_CHECK;
    if (ico && kind === 'failed') ico.textContent = '!';
    const tx = this.node.querySelector('.mtext');
    if (tx) {
      tx.textContent = kind === 'queued' ? t('chat.queued')
        : kind === 'done' ? (label || t('chat.sent'))
        : kind === 'failed' ? (label || t('msg.sendFailed', { reason: reasonText('refused') }))
        : kind === 'interrupted' ? t('chat.interrupted')
        : kind === 'sending' ? t('chat.sending')
        : tx.textContent;
    }
    if (kind === 'done' || kind === 'failed') {
      this.node.querySelectorAll('.pbar').forEach((b) => { b.hidden = true; });
      const p = this.node.querySelector('.pct');
      if (p) p.hidden = true;
    }
    // A finished file card shows its size, not the last progress read-out.
    if (kind === 'done' && this.side === 'me') {
      const sub = this.node.querySelector('.fsub');
      if (sub) sub.textContent = lib.fmtBytes(this.info.size || 0);
    }
    if (this.side === 'them' && kind === 'done' && label && this.node.querySelector('.fsub')) {
      this.node.querySelector('.fsub').textContent = label;
    }
    if (this.side === 'them' && kind === 'failed') {
      const name = this.node.querySelector('.iname, .fsub');
      if (name) {
        name.textContent = label || t('msg.receiveFailed', { reason: reasonText('refused') });
        name.classList.add('err');
      }
    }
  }

  action(label, fn) {
    const btn = this.node.querySelector(this.side === 'me' ? '.mact' : '.faction');
    if (!btn) return;
    btn.textContent = label;
    btn.hidden = false;
    btn.onclick = fn;
  }
}

// ---------------- outgoing queue ----------------
// One file on the wire at a time. A transfer cut off by a dropped link goes back to the
// front of the queue and resumes by itself once the link is open again.
export class Outbox {
  // opts: getLink(), onActive(bool), thumbFor(file), interruptedLabel?
  constructor(opts) {
    this.opts = opts;
    this.stream = opts.stream;
    this.jobs = [];
    this.busy = false;
  }

  add(file) {
    const msg = this.stream.file('me', { name: file.name, size: file.size, mime: file.type, image: lib.isImage(file.type, file.name) });
    msg.state('queued');
    if (lib.isImage(file.type, file.name)) {
      if (this.opts.thumbFor) this.opts.thumbFor(file).then((url) => url && msg.setImage(url));
      else msg.setImage(URL.createObjectURL(file));
    }
    this.jobs.push({ file, msg });
    this.drain();
    return msg;
  }

  async drain() {
    if (this.busy) return;
    const link = this.opts.getLink();
    if (!link || !link.open) return;
    this.busy = true;
    if (this.opts.onActive) this.opts.onActive(true);
    while (this.jobs.length) {
      if (!link.open) break;
      const job = this.jobs.shift();
      job.msg.state('sending');
      let res;
      try {
        res = await link.sendFile(job.file, (got, total, start) => job.msg.progress(got, total, lib.fmtRate(got, performance.now() - start)));
      } catch {
        res = { ok: false, reason: 'closed' };
      }
      if (res.ok) {
        job.msg.state('done');
      } else if (res.reason === 'closed') {
        this.jobs.unshift(job);
        break;
      } else {
        job.msg.state('failed', t('msg.sendFailed', { reason: reasonText(res.reason) }));
        job.msg.action(t('chat.retry'), () => this.requeue(job));
      }
    }
    this.busy = false;
    if (!link.open) this.interrupt();   // includes the transfer that was on the wire
    if (this.opts.onActive) this.opts.onActive(this.jobs.length > 0);
  }

  requeue(job) {
    job.msg.node.querySelector('.mact').hidden = true;
    this.jobs.unshift(job);
    job.msg.state('queued');
    this.drain();
  }

  // The link dropped: park what is left and keep the user informed.
  interrupt() {
    for (const job of this.jobs) job.msg.state('interrupted');
  }

  // The other side is gone for good: offer a manual retry instead of promising an automatic one.
  park() {
    for (const job of this.jobs) {
      job.msg.state('failed', t('msg.sendFailed', { reason: reasonText('closed') }));
      job.msg.action(t('chat.retry'), () => this.requeue(job));
    }
  }

  resume() { this.drain(); }
}

// ---------------- incoming ----------------
// opts: makeSink(meta) → sink (default: memory), doneLabel(result, meta), onDone(meta, result, msg)
export class Inbox {
  constructor(opts) {
    this.opts = opts;
    this.stream = opts.stream;
    this.msgs = new Map();
  }

  onStart(meta) {
    const msg = this.stream.file('them', { name: meta.name, size: meta.size, mime: meta.mime, image: lib.isImage(meta.mime, meta.name) });
    msg.state('sending');
    msg._start = performance.now();
    this.msgs.set(meta.id, msg);
    return this.opts.makeSink ? this.opts.makeSink(meta) : lib.memorySink(meta.mime);
  }

  onProgress(meta, received) {
    const msg = this.msgs.get(meta.id);
    if (msg) msg.progress(received, meta.size, lib.fmtRate(received, performance.now() - msg._start));
  }

  onDone(meta, ok, result) {
    const msg = this.msgs.get(meta.id);
    this.msgs.delete(meta.id);
    if (!msg) return;
    if (!ok) { msg.state('failed', t('msg.receiveFailed', { reason: reasonText(result.reason) })); return; }

    msg.state('done', this.opts.doneLabel ? this.opts.doneLabel(result, meta) : '');
    const save = result.blob ? () => lib.downloadBlob(result.blob, lib.sanitizeName(meta.name)) : null;
    const saveLabel = typeof this.opts.saveLabel === 'function' ? this.opts.saveLabel() : (this.opts.saveLabel || t('msg.save'));
    if (result.blob && lib.isImage(meta.mime, meta.name)) {
      const url = URL.createObjectURL(result.blob);
      const hint = /iPhone|iPad|iPod/.test(navigator.userAgent) ? t('msg.longPress') : '';
      msg.setImage(url);
      msg.onOpen = () => openLightbox(url, meta.name, save ? [{ label: saveLabel, fn: save }] : [], hint);
      msg.setSave(save, saveLabel);
    } else if (save) {
      msg.action(saveLabel, save);
    } else if (result.handle && lib.isImage(meta.mime, meta.name)) {
      // already saved into the folder — read it back for the preview
      result.handle.getFile()
        .then((f) => {
          const url = URL.createObjectURL(f);
          msg.setImage(url);
          msg.onOpen = () => openLightbox(url, meta.name, []);
        })
        .catch(() => {});
    }
    if (this.opts.onDone) this.opts.onDone(meta, result, msg);
  }
}
