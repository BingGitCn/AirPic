# AirPic

> 手机 ⇄ 电脑，像文件传输助手一样聊着传。
> Phone ⇄ computer, as easy as a chat.

电脑打开网页、手机扫码，两边就进入同一个「对话」：手机拍的照片、选的文件直接出现在电脑上；电脑上的文件拖进来或 `Ctrl+V` 粘贴，就到了手机。还能互发文字。

**不装 App、不装软件、不经过服务器** —— 文件通过 **WebRTC** 在两台设备之间点对点直传。

---

## 怎么用 · How to use

1. **电脑**打开网页。左侧是二维码，右边是一条对话。
2. 用**手机**扫二维码。手机上打开一个聊天式页面，显示「已连接」。
3. 手机点「拍摄 / 相册 / 文件」，选中的内容立刻发到电脑；电脑把文件拖进窗口、粘贴截图，或点「文件」选择，就发到手机。

1. **Computer**: open the page. The QR code is on the left; the conversation is on the right.
2. **Phone**: scan the QR code. A chat-style page opens and says *Connected*.
3. On the phone, tap **Camera / Photos / Files** — whatever you pick lands on the computer. On the computer, drop files anywhere, paste a screenshot, or click **File** to send them to the phone.

### 保存到哪 · Where files land

- 默认直接下载到电脑的「下载」文件夹，所有浏览器都支持。
- 想让照片自动落进指定文件夹？在「② 收到的文件保存到」里选「指定文件夹」并选择一次（需要 Chrome 或 Edge）。下次打开页面时点一下「授权」即可继续。

- By default, files download to the computer's Downloads folder — this works in every browser.
- To save photos straight into a folder you choose, pick **A folder you choose** under *Save incoming files to* (Chrome or Edge). On later visits, click **Allow** once to continue.

手机收到的文件显示在对话里，点「保存」即可下载；图片可点开查看，iPhone 上长按可存入相册。

## 它怎么做到的 · How it really works

```
电脑 (receiver)            PeerJS broker (wss)            手机 (sender)
 生成配对码 + 注册监听 ───▶ 信令中转 ◀─── 扫码后拨号
       ◀──── 信令交换 (SDP / ICE) ────▶
       ◀──── DataChannel 建立 (P2P)，broker 脱钩 ────▶
       ◀──── 文件分块直传 (每块 15 KiB，带编号，不经服务器) ────▶
```

- **信令**：连接建立前，两台设备借助免费的 **PeerJS 公共 broker** 交换握手信息（SDP/ICE）。无需账号、无需 API key。
- **传输**：握手完成后走浏览器间的纯 P2P 数据通道。每个数据块都带着「文件编号 + 序号」接收端按编号归位，收完后校验数量与大小，再回复确认；发送端收到确认才显示「已送达」。同一方向一次只传一个文件，两个方向可以同时进行。
- **断线**：心跳发现连接失效后，手机会自动重连并从头重发未完成的文件；电脑页面刷新后旧二维码会失效，手机端会直接说明原因。

## 要求 · Requirements

| | 需要 |
|---|---|
| **电脑端** | 任意现代桌面浏览器。自动写入指定文件夹仅 Chrome / Edge 支持。 |
| **手机端** | 任意现代移动浏览器（Safari、Chrome 等）。 |
| **网络** | 两台设备需在**同一局域网 / 同一 Wi-Fi** 下。 |

## 部署到 GitHub Pages · Deploy

纯静态，无构建步骤：

1. 把整个目录推到你 GitHub 的仓库（例如 `AirPic`）。
2. 仓库 **Settings → Pages → Source**：选 `main` 分支、`/ (root)` 目录，保存。
3. 等约一分钟，访问 `https://<你的用户名>.github.io/AirPic/`。

本地预览（在项目根目录）：

```bash
python serve.py          # 默认 8080；自定义端口： python serve.py 3000
# 然后浏览器打开 http://localhost:8080/
```

> 为什么不用 `python -m http.server`？在 Windows 上它常把 `.js` 当作 `text/plain` 发送，
> 而浏览器对 `<script type="module">` 强制要求 JavaScript MIME。`serve.py` 强制返回 `text/javascript`。
> 也可用任何自带正确 MIME 的静态服务器（如 `npx serve`）。
> 注意：WebRTC 需要安全上下文（HTTPS），`localhost` 视同安全；用局域网 IP 访问需自行配 HTTPS。

## 隐私 · Privacy

你的文件**不经过任何服务器**。连接是点对点、端到端加密的。唯一的第三方依赖是 PeerJS 的公共信令服务，它只在连接建立前的握手阶段被调用，只转发 SDP/ICE 信令文本，**永远看不到文件内容**，握手完成后即脱钩。页面不加载任何第三方字体、统计或脚本。

Your files never touch a server. The connection is direct and end-to-end encrypted. The only third-party dependency is the free public PeerJS signaling broker, used only for the handshake before the connection opens; it carries SDP/ICE text only and steps aside once the peer-to-peer link is up. The page loads no third-party fonts, analytics or scripts.

## 目录结构 · Structure

```
AirPic/
├── index.html                 # 单入口：电脑端 / 手机端 / 「请在电脑上打开」三个视图
├── styles.css                 # 全部样式（系统字体，无外部字体请求）
├── vendor/
│   ├── peerjs.min.js          # PeerJS (UMD, 暴露 window.Peer)
│   └── qrcode-generator.min.js # 二维码生成 (UMD, 暴露 window.qrcode)
├── app/
│   ├── main.js                # 引导：语言 + 视图路由
│   ├── i18n.js                # 中英字典 + 切换
│   ├── lib.js                 # 工具库 + 传输引擎 Link（分块、校验、确认、心跳）
│   ├── chat.js                # 对话界面：气泡、发送队列、接收进度、大图预览
│   ├── receiver.js            # 电脑端：二维码、保存位置（下载 / 指定文件夹）
│   └── sender.js              # 手机端：拨号、重连、相册 / 拍摄 / 文件
├── README.md
└── .nojekyll
```

## 已知限制 · Known limits

- **同一 Wi-Fi**：WebRTC 在局域网靠 host 候选直连。访客 Wi-Fi、AP 隔离、VPN 或防火墙都可能导致连不上，手机端和电脑端都会提示检查网络。
- **公共信令偶发不稳**：PeerJS 公共 broker 是免费、尽力而为的服务。代码会在失败时自动重试；如需更高稳定性，可自建 PeerJS broker 并修改 `app/lib.js` 里的 `newPeer`。
- **大文件占用内存**：发送端按 1 MiB 分块读取，但接收端在「下载」模式 / 手机端会把整个文件暂存在内存里再保存；几个 GB 的文件在手机上可能失败。「指定文件夹」模式则是边收边写入磁盘。
- **浏览器下载权限**：一次收到多个文件时，浏览器可能会询问是否「允许下载多个文件」，只需允许一次。
- **文件名**：接收端会清理非法字符；同名文件在指定文件夹中自动加 `(1)`，在「下载」文件夹中由浏览器处理。

## 许可 · License

MIT.
