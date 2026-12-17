// app/receiver.js — computer side: show the QR, run the conversation, and decide where
// incoming files land (the Downloads folder by default, or a folder the user picked).
import * as lib from './lib.js?v=25';
import { t } from './i18n.js?v=25';
import { Stream, Outbox, Inbox, toast } from './chat.js?v=25';

let peer = null;
let link = null;
let currentUrl = '';
let connState = 'preparing';
let brokerRetries = 0;
let retryTimer = 0;
let joinTimer = 0;

let saveMode = 'download';    // 'download' | 'folder'
let dirHandle = null;         // a folder chosen earlier (permission may still be pending)
let folderReady = false;      // we can write to dirHandle right now
let fallbackNoted = false;

let stream;
let outbox;
let inbox;
let ui = {};

const BROKER_MAX = 8;
const JOIN_TIMEOUT = 12000;

export async function initReceiver() {
  ui = {
    qr: lib.$('#qr-canvas'),
    status: lib.$('#pc-status'),
    regenerate: lib.$('#regenerate-btn'),
    copyLink: lib.$('#copy-link-btn'),
    chatSub: lib.$('#chat-sub'),
    radios: lib.$$('input[name="save-mode"]'),
    folderOption: lib.$('#save-folder-option'),
    folderPicker: lib.$('#folder-picker'),
    folderLine: lib.$('#folder-line'),
    folderName: lib.$('#folder-name'),
    pickBtn: lib.$('#pick-btn'),
    changeBtn: lib.$('#change-btn'),
    unsupported: lib.$('#save-unsupported'),
    permBanner: lib.$('#perm-banner'),
    permText: lib.$('#perm-text'),
    permBtn: lib.$('#perm-btn'),
    form: lib.$('#pc-form'),
    fileBtn: lib.$('#pc-file-btn'),
    fileInput: lib.$('#pc-file-input'),
    textInput: lib.$('#pc-text-input'),
    sendBtn: lib.$('#pc-send-btn'),
    dropOverlay: lib.$('#drop-overlay'),
  };

  stream = new Stream(lib.$('#pc-stream'));
  outbox = new Outbox({ stream, getLink: () => link });
  inbox = new Inbox({ stream, makeSink, doneLabel, onDone, saveLabel: () => t('msg.downloadAgain') });

  bindSaveSettings();
  bindComposer();
  bindDragAndPaste();

  ui.copyLink.addEventListener('click', async () => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      toast(t('pc.copied'));
    } catch { /* clipboard blocked */ }
  });
  ui.regenerate.addEventListener('click', () => { brokerRetries = 0; startListening(); });
  document.addEventListener('langchange', refreshTexts);

  startListening();
  await restoreFolder();
  refreshTexts();
}

const connected = () => !!(link && link.open);

function setState(state) {
  connState = state;
  refreshTexts();
}

function refreshTexts() {
  const state = connState;
  ui.status.dataset.state = state;
  ui.status.textContent = t('pc.status.' + state);
  ui.regenerate.hidden = state !== 'error';
  const sub = state === 'connected' ? 'connected' : state === 'disconnected' ? 'disconnected' : 'waiting';
  ui.chatSub.dataset.state = state === 'connected' ? 'on' : 'off';
  ui.chatSub.textContent = t('chat.sub.' + sub);
  if (state === 'connected') {
    stream.setEmpty(t('chat.empty.connected.title'), t('chat.empty.connected.body'));
  } else {
    stream.setEmpty(t('chat.empty.waiting.title'), t('chat.empty.waiting.body'),
      [t('chat.hint.drop'), t('chat.hint.paste'), t('chat.hint.text')]);
  }
  ui.textInput.placeholder = t('chat.placeholder');
  renderSaveUI();
}

// ---------------- listening for the phone ----------------
function startListening() {
  clearTimeout(retryTimer);
  clearTimeout(joinTimer);
  if (link) link.close();
  if (peer) { try { peer.destroy(); } catch {} }
  const roomId = lib.genRoomId();
  currentUrl = lib.roomUrl(roomId);
  lib.renderQr(ui.qr, currentUrl);
  setState(brokerRetries ? 'retrying' : 'preparing');

  try {
    peer = lib.newPeer(roomId);
  } catch {
    setState('error');
    return;
  }
  const me = peer;

  me.on('open', () => {
    if (peer !== me) return;
    brokerRetries = 0;
    if (!(link && link.open)) setState('waiting');
  });
  me.on('connection', (conn) => { if (peer === me) attach(conn); });
  // The broker link can blip. Say so instead of showing "waiting" over a code nobody can reach.
  me.on('disconnected', () => {
    if (peer !== me || me.destroyed) return;
    if (!(link && link.open)) setState('retrying');
    try { me.reconnect(); } catch {}
    const back = setInterval(() => {
      if (peer !== me || me.destroyed) return clearInterval(back);
      if (me.open) {
        clearInterval(back);
        if (!(link && link.open)) setState('waiting');
      }
    }, 1000);
  });
  me.on('error', (err) => {
    if (peer !== me) return;
    const type = err && err.type;
    console.warn('[AirPic peer error]', type, err && err.message);
    if (type === 'peer-unavailable') return;      // a phone dialled a code that no longer exists
    if (type === 'unavailable-id' || type === 'network' || type === 'server-error'
      || type === 'socket-error' || type === 'socket-closed') {
      if (link && link.open) return;              // an open transfer no longer depends on the broker
      try { me.destroy(); } catch {}
      brokerRetries += 1;
      if (brokerRetries > BROKER_MAX) { setState('error'); return; }
      setState('retrying');
      retryTimer = setTimeout(startListening, Math.min(6000, 700 * brokerRetries));
    }
  });
}

function attach(conn) {
  // One conversation at a time: the newest phone takes over. Its predecessor's close is not announced —
  // from the user's point of view the conversation simply continues.
  if (link) {
    const old = link;
    link = null;
    old.close();
  }
  clearTimeout(joinTimer);
  const l = new lib.Link(conn, {
    onStart: (meta) => inbox.onStart(meta),
    onProgress: (meta, got) => inbox.onProgress(meta, got),
    onDone: (meta, ok, result) => inbox.onDone(meta, ok, result),
    onText: (text) => stream.text('them', text),
    onClose: () => {
      if (link !== l) return;
      link = null;
      outbox.interrupt();
      if (!l.quiet) stream.sys(`${t('chat.sys.disconnected')} ${lib.clock()}`);
      setState('disconnected');
    },
  });
  link = l;
  setState('joining');
  joinTimer = setTimeout(() => {
    if (conn.open) return;
    l.quiet = true;                               // it never opened — "disconnected" would be misleading
    l.close();
    setState('network');                          // scanned, but the data channel never opened
    setTimeout(() => { if (connState === 'network') setState('waiting'); }, 8000);
  }, JOIN_TIMEOUT);
  conn.on('open', () => {
    clearTimeout(joinTimer);
    setState('connected');
    stream.sys(`${t('chat.sys.connected')} ${lib.clock()}`);
    outbox.resume();
  });
}

// ---------------- where incoming files land ----------------
async function makeSink(meta) {
  if (saveMode === 'folder' && dirHandle && folderReady) {
    try {
      return await fileSink(meta);
    } catch { /* permission lost mid-session — fall through to a download */ }
  } else if (saveMode === 'folder' && !fallbackNoted) {
    fallbackNoted = true;
    stream.sys(t('chat.sys.fallback'));
  }
  return lib.memorySink(meta.mime);
}

// Streams the transfer straight into a new file inside the chosen folder.
async function fileSink(meta) {
  const handle = await lib.uniqueFileHandle(dirHandle, lib.sanitizeName(meta.name));
  const writable = await handle.createWritable();
  return {
    write: (buf) => writable.write(buf),
    commit: async () => { await writable.close(); return { where: 'folder', name: handle.name, handle }; },
    abort: async () => {
      try {
        await writable.abort();
        await dirHandle.removeEntry(handle.name);
      } catch { /* best effort */ }
    },
  };
}

function doneLabel(result) {
  return result.where === 'folder' ? t('msg.savedTo', { name: dirHandle.name }) : t('msg.downloaded');
}

function onDone(meta, result) {
  if (result.where !== 'folder') lib.downloadBlob(result.blob, lib.sanitizeName(meta.name));
}

function bindSaveSettings() {
  for (const r of ui.radios) {
    r.addEventListener('change', () => { if (r.checked) { saveMode = r.value; renderSaveUI(); } });
  }
  ui.pickBtn.addEventListener('click', chooseFolder);
  ui.changeBtn.addEventListener('click', chooseFolder);
  ui.permBtn.addEventListener('click', async () => {
    if (await lib.requestWrite(dirHandle)) {
      folderReady = true;
      fallbackNoted = false;
      renderSaveUI();
    } else {
      toast(t('pc.perm.denied'));
    }
  });
}

async function chooseFolder() {
  try {
    dirHandle = await lib.pickDirectory();
    folderReady = await lib.canWrite(dirHandle);
    fallbackNoted = false;
    saveMode = 'folder';
    renderSaveUI();
  } catch { /* cancelled, or the browser refused */ }
}

// A folder picked on an earlier visit is remembered, but its write permission is not.
async function restoreFolder() {
  if (!lib.fsSupported) return;
  const stored = await lib.getStoredDir();
  if (!stored) return;
  dirHandle = stored;
  saveMode = 'folder';
  folderReady = await lib.canWrite(stored);
  renderSaveUI();
}

function renderSaveUI() {
  for (const r of ui.radios) r.checked = r.value === saveMode;
  const folderMode = saveMode === 'folder';
  ui.folderOption.hidden = !lib.fsSupported;
  ui.unsupported.hidden = lib.fsSupported;
  ui.folderPicker.hidden = !folderMode;
  ui.pickBtn.hidden = !folderMode || !!dirHandle;
  ui.folderLine.hidden = !folderMode || !dirHandle;
  if (dirHandle) ui.folderName.textContent = dirHandle.name;
  const needPerm = folderMode && !!dirHandle && !folderReady;
  ui.permBanner.hidden = !needPerm;
  if (needPerm) ui.permText.textContent = t('pc.perm.banner', { name: dirHandle.name });
}

// ---------------- composer, drag & drop, paste ----------------
function bindComposer() {
  ui.fileBtn.addEventListener('click', () => ui.fileInput.click());
  ui.fileInput.addEventListener('change', () => {
    sendFiles([...(ui.fileInput.files || [])]);
    ui.fileInput.value = '';
  });
  ui.textInput.addEventListener('input', () => { ui.sendBtn.disabled = !ui.textInput.value.trim(); });
  ui.form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = ui.textInput.value.trim();
    if (!text) return;
    if (!connected()) { toast(t('chat.notConnected')); return; }
    if (link.sendText(text)) {
      stream.text('me', text);
      ui.textInput.value = '';
      ui.sendBtn.disabled = true;
    }
  });
}

function bindDragAndPaste() {
  let depth = 0;
  const carriesFiles = (e) => !!(e.dataTransfer && [...e.dataTransfer.types].includes('Files'));
  window.addEventListener('dragenter', (e) => {
    if (!carriesFiles(e)) return;
    e.preventDefault();
    depth += 1;
    ui.dropOverlay.hidden = false;
  });
  window.addEventListener('dragover', (e) => { if (carriesFiles(e)) e.preventDefault(); });
  window.addEventListener('dragleave', () => {
    depth -= 1;
    if (depth <= 0) { depth = 0; ui.dropOverlay.hidden = true; }
  });
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    depth = 0;
    ui.dropOverlay.hidden = true;
    sendFiles([...((e.dataTransfer && e.dataTransfer.files) || [])]);
  });
  // Pasting a file or screenshot anywhere on the page sends it — that is what this page is for.
  document.addEventListener('paste', (e) => {
    const list = [...((e.clipboardData && e.clipboardData.files) || [])];
    if (list.length) { e.preventDefault(); sendFiles(list); }
  });
}

function sendFiles(list) {
  if (!list.length) return;
  if (!connected()) { toast(t('chat.notConnected')); return; }
  for (let f of list) {
    if (/^image\.(png|jpe?g)$/i.test(f.name)) {
      // a pasted screenshot arrives as "image.png" — give it a name that sorts by time
      f = new File([f], `${t('msg.screenshot')} ${lib.stamp()}.${f.name.split('.').pop()}`, { type: f.type });
    }
    outbox.add(f);
  }
}
