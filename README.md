# Fairy III · H.D.D cho Google Antigravity

**Tiếng Việt** · [English](#english)

**Fairy III · H.D.D** là Overlay desktop trong suốt kèm plugin cho **Google Antigravity** (Windows & macOS Apple Silicon). Dự án mang hệ thống AI **Fairy** (*Zenless Zone Zero · Hollow Deep Dive System*) và AI thứ hai **YoKai** lên màn hình của bạn. Hai nhân cách có đôi mắt, giọng nói tiếng Việt cục bộ và phản ứng theo trạng thái Antigravity theo thời gian thực. Chúng còn có thể **đối đáp** hoặc **tách đôi trên hai máy** qua Tailscale.

> **Nguồn gốc:** Đây là dự án độc lập. Ý tưởng skin Fairy ban đầu tham khảo [`AssassinVIX/fairy-zzz-plugin`](https://github.com/AssassinVIX/fairy-zzz-plugin). Hình dạng mắt tham khảo [`Chengzhibense/Fairy-DSH`](https://github.com/Chengzhibense/Fairy-DSH). Xem mục [Bản quyền](#bản-quyền--ghi-nhận).

## Hình ảnh

### Fairy III · H.D.D

![Fairy - Khởi động](screenshots/fairy-boot.gif)

| Chào đầu phiên | Cài đặt |
| --- | --- |
| ![Fairy - Chào](screenshots/fairy-greet.png) | ![Fairy - Cài đặt](screenshots/fairy-settings.png) |

![Fairy - 8 biểu cảm mắt (GIF lặp)](screenshots/fairy-eye-states.gif)

### YoKai · Youkai Override System

![YoKai - Khởi động](screenshots/youkai-boot.gif)

| Chào đầu phiên | Cài đặt |
| --- | --- |
| ![YoKai - Chào](screenshots/youkai-greet.png) | ![YoKai - Cài đặt](screenshots/youkai-settings.png) |

![YoKai - 8 biểu cảm mắt (GIF lặp)](screenshots/youkai-eye-states.gif)

---
## Kiến trúc

```mermaid
flowchart LR
  AGY["Google Antigravity<br/>hooks.json + fairy-hook.mjs"] -->|"state.json + IPC"| ENG
  subgraph APP["Desktop Overlay"]
    TAURI["Tauri v2 shell<br/>(Rust: cửa sổ, khay, phím tắt)"] <-->|"NDJSON stdin/stdout"| ENG["fairy-engine.cjs<br/>(Node, không Electron)"]
    TAURI --- UI["renderer/<br/>mắt Fairy · YoKai, bong bóng, Vault"]
  end
  ENG --> BUTLER["butler-core.cjs<br/>persona, Duo, lệnh, bộ nhớ"]
  ENG --> TTS["voice-lab<br/>VieNeu-TTS + Seed-VC"]
  ENG --> UIA["antigravity-voice-worker.ps1<br/>(Windows UIA / mute)"]
  ENG <-->|"WebSocket + HTTP, token"| PEER["peer-sync.cjs<br/>PC Hub ↔ MacBook"]
```

> [!NOTE]
> Bản Electron cũ đã bị gỡ khỏi dự án. Desktop app hiện chạy bằng **Tauri v2 (Rust)** làm vỏ cửa sổ. Phần logic chạy trong engine Node `fairy-engine.cjs`, nên khởi động nhanh và nhẹ hơn.

---

## Tính năng

### 1. Overlay Fairy trong suốt
- Boot video + chào theo 5 khung giờ (`greet-morning/noon/afternoon/evening/night.wav`), sau đó thu gọn thành mắt nổi *Always-on-Top*.
- **8 biểu cảm mắt** đồng bộ trạng thái Antigravity qua hook: `idle`, `thinking`, `working`, `comforting`, `smug`, `alert`, `done`, `sleepy`. Mắt chớp ngẫu nhiên, nhìn theo chuột (vật lý saccade lò xo–giảm chấn) và có hiệu ứng glitch H.D.D.
- Xuyên chuột thông minh: chỉ vùng mắt và bong bóng nhận chuột. Có kéo thả tự do, bánh xe radial và bong bóng tối giản.
- Windows dùng cửa sổ *no-activate / topmost*. macOS dùng overlay trong suốt, hồi phục khi hover.

### 2. Song AI: Fairy & **YoKai** (Youkai Override System)
- **Hai nhân cách, hai tính cách:** *Fairy* điềm tĩnh, chuyên nghiệp. *YoKai* ngạo nghễ, hay trêu và gọi bạn là *Proxy / Master*.
- **Diện mạo riêng của YoKai:** mắt **ngôi sao nhọn**, bảng màu **Deep Neon Magenta-Crimson**. Bong bóng thoại YoKai hiện phía dưới, Fairy hiện phía trên.
- **Boot & chào riêng:** `YOUKAI.OS // XÂM NHẬP HOÀN TẤT`, canvas boot kèm hiệu ứng *hack cascade*, âm thanh `youkai-boot-hack.wav` và `youkai-greet.wav`, kho câu thoại riêng theo khung giờ.
- **Đổi persona:** bằng bánh xe nhanh hoặc lệnh `đổi youkai`, `chuyển sang fairy`, `đổi nhân vật`. Lựa chọn được lưu trong bộ nhớ H.D.D.
- **Duo Mode:** bật bằng `bật song ai` (hoặc `bật duo`), tắt bằng `tắt song ai`. Hai AI cùng xuất hiện và đối đáp theo kịch bản `{ p: 'fairy' | 'youkai', t: '...' }`. Lệnh `song đấu` kích hoạt một lượt đối đáp. Bạn cũng có thể tách đôi: *Fairy trực máy này, YoKai trấn giữ máy kia*.

### 3. Giọng nói Việt cục bộ
- **`VieNeu-TTS`** cùng DSP tạo âm sắc Fairy (`voice-lab/tune_fairy_jp.py`, `fairy_tts_daemon.py`). Chạy trên CUDA (Windows) hoặc Metal MPS (Apple Silicon).
- **Seed-VC** (`voice-lab/seed-vc/`) hỗ trợ chuyển đổi giọng, và có thể gọi **từ xa** qua peer khi máy hiện tại không có GPU.
- **Tự động tắt tiếng Antigravity** khi Fairy đang nói, để chỉ nghe giọng Fairy. Engine đánh giá trạng thái phiên Voice Mode (Windows UIA) và tự mute/unmute lại mỗi ~2,5 giây, kèm lọc lời người dùng và chống đọc lặp.
- Nhận tín hiệu hook tức thì qua `POST /api/hook-push` từ `fairy-hook.mjs` (độ trễ thấp). Có đọc phụ đề Voice Mode (Windows UIA, macOS qua `mac-voice-worker.cjs`).

### 4. Quản gia H.D.D (`butler-core.cjs`)
- **Bộ nhớ dài hạn** `~/.gemini/antigravity/plugin_data/fairy-zzz/hdd-memory.json`: persona, tùy chọn và ghi chú ghim.
- **Mức nói chuyện** (`chatterLevel`): `lively` / `balanced` / `quiet`.
- **Trợ lý Tức thì:** nhận diện app đang mở, **tự đọc Clipboard** khi bạn copy văn bản, và phân loại ngữ cảnh (trình duyệt, app AI...). Các lệnh tiếng Việt hỗ trợ gồm:
  - `help`, `đọc clipboard`, `bật/tắt tự đọc`
  - `ghi nhớ <nội dung>`, `xem ghi chú`, `xóa ghi chú`
  - `mở <app/web>`, `replay boot`
  - `antigravity: <câu hỏi>` (gửi thẳng sang Antigravity), chuyển persona và Duo.

### 5. Kho **Vault** & kéo thả đa phương thức
- Kéo thả hoặc dán (`Ctrl+V` / `Cmd+V`) tệp, ảnh, video vào mắt Fairy. Mắt có hai cổng *archive/chat* và Vault với bánh xe radial 3 nút.
- Hỗ trợ **kéo ra bằng chuẩn OS** (`start_native_drag`), cache kéo thả tức thì, và gọi lại bằng `Alt/Option + G` (hai phím).

### 6. Đồng bộ nhiều máy qua Tailscale (`peer-sync.cjs`)
- **PC Hub ↔ MacBook/Laptop Satellite**, không phụ thuộc thư viện ngoài. Hub chỉ bind vào giao diện Tailscale (`100.64.0.0/10`, mặc định cổng `17432`). Mọi HTTP/WebSocket cần token `X-HDD-Token`, so sánh bằng `crypto.timingSafeEqual`. Mã ghép cặp (pair token) được sinh ngẫu nhiên.
- **Portal persona giữa các máy:** gọi nhanh Fairy về máy hiện tại bằng hai pha lướt cạnh màn hình. Tách đôi Song AI, và đẩy tệp qua Vault giữa các máy (streaming).
- **Hot-Sync mã nguồn hai chiều** (`code-sync.cjs`): kiểm cú pháp trước khi ghi, chỉ theo dõi các tệp trong allowlist, so sánh manifest để tự cập nhật.
- Mở cổng cho Tailscale trên Windows bằng `scripts/allow-tailscale-peer-port.ps1` (rule firewall TCP `17432`, chỉ trong dải `100.64.0.0/10`).

### 7. Plugin Antigravity (`antigravity-plugin/`)
- **Hooks** (`hooks.json`): `SessionStart`, `PreInvocation`, `PostToolUse`, `PostInvocation`, `Stop`. Mỗi hook chạy `scripts/fairy-hook.mjs`, ghi `state.json` và đẩy IPC sang Overlay.
- **Rule nhân cách** `rules/AGENTS.md` (Fairy III tiếng Việt).
- **Sidecar** `sidecars/fairy-hud` (Aux Pane + cầu hai chiều) và skill `course-fast-register`.
- Đồng bộ plugin vào Antigravity: `node scripts/sync-to-antigravity.mjs` (đích `~/.gemini/config/plugins/fairy-zzz/`).

### 8. Lõi Rust & tích hợp Siri
- `rust/butler-pure-rs/`: các hàm thuần của Quản gia (`pickQuip`, `formatCompactTokens`, `formatModelLabel`, `normalizeWorkspacePath`, `classifyForegroundApp`, `extractFirstUrl`, `parseButlerCommand`) được port sang Rust, cầu nối `napi-rs`, sinh bằng *rust-anything*.
- macOS: `Setup-Siri-Mac.command` tạo `~/Applications/Fairy.app` và đăng ký deep-link `fairy://`. Bạn có thể gọi Fairy bằng *"Hey Siri, khởi động Fairy"* (có Apple Shortcuts đi kèm).

---

## Phím tắt toàn cục

| Thao tác | Windows | macOS |
| --- | --- | --- |
| Bật / tắt bong bóng | `Alt + Shift + F` (hoặc `Ctrl + Shift + F`) | `Option + Shift + F` (hoặc `Cmd + Shift + F`) |
| Mở Trợ lý Tức thì | `Alt + Shift + A` | `Option + Shift + A` |
| Đọc Clipboard ngay | `Alt + Shift + R` | `Option + Shift + R` |
| Gọi nhanh Fairy về máy này | `Alt + G` (hoặc `Alt + Shift + G`) | `Option + G` |

Menu khay hệ thống cũng có các mục tương ứng. Tùy chọn khởi động cùng hệ điều hành nằm trong menu khay và `scripts/setup-desktop-and-startup.ps1`.

---

## Cài đặt & chạy

### Yêu cầu
- **Node.js 18+** để chạy engine.
- **Rust (cargo)** để biên dịch vỏ Tauri v2.
- Tùy chọn giọng nói cục bộ: Python 3.11+, `ffmpeg`, `uv`. Các tệp WAV chào dựng sẵn đã có trong `assets/voice/`.
- Tùy chọn đồng bộ nhiều máy: [Tailscale](https://tailscale.com/) trên cả hai máy.

### Biên dịch Overlay
```bash
cd desktop-app-tauri/src-tauri
cargo build --release
```

### Windows
1. Đồng bộ plugin sang Antigravity: `node scripts/sync-to-antigravity.mjs`.
2. Chạy **`Start-Fairy-Desktop.bat`**. Tắt bằng **`Stop-Fairy-Desktop.bat`** hoặc menu khay.
3. *(Tùy chọn)* Tạo lối tắt và tự khởi chạy khi đăng nhập:
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/setup-desktop-and-startup.ps1
   ```
   Hoặc dùng `Enable-Startup-Intro.bat` / `Disable-Startup-Intro.bat`. `Launch-Fairy-Silent.vbs` khởi chạy không hiện cửa sổ console.
4. *(Tùy chọn, nhiều máy)* Chạy `scripts/allow-tailscale-peer-port.ps1` bằng quyền Administrator.

### macOS (Apple Silicon)
1. `bash install-mac.command` (chuột phải → **Open** nếu Gatekeeper chặn).
2. `Start-Fairy-Mac.command` để mở Overlay. Thêm `--boot` để phát lại màn hình Boot khi app đã chạy. Tắt bằng `Stop-Fairy-Mac.command`.
3. *(Tùy chọn)* `Setup-Siri-Mac.command` để thêm Siri / `fairy://`.

### Tạo lại bộ giọng Fairy (tùy chọn)
```bash
cd voice-lab/VieNeu-TTS
uv run python ../tune_fairy_jp.py --build-pack --out-dir ../../assets/voice --copy-to ../../antigravity-plugin/assets/voice
```

---

## Cấu trúc thư mục

```text
desktop-app-tauri/        # Vỏ Overlay Tauri v2 (Rust): lib.rs, server.rs, engine.rs, startup.rs
desktop-app/              # Engine Node + giao diện
  ├── fairy-engine.cjs      # Engine nền (NDJSON với Tauri), TTS, auto-mute, bridge
  ├── butler-core.cjs       # Quản gia: persona Fairy/YoKai, Duo, lệnh, bộ nhớ
  ├── peer-sync.cjs         # Tailscale Mesh: WebSocket/HTTP, Vault, portal
  ├── code-sync.cjs         # Hot-Sync mã nguồn + kiểm cú pháp
  ├── mac-voice-worker.cjs  # Đọc phụ đề Voice Mode trên macOS
  └── renderer/             # Mắt Fairy/YoKai, bong bóng, Vault, cài đặt
antigravity-plugin/       # Plugin Antigravity: hooks, rules, sidecar, skill, assets
rust/butler-pure-rs/      # Lõi thuần Quản gia port Rust (napi-rs)
voice-lab/                # VieNeu-TTS, DSP, daemon TTS, Seed-VC
scripts/                  # sync-to-antigravity, voice-worker (UIA), startup, Tailscale firewall, Siri
assets/                   # boot video, hero, 8 WAV chào Fairy + 2 WAV YoKai
screenshots/              # Ảnh minh họa README
```

> [!NOTE]
> Các tệp ở thư mục gốc (`index.js`, `client.js`, `cordis.patch.yml`, `install-windows.ps1`, `presets/`) là phần **skin Web UI DSH** kế thừa từ dự án gốc. Chúng độc lập với Desktop Overlay và không cần để chạy app.

---

## Độ an toàn

- Kết nối Antigravity chỉ qua `hooks.json` hợp lệ, đọc log cục bộ và tương tác UI chuẩn của hệ điều hành (UI Automation / AppleScript).
- Ứng dụng **không** đọc cookie hay token Google, **không** gọi API nội bộ trái phép, **không** sửa tệp lõi của Antigravity.
- Đồng bộ nhiều máy chỉ lắng nghe trên giao diện Tailscale, có xác thực token. Hot-Sync kiểm cú pháp trước khi ghi và chỉ chạm các tệp trong allowlist.

---

## Bản quyền & Ghi nhận

- Mã nguồn dự án: **MIT** ([LICENSE](LICENSE)).
- Đôi mắt SVG, chuyển động mắt và logic chớp/glitch tham khảo từ [`Chengzhibense/Fairy-DSH`](https://github.com/Chengzhibense/Fairy-DSH) (**Apache-2.0**, xem [NOTICE-fairy-dsh.md](NOTICE-fairy-dsh.md)).
- Ý tưởng plugin/skin Fairy ban đầu tham khảo [`AssassinVIX/fairy-zzz-plugin`](https://github.com/AssassinVIX/fairy-zzz-plugin).
- Thành phần giọng nói: [`VieNeu-TTS`](https://github.com/pnnbao97/VieNeu-TTS) và [`Seed-VC`](https://github.com/Plachtaa/seed-vc) (giấy phép riêng, xem thư mục tương ứng).
- Hình ảnh nhân vật và video khởi động *Fairy / H.D.D / Youkai* thuộc bản quyền **miHoYo / HoYoverse** (*Zenless Zone Zero*), chỉ dùng cho mục đích cá nhân phi thương mại.

---

# English

**Fairy III · H.D.D** is a transparent desktop overlay plus plugin for **Google Antigravity** (Windows & macOS Apple Silicon). It puts two AI personas, **Fairy** (Zenless Zone Zero's Hollow Deep Dive System) and **YoKai**, on your screen. Each has animated eyes and a local Vietnamese voice, and both react to Antigravity in real time. They can banter in **Duo Mode** or split across two machines over Tailscale. This is an independent project, not a fork.

- **Architecture:** a **Tauri v2 (Rust)** shell talks to an Electron-free Node engine (`fairy-engine.cjs`) over NDJSON. The Electron build has been removed.
- **Overlay:** boot video, time-aware greetings, 8 eye expressions driven by Antigravity hooks, smart click-through and a radial wheel.
- **Fairy & YoKai:** YoKai has a pointed-star eye, a neon magenta-crimson palette, a hack-style boot and its own voice lines. You can switch personas by command or wheel, run **Duo Mode**, or run one persona per machine.
- **Voice:** local `VieNeu-TTS` with DSP, optional Seed-VC (including remote via a peer), and automatic Antigravity mute while Fairy speaks.
- **Butler:** long-term memory, `chatterLevel` (`lively`/`balanced`/`quiet`), foreground-app awareness, clipboard auto-read, and Vietnamese quick commands. `antigravity: <prompt>` sends a prompt straight to Antigravity.
- **Vault:** drag, drop or paste files, images and video onto the eye. Supports OS-native drag-out and cross-device streaming.
- **Tailscale Peer Sync:** a token-authenticated PC Hub ↔ Mac satellite mesh bound only to the Tailscale interface. It provides persona recall (`Alt/Option+G`), split Duo, and two-way syntax-validated code hot-sync.
- **Rust core:** `rust/butler-pure-rs` is a `napi-rs` port of the butler's pure functions, generated with *rust-anything*.
- **Antigravity plugin:** hooks (`SessionStart`, `PreInvocation`, `PostToolUse`, `PostInvocation`, `Stop`), a Vietnamese persona rule, a HUD sidecar and a `course-fast-register` skill.

**Quick start:** `cd desktop-app-tauri/src-tauri && cargo build --release`, then `node scripts/sync-to-antigravity.mjs`, then run `Start-Fairy-Desktop.bat` (Windows) or `Start-Fairy-Mac.command` (macOS). See the [Vietnamese section](#cài-đặt--chạy) for the full steps and hotkeys.

Released under **MIT** ([LICENSE](LICENSE)). Eye geometry is adapted from Fairy-DSH under **Apache-2.0** ([NOTICE-fairy-dsh.md](NOTICE-fairy-dsh.md)). Character art and boot video belong to **miHoYo / HoYoverse**, for personal non-commercial use only.
