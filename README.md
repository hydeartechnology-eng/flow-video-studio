# Flow Video Studio v1.0.0

An end-to-end **AI Story-to-Video Desktop Studio** built with **Electron, React, TypeScript, Free Edge TTS, and bundled FFmpeg**.

Go from a single story idea to a finished, subtitled, watermarked 1080p/4K MP4 video — with locked **Character Consistency** across every scene.

## Complete 5-Stage Pipeline

1. **Story & Script Studio**: Enter a topic in Hindi, Hinglish, or English, choose a visual style preset (`Cinematic Realism`, `3D Animated Film`, `Anime Cinema`, `Mythological Epic`, `Neo-Noir`, `Documentary`), aspect ratio (`9:16`, `16:9`, `1:1`), and let Gemini generate a complete story, Style Bible, Character Bible, and scene-by-scene breakdown.
2. **Character Consistency Vault**: Every character gets an immutable **Locked Identity DNA** (age, face, hairstyle, wardrobe, colors, signature accessories), a **Seed Lock**, and an AI-generated or uploaded **Reference Portrait**. These lock directly into every scene's compiled prompt and image-to-video reference input.
3. **Scenes, AI Video Generation & Auto-Download**: Generate and auto-download clips directly into your local project folder using:
   - **Google Veo 3** (official Gemini Veo API, with Character Reference Image support)
   - **Fal.ai Kling 2.1 / Wan Video** (queue API + auto-download)
   - **AI Image + Ken Burns Motion** (budget mode via Gemini Imagen / Fal Flux + FFmpeg motion)
   - **Local Clip Import** (`.mp4`, `.mov`, `.png`, `.jpg`)
4. **Voiceover (Free Edge TTS), Music & Subtitles**:
   - **100% Free Neural Voiceovers** via Microsoft Edge TTS (`hi-IN-MadhurNeural`, `hi-IN-SwaraNeural`, `en-IN-PrabhatNeural`, `en-IN-NeerjaNeural`, US/UK voices) — zero API key required.
   - Background music import with automatic voice ducking & broadcast loudness normalization (`loudnorm`).
   - Synchronized `.ass` burn-in subtitles + `.srt` export (`Reels Bold`, `Cinema Classic`, `Minimal Clean`).
5. **Timeline Preview & Final FFmpeg Export**:
   - Multi-track visual timeline (Video, Voiceover, Subtitles, BGM) with live sequential playback monitor.
   - Bundled FFmpeg renders final **720p / 1080p / 4K MP4** with Crossfade / Fade-to-Black / Cut transitions and custom Text or PNG Logo Watermark.

---

## Run on Windows (Development Mode)

Requires **Node.js 20+**.

```bash
npm install
npm run dev:desktop
```

> **Note (npm 12+):** If `npm install` blocks postinstall scripts for `electron`, `ffmpeg-static`, or `esbuild`, run:
> ```bash
> npm install-scripts approve electron ffmpeg-static esbuild
> npm rebuild electron ffmpeg-static esbuild
> ```

---

## Build Windows Installer (`.exe`)

Run this on a Windows PC to generate `release/Flow_Video_Studio_Setup_v1.0.0.exe`:

```bash
npm run build:win
```

The NSIS installer bundles **FFmpeg** and **FFprobe** automatically — end users do not need to install FFmpeg or Python separately.

---

## API Keys Setup (Inside App → "API Keys")

- **Gemini API Key** (Google AI Studio): Powers Story/Character Bible generation (`gemini-2.5-flash`), Reference Portraits (`imagen-3.0-generate-002`), and Video Clips (`veo-3.0-generate-001`).
- **Fal.ai API Key** *(Optional)*: Powers Kling 2.1, Wan Video, and Flux portraits.
- **Voiceovers & FFmpeg Export**: Work out of the box for free with no API key!
