// app/i18n.js — bilingual strings + apply/switch
// Voice: plain and direct, like a chat app. Say what happens, not how it feels.

export const dict = {
  zh: {
    'title': 'AirPic · 手机 ⇄ 电脑 文件传输',
    'lang.toggle': 'EN',

    // ---- computer · side panel ----
    'pc.tagline': '手机 ⇄ 电脑，局域网直传',
    'pc.qr.title': '用手机扫码连接',
    'pc.status.preparing': '正在准备二维码…',
    'pc.status.waiting': '等待手机扫码',
    'pc.status.joining': '手机已扫码，正在连接…',
    'pc.status.connected': '已连接，可以开始传输',
    'pc.status.disconnected': '手机已断开，可重新扫码',
    'pc.status.network': '手机扫了码但没连上，请确认两台设备在同一个 Wi-Fi',
    'pc.status.retrying': '连接服务器失败，正在重试…',
    'pc.status.error': '无法连接到服务器，请检查网络',
    'pc.regenerate': '重新生成二维码',
    'pc.copyLink': '复制连接链接',
    'pc.copied': '已复制',
    'pc.save.title': '收到的文件保存到',
    'pc.save.download': '电脑的「下载」文件夹',
    'pc.save.download.desc': '所有浏览器都支持',
    'pc.save.folder': '指定文件夹',
    'pc.save.folder.desc': '自动保存 · 需要 Chrome 或 Edge',
    'pc.save.pick': '选择文件夹…',
    'pc.save.change': '更换',
    'pc.save.unsupported': '当前浏览器不支持写入指定文件夹，收到的文件会直接下载。',
    'pc.perm.banner': '继续自动保存到「{name}」？',
    'pc.perm.grant': '授权',
    'pc.perm.denied': '没有获得文件夹权限，收到的文件会直接下载。',

    // ---- computer · opened on a phone by mistake ----
    'needpc.title': '请在电脑上打开',
    'needpc.body': '电脑端页面需要在电脑浏览器中打开。请在电脑上访问 {url}，然后用手机扫屏幕上的二维码。',
    'needpc.copy': '复制网址',

    // ---- conversation ----
    'chat.title.pc': '文件传输助手',
    'chat.title.phone': '发到电脑',
    'chat.sub.waiting': '等待手机连接',
    'chat.sub.connected': '手机已连接',
    'chat.sub.disconnected': '手机已断开',
    'chat.file': '文件',
    'chat.placeholder': '输入文字，回车发送…',
    'chat.placeholder.phone': '输入文字…',
    'chat.send': '发送',
    'chat.drop': '松手，发送到手机',
    'chat.notConnected': '手机还没连接，请先扫码',
    'chat.copied': '已复制',
    'chat.clickToCopy': '点击复制',
    'chat.queued': '等待发送',
    'chat.sending': '发送中',
    'chat.sent': '已送达',
    'chat.interrupted': '已中断，重连后自动继续',
    'chat.retry': '重试',
    'chat.empty.waiting.title': '用手机扫码连接',
    'chat.empty.waiting.body': '连接后，手机拍的照片、选的文件会直接出现在这里。',
    'chat.empty.connected.title': '已连接手机',
    'chat.empty.connected.body': '把文件拖到这里或按 Ctrl+V 粘贴，就能发到手机；手机发来的内容也会显示在这里。',
    'chat.empty.phone.title': '拍张照片试试',
    'chat.empty.phone.body': '拍摄或选择的照片、文件，会直接出现在电脑上。',
    'chat.sys.connected': '手机已连接',
    'chat.sys.disconnected': '手机已断开',
    'chat.sys.pcConnected': '已连接电脑',
    'chat.sys.pcReconnected': '已重新连接电脑',
    'chat.sys.pcDisconnected': '与电脑的连接已断开',
    'chat.sys.fallback': '指定文件夹未授权，这个文件改为直接下载',
    'chat.hint.drop': '拖入文件',
    'chat.hint.paste': 'Ctrl+V 粘贴',
    'chat.hint.text': '发送文字',

    // ---- bubbles ----
    'msg.save': '保存',
    'msg.downloadAgain': '再次下载',
    'msg.downloaded': '已下载到「下载」文件夹',
    'msg.savedTo': '已保存到「{name}」',
    'msg.screenshot': '截图',
    'msg.receiveFailed': '接收失败：{reason}',
    'msg.sendFailed': '发送失败：{reason}',
    'msg.longPress': '长按图片可保存到相册',

    // ---- why a transfer failed ----
    'reason.closed': '连接已断开',
    'reason.timeout': '对方没有确认收到',
    'reason.sink': '对方无法保存这个文件',
    'reason.write': '对方写入文件失败',
    'reason.incomplete': '数据不完整',
    'reason.refused': '对方拒绝了文件',

    // ---- phone ----
    'phone.status.connecting': '正在连接电脑…',
    'phone.status.connected': '已连接',
    'phone.status.reconnecting': '正在重新连接…',
    'phone.status.gone': '二维码已失效',
    'phone.status.network': '连不上电脑',
    'phone.status.duplicate': '已在另一个标签页打开',
    'phone.banner.gone': '电脑页面已经刷新或关闭。请回到电脑刷新页面，再重新扫码。',
    'phone.banner.slow': '还没连上，仍在尝试。请确认手机和电脑连的是同一个 Wi-Fi 并关闭 VPN；如果电脑页面刷新或关闭过，请重新扫码。',
    'phone.banner.network': '请确认手机和电脑连的是同一个 Wi-Fi 并关闭 VPN，然后重试；如果电脑页面刷新或关闭过，请重新扫码。',
    'phone.retry': '重试',
    'phone.notConnected': '还没连上电脑，连上后再发',
    'phone.camera': '拍摄',
    'phone.gallery': '相册',
    'phone.file': '文件',

    // ---- footer / boot ----
    'privacy': '点对点直连 · 文件不经过服务器 · 端到端加密',
  },
  en: {
    'title': 'AirPic · Phone ⇄ Computer file transfer',
    'lang.toggle': '中文',

    // ---- computer · side panel ----
    'pc.tagline': 'Phone ⇄ computer, over your local network',
    'pc.qr.title': 'Scan with your phone',
    'pc.status.preparing': 'Preparing the QR code…',
    'pc.status.waiting': 'Waiting for your phone',
    'pc.status.joining': 'Phone scanned, connecting…',
    'pc.status.connected': 'Connected — ready to transfer',
    'pc.status.disconnected': 'Phone disconnected — scan again to reconnect',
    'pc.status.network': 'Scanned, but could not connect — check both devices share the same Wi-Fi',
    'pc.status.retrying': 'Can’t reach the server — retrying…',
    'pc.status.error': 'Can’t reach the server — check your network',
    'pc.regenerate': 'New QR code',
    'pc.copyLink': 'Copy pairing link',
    'pc.copied': 'Copied',
    'pc.save.title': 'Save incoming files to',
    'pc.save.download': 'Your Downloads folder',
    'pc.save.download.desc': 'Works in every browser',
    'pc.save.folder': 'A folder you choose',
    'pc.save.folder.desc': 'Saved automatically · Chrome or Edge',
    'pc.save.pick': 'Choose folder…',
    'pc.save.change': 'Change',
    'pc.save.unsupported': 'This browser can’t write to a folder, so incoming files are downloaded instead.',
    'pc.perm.banner': 'Keep saving automatically to “{name}”?',
    'pc.perm.grant': 'Allow',
    'pc.perm.denied': 'Folder access was not granted — incoming files will be downloaded instead.',

    // ---- computer · opened on a phone by mistake ----
    'needpc.title': 'Please open this on your computer',
    'needpc.body': 'This page is the computer side. On your computer, open {url}, then scan the QR code with your phone.',
    'needpc.copy': 'Copy address',

    // ---- conversation ----
    'chat.title.pc': 'File Transfer',
    'chat.title.phone': 'To this computer',
    'chat.sub.waiting': 'Waiting for your phone',
    'chat.sub.connected': 'Phone connected',
    'chat.sub.disconnected': 'Phone disconnected',
    'chat.file': 'File',
    'chat.placeholder': 'Type a message — Enter to send…',
    'chat.placeholder.phone': 'Type a message…',
    'chat.send': 'Send',
    'chat.drop': 'Drop to send to your phone',
    'chat.notConnected': 'No phone connected yet — scan the QR code first',
    'chat.copied': 'Copied',
    'chat.clickToCopy': 'Click to copy',
    'chat.queued': 'Queued',
    'chat.sending': 'Sending',
    'chat.sent': 'Delivered',
    'chat.interrupted': 'Interrupted — resumes after reconnecting',
    'chat.retry': 'Retry',
    'chat.empty.waiting.title': 'Scan with your phone to connect',
    'chat.empty.waiting.body': 'Photos and files from your phone will appear here once it connects.',
    'chat.empty.connected.title': 'Phone connected',
    'chat.empty.connected.body': 'Drop files here or press Ctrl+V to send them to your phone. Anything the phone sends shows up here too.',
    'chat.empty.phone.title': 'Take a photo to try it',
    'chat.empty.phone.body': 'Photos and files you take or pick land on the computer right away.',
    'chat.sys.connected': 'Phone connected',
    'chat.sys.disconnected': 'Phone disconnected',
    'chat.sys.pcConnected': 'Connected to the computer',
    'chat.sys.pcReconnected': 'Reconnected to the computer',
    'chat.sys.pcDisconnected': 'Connection to the computer lost',
    'chat.sys.fallback': 'Folder access missing — this file was downloaded instead',
    'chat.hint.drop': 'Drop files',
    'chat.hint.paste': 'Ctrl+V to paste',
    'chat.hint.text': 'Send text',

    // ---- bubbles ----
    'msg.save': 'Save',
    'msg.downloadAgain': 'Download again',
    'msg.downloaded': 'Downloaded to your Downloads folder',
    'msg.savedTo': 'Saved to “{name}”',
    'msg.screenshot': 'Screenshot',
    'msg.receiveFailed': 'Receive failed: {reason}',
    'msg.sendFailed': 'Send failed: {reason}',
    'msg.longPress': 'Touch and hold the image to save it',

    // ---- why a transfer failed ----
    'reason.closed': 'connection lost',
    'reason.timeout': 'the other side never confirmed',
    'reason.sink': 'the other side could not save this file',
    'reason.write': 'the other side could not write the file',
    'reason.incomplete': 'the data arrived incomplete',
    'reason.refused': 'the file was declined',

    // ---- phone ----
    'phone.status.connecting': 'Connecting to the computer…',
    'phone.status.connected': 'Connected',
    'phone.status.reconnecting': 'Reconnecting…',
    'phone.status.gone': 'QR code expired',
    'phone.status.network': 'Can’t reach the computer',
    'phone.status.duplicate': 'Already open in another tab',
    'phone.banner.gone': 'The computer’s page was refreshed or closed. Refresh it and scan again.',
    'phone.banner.slow': 'Still trying. Check that both devices share the same Wi-Fi and any VPN is off; if the computer’s page was refreshed or closed, scan again.',
    'phone.banner.network': 'Check that both devices share the same Wi-Fi and any VPN is off, then retry; if the computer’s page was refreshed or closed, scan again.',
    'phone.retry': 'Retry',
    'phone.notConnected': 'Not connected to the computer yet — try again once it is',
    'phone.camera': 'Camera',
    'phone.gallery': 'Photos',
    'phone.file': 'Files',

    // ---- footer ----
    'privacy': 'Peer-to-peer · Files never touch a server · End-to-end encrypted'
  }
};

const STORE_KEY = 'airpic.lang';

export function getLang() {
  const saved = localStorage.getItem(STORE_KEY);
  if (saved === 'zh' || saved === 'en') return saved;
  return String(navigator.language || 'en').toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

export function setLang(lang) {
  localStorage.setItem(STORE_KEY, lang);
  apply(lang);
}

export const has = (key) => key in dict[getLang()] || key in dict.en;

export function t(key, params) {
  const table = dict[getLang()] || dict.en;
  let s = table[key] != null ? table[key] : dict.en[key];
  if (s == null) return key;
  if (params) for (const k in params) s = s.split('{' + k + '}').join(params[k]);
  return s;
}

export function apply(lang = getLang()) {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.title = t('title');
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-aria]').forEach((node) => {
    node.setAttribute('aria-label', t(node.dataset.i18nAria));
  });
  document.dispatchEvent(new CustomEvent('langchange', { detail: { lang } }));
}
