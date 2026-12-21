# Flow Video Studio v2.0.0

**Google Flow Automation Suite + Companion Chrome Extension (CDP Bridge) + Moving Watermark FFmpeg Video Merger** — built with Electron, React, TypeScript, and bundled FFmpeg/FFprobe.

Automate your own logged-in **Google Flow (`https://flow.google.com`)** subscription directly from Chrome — **zero API keys required, no login wall, no trial limit**.

---

## 6-Tab Production Workflow

1. **Master Prompt & Storyboard**:
   - Paste any raw story (Hindi, Hinglish, or English) or load the built-in Comedy/Demo Story.
   - Click **`1. Copy Chars & Env`** and paste into Gemini/ChatGPT — then paste the plain-text response back and click **Validate & Save** (zero JSON errors).
   - Click **`2. Copy 10s Script`** and paste into Gemini/ChatGPT — then paste the shot-by-shot script (`S01_SH01`, `S01_SH02`...) back and click **Validate & Save**.
2. **Character Diffusion Studio**:
   - Review all characters with automatic **Narrator credit-saver detection** (skips image generation for off-screen narrators).
   - Choose a Flow Voice (`Male Deep`, `Female Warm`, `Kids Playful`, etc.) and 4-View Turnaround prompt.
   - Generate character portraits directly on your open Google Flow tab via Chrome Extension CDP.
3. **Character Library & Uploader**:
   - Global persistent character library (`~/FlowVideoStudio/library/characters/`) reusable across stories.
   - 1-click upload of character references to Google Flow.
4. **Video Generation Engine**:
   - Shot queue (`S01_SH01`, `S01_SH02`...) with character `@ingredient` tags, custom story download folder, **Generate All / Single Shot**, **Import Local MP4**, **Scan Folder**, **Pause / Stop**, and **Live Engine Logs**.
   - Every downloaded MP4 is automatically audited with bundled **FFprobe** for video/audio stream integrity.
5. **Flow Editor (+ Moving Watermark Studio)**:
   - Media Pool, 4-Track Sequence (`V2 Titles`, `V1 Video`, `A1 Audio`, `A2 BGM`), live Program Monitor with **Cinema Box Speaker Badge** subtitles.
   - Preserves native Google Flow clip audio + optional BGM Auto-Ducking (`sidechaincompress`) & `loudnorm`.
   - **Static & Moving/Floating Watermarks**: `Static`, `Bounce (DVD-style)`, `Corner Cycle`, and `Horizontal Scroll` (text or PNG logo).
   - Exports final **720p / 1080p / 4K MP4** + `.srt` subtitle file using bundled FFmpeg.
6. **Google Flow Automation Hub**:
   - Live local HTTP Bridge (`http://127.0.0.1:4789`) & Chrome Extension CDP diagnostics.
   - 1-click **Open Extension Folder** button for instant Chrome setup.

---

## Quick Setup on Windows (1-Time Chrome Extension Load)

1. Install and launch **`Flow_Video_Studio_Setup_v2.0.0.exe`**.
2. Open **Tab 6 (`Google Flow Automation Hub`)** and click **`Open Extension Folder`**.
3. Open Google Chrome and go to `chrome://extensions`.
4. Turn ON **Developer mode** (top-right toggle).
5. Click **Load unpacked** and select the opened `chrome-extension` folder.
6. Open your logged-in Google Flow project (`https://flow.google.com/project/...`) in Chrome.
7. The top-right pill in Flow Video Studio turns green: **`Bridge & Chrome Ready`**.

---

## Run Locally (Development)

Requires **Node.js 20+**.

```bash
npm install
npm run dev:desktop
```

## Build Windows Installer (`.exe`)

```bash
npm run build:win
```

Builds `release/Flow_Video_Studio_Setup_v2.0.0.exe` with bundled **FFmpeg**, **FFprobe**, and the **`chrome-extension/`** folder inside app resources.
