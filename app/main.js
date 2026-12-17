// app/main.js — bootstrap: language, then route to the right view.
import { apply, getLang, setLang, t } from './i18n.js?v=25';
import * as lib from './lib.js?v=25';
import { initReceiver } from './receiver.js?v=25';
import { initSender } from './sender.js?v=25';

const VIEWS = ['view-pc', 'view-phone', 'view-needpc'];

function show(id) {
  for (const v of VIEWS) lib.$('#' + v).hidden = v !== id;
  document.body.className = 'role-' + id.slice(5);
}

function init() {
  apply();                                        // paint all static [data-i18n] strings in the detected language

  const toggle = lib.$('#lang-toggle');
  toggle.addEventListener('click', () => setLang(getLang() === 'zh' ? 'en' : 'zh'));
  document.addEventListener('langchange', () => { toggle.textContent = t('lang.toggle'); });
  toggle.textContent = t('lang.toggle');

  const roomId = lib.roomIdFromHash();
  if (roomId) {
    // ---- phone (sender) ----
    show('view-phone');
    initSender(roomId);
  } else if (matchMedia('(pointer: coarse)').matches) {
    // ---- a phone opened the bare address: point it at the computer instead of showing a desktop workbench ----
    show('view-needpc');
    const paint = () => { lib.$('#needpc-body').textContent = t('needpc.body', { url: location.host }); };
    paint();
    document.addEventListener('langchange', paint);
    lib.$('#needpc-copy').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(location.origin + location.pathname);
        lib.$('#needpc-copy').textContent = t('pc.copied');
      } catch { /* clipboard blocked */ }
    });
  } else {
    // ---- computer (receiver) ----
    show('view-pc');
    initReceiver();
  }

  window.__airpicReady = true;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
