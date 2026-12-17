// app/sender.js — phone side: connect to the computer's room, send photos/files/text,
// receive files from the computer, and find its way back after a dropped link.
import * as lib from './lib.js?v=25';
import { t } from './i18n.js?v=25';
import { Stream, Outbox, Inbox, toast } from './chat.js?v=25';

let peer = null;
let conn = null;
let link = null;
let roomId = '';
let state = 'connecting';    // connecting | connected | reconnecting | gone | network | duplicate
let leader = false;          // this tab won the election and owns the connection
let pcGone = false;          // the computer's page is gone — its code is no longer registered
let everConnected = false;
let announced = false;       // the "connected" notice is written once per page
let attempts = 0;
let unavailable = 0;         // consecutive "no such computer" answers for the current dial series
let pendingDial = null;
let dialTimer = 0;
let retryTimer = 0;

let stream;
let outbox;
let inbox;
let ui = {};

const FIRST_TIMEOUT = 5000;      // a live computer on the same network answers within a second or two
const DIAL_TIMEOUT = 8000;       // re-dials get more patience (the network may be settling)
const FIRST_ATTEMPTS = 4;
const MAX_ATTEMPTS = 6;

export function initSender(id) {
  roomId = id;
  ui = {
    status: lib.$('#phone-status'),
    banner: lib.$('#conn-banner'),
    bannerText: lib.$('#conn-text'),
    retryBtn: lib.$('#retry-btn'),
    inputs: { camera: lib.$('#camera-input'), gallery: lib.$('#gallery-input'), file: lib.$('#file-input') },
    attach: lib.$$('.attach-btn'),
    form: lib.$('#phone-form'),
    textInput: lib.$('#phone-text-input'),
    sendBtn: lib.$('#phone-send-btn'),
  };

  stream = new Stream(lib.$('#phone-stream'), 'window');
  outbox = new Outbox({
    stream,
    getLink: () => link,
    onActive: lib.keepAwake,                       // keep the screen on while there is something to send
    thumbFor: (file) => lib.makeThumb(file, 420),
  });
  inbox = new Inbox({ stream, doneLabel: (result, meta) => lib.fmtBytes(meta.size) });

  for (const btn of ui.attach) {
    btn.addEventListener('click', () => ui.inputs[btn.dataset.pick].click());
  }
  for (const input of Object.values(ui.inputs)) input.addEventListener('change', onPick);

  ui.textInput.addEventListener('input', syncSend);
  ui.form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = ui.textInput.value.trim();
    if (!text) return;
    if (!link || !link.open) { toast(t('phone.notConnected')); return; }
    if (link.sendText(text)) {
      stream.text('me', text);
      ui.textInput.value = '';
      syncSend();
    }
  });
  ui.retryBtn.addEventListener('click', () => {
    pcGone = false;
    attempts = 0;
    unavailable = 0;
    setState('connecting');
    dial();
  });

  document.addEventListener('langchange', refreshTexts);
  // A phone that was locked or in the background freezes its timers — pick up where we left off on return.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && leader && !pendingDial && (state === 'reconnecting' || state === 'connecting')) dial();
  });

  setState('connecting');
  refreshTexts();
  electLeader(roomId, () => { leader = true; connect(roomId); });
}

function onPick(e) {
  const input = e.target;
  const files = [...(input.files || [])];
  input.value = '';                                 // allow picking the same file again later
  for (const f of files) outbox.add(f);
}

const trouble = () => state === 'gone' || state === 'network';

function setState(next) {
  state = next;
  refreshTexts();
}

function syncSend() {
  ui.sendBtn.disabled = trouble() || !ui.textInput.value.trim();
}

function refreshTexts() {
  ui.status.dataset.state = state;
  ui.status.textContent = t('phone.status.' + state);
  // While still trying, a second failed attempt is already worth a hint — don't make people wait it out.
  const hint = !trouble() && state === 'connecting' && attempts >= 2;
  ui.banner.hidden = !trouble() && !hint;
  if (trouble()) ui.bannerText.textContent = t('phone.banner.' + state);
  else if (hint) ui.bannerText.textContent = t('phone.banner.slow');
  ui.retryBtn.hidden = !trouble();
  for (const b of ui.attach) b.disabled = trouble();
  ui.textInput.placeholder = t('chat.placeholder.phone');
  syncSend();
  if (state === 'connected') stream.setEmpty(t('chat.empty.phone.title'), t('chat.empty.phone.body'));
}

// ---------------- connecting ----------------
function connect(id) {
  if (peer && !peer.destroyed) { dial(); return; }  // already have a broker connection — reuse it
  try {
    peer = lib.newPeer();                           // random id; the computer's code is the room
  } catch {
    setState('network');
    return;
  }
  const me = peer;
  me.on('open', () => { if (peer === me) dial(); });
  me.on('disconnected', () => {
    if (peer === me && !me.destroyed) { try { me.reconnect(); } catch {} }
  });
  me.on('error', (err) => {
    if (peer !== me) return;
    const type = err && err.type;
    console.warn('[AirPic peer error]', type, err && err.message);
    if (type === 'peer-unavailable') {
      // "No such computer": the public broker occasionally misses a registration for a moment,
      // so on a first contact give it three tries before telling the user the code is stale.
      unavailable += 1;
      pcGone = everConnected || unavailable >= 3;
      settleDial();
      return;
    }
    if (type === 'network' || type === 'server-error' || type === 'socket-error' || type === 'socket-closed') {
      if (state === 'connected') return;            // an open transfer no longer depends on the broker
      if (pendingDial) { try { conn.close(); } catch {} pendingDial = null; }
      setState('network');
      clearTimeout(retryTimer);
      retryTimer = setTimeout(() => { try { me.destroy(); } catch {} connect(id); }, 2000);
    }
  });
}

function dial() {
  clearTimeout(retryTimer);
  if (!leader || pendingDial) return;               // not our turn, or already ringing
  if (pcGone) { setState('gone'); outbox.park(); return; }
  if (link && link.open) return;                    // already connected — never ring twice
  if (!peer || peer.destroyed) { connect(roomId); return; }
  if (!peer.open) return;                           // the 'open' event calls dial() again
  attempts += 1;
  setState(everConnected ? 'reconnecting' : 'connecting');

  const c = peer.connect(roomId, { reliable: true });
  conn = c;
  pendingDial = c;
  dialTimer = setTimeout(() => settleDial(), everConnected ? DIAL_TIMEOUT : FIRST_TIMEOUT);
  c.on('open', () => {
    if (pendingDial !== c) return;                  // a newer dial superseded this one
    clearTimeout(dialTimer);
    pendingDial = null;
    attempts = 0;
    unavailable = 0;
    attach(c);
  });
  c.on('error', () => {});
}

// This dial did not open. Decide between "the computer is gone" and "the network is in the way".
function settleDial() {
  if (!pendingDial) return;
  const c = pendingDial;
  pendingDial = null;
  clearTimeout(dialTimer);
  try { c.close(); } catch {}
  if (pcGone) { setState('gone'); outbox.park(); return; }
  if (attempts >= (everConnected ? MAX_ATTEMPTS : FIRST_ATTEMPTS)) { setState('network'); return; }
  setState(everConnected ? 'reconnecting' : 'connecting');
  retryTimer = setTimeout(dial, unavailable ? 800 : 1500);
}

function attach(c) {
  const reconnected = link === null && everConnected;   // we have been here before in this page
  const l = new lib.Link(c, {
    onStart: (meta) => inbox.onStart(meta),
    onProgress: (meta, got) => inbox.onProgress(meta, got),
    onDone: (meta, ok, result) => inbox.onDone(meta, ok, result),
    onText: (text) => stream.text('them', text),
    onClose: () => {
      if (link !== l) return;
      link = null;
      conn = null;
      outbox.interrupt();
      stream.sys(`${t('chat.sys.pcDisconnected')} ${lib.clock()}`);
      if (pcGone) { setState('gone'); outbox.park(); return; }
      setState('reconnecting');                     // anything unsent resumes by itself once we are back
      retryTimer = setTimeout(dial, 1500);
    },
  });
  link = l;
  clearTimeout(retryTimer);
  everConnected = true;
  setState('connected');
  if (!announced) {
    announced = true;
    stream.sys(`${t('chat.sys.pcConnected')} ${lib.clock()}`);
  } else if (reconnected) {
    stream.sys(`${t('chat.sys.pcReconnected')} ${lib.clock()}`);
  }
  outbox.resume();
}

// --- duplicate-tab leader election (BroadcastChannel, same origin) ---
// QR scanners often open the same link in several tabs — one of them runs the connection.
function electLeader(id, onLeader) {
  let bc;
  try { bc = new BroadcastChannel('airpic-room-' + id); } catch { onLeader(); return; }

  const myId = Math.random().toString(36).slice(2, 8);
  const claims = new Map([[myId, Date.now()]]);
  let sawBeat = false;
  let settled = false;
  let lastBeat = Date.now();

  bc.onmessage = (e) => {
    const d = e.data;
    if (!d) return;
    if (d.t === 'claim') {
      claims.set(d.id, Date.now());
      if (settled) { try { bc.postMessage({ t: 'beat' }); } catch {} }   // leader asserts itself
    } else if (d.t === 'beat') {
      sawBeat = true;
      lastBeat = Date.now();
    }
  };

  const becomeLeader = () => {
    if (settled) return;
    settled = true;
    setInterval(() => { try { bc.postMessage({ t: 'beat' }); } catch {} }, 1000);
    onLeader();
  };
  const becomeDuplicate = () => {
    if (settled) return;
    settled = true;
    setState('duplicate');
    const timer = setInterval(() => {
      if (Date.now() - lastBeat > 3000) {           // leader tab closed — take over
        clearInterval(timer);
        try { bc.close(); } catch {}
        setState('connecting');
        electLeader(id, onLeader);
      }
    }, 800);
  };

  try { bc.postMessage({ t: 'claim', id: myId }); } catch {}

  setTimeout(() => {
    if (settled) return;
    const ids = [...claims.keys()].sort();
    if (sawBeat || ids[0] !== myId) becomeDuplicate();
    else becomeLeader();
  }, 350);
}
