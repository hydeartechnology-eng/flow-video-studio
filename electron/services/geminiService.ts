import fs from 'node:fs';
import path from 'node:path';
import { v4 as uuidv4 } from 'uuid';
import type {
  AppSettings,
  AspectRatio,
  CharacterProfile,
  GenerateStoryRequest,
  GenerateStoryResult,
} from '../../src/shared/types';
import { buildCharacterDNA, VISUAL_STYLE_PRESETS } from '../../src/lib/promptCompiler';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';

interface GeminiPart {
  text?: string;
  thought?: boolean;
  inlineData?: { data?: string; mimeType?: string };
  inline_data?: { data?: string; mime_type?: string };
}

/**
 * Safely extracts JSON from Gemini 3.5/3.6 responses even when `thought: true` reasoning parts
 * or markdown code fences are included before the JSON object.
 */
export function extractJsonFromGeminiParts(parts: GeminiPart[] | undefined): string {
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new Error('Gemini returned an empty response.');
  }
  const nonThoughtText = parts
    .filter((p) => !p.thought && typeof p.text === 'string' && p.text.trim().length > 0)
    .map((p) => p.text!.trim())
    .join('\n');

  const raw = nonThoughtText || parts.find((p) => typeof p.text === 'string')?.text || '';
  if (!raw.trim()) {
    throw new Error('Gemini returned no text output.');
  }

  const unfenced = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (unfenced.startsWith('{') && unfenced.endsWith('}')) {
    return unfenced;
  }
  const firstBrace = unfenced.indexOf('{');
  const lastBrace = unfenced.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return unfenced.slice(firstBrace, lastBrace + 1);
  }
  return unfenced;
}

/**
 * Free AI Image Generator (Pollinations) — zero API key or billing required.
 * Supports seed locking for Character Consistency and validates JPEG/PNG magic bytes.
 */
export async function generateImageWithPollinations(
  prompt: string,
  aspectRatio: AspectRatio,
  seed: number | undefined,
  outputPath: string,
  onProgress?: (pct: number, statusText: string) => void
): Promise<string> {
  const dims =
    aspectRatio === '9:16'
      ? { width: 768, height: 1344 }
      : aspectRatio === '1:1'
        ? { width: 1024, height: 1024 }
        : { width: 1344, height: 768 };

  // Keep URL well within safe length limits while preserving character DNA & scene action
  const compactPrompt = prompt.replace(/\s+/g, ' ').trim().slice(0, 850);
  const seedNum = seed && Number.isFinite(seed) ? Math.abs(Math.floor(seed)) : 482913;
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(compactPrompt)}?width=${dims.width}&height=${dims.height}&seed=${seedNum}&nologo=true`;

  let lastErr: Error | null = null;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 50000);
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      if (res.status === 402 || res.status === 429) {
        const bodyText = await res.text().catch(() => '');
        const match = bodyText.match(/Retry after\s+(\d+)s/i);
        const headerRetry = parseInt(res.headers.get('retry-after') || '', 10);
        const waitSec = match
          ? Math.min(60, Math.max(5, parseInt(match[1], 10) + 2))
          : Number.isFinite(headerRetry) && headerRetry > 0
            ? Math.min(60, headerRetry + 2)
            : 47;

        if (attempt < 4) {
          onProgress?.(18, `Free AI image cooldown: waiting ${waitSec}s before next scene...`);
          await new Promise((r) => setTimeout(r, waitSec * 1000));
          continue;
        }
        throw new Error(`Free AI image rate limit (${res.status}). Wait a moment and retry, or add a paid API key in Settings.`);
      }

      if (!res.ok) {
        throw new Error(`Free AI Image endpoint HTTP ${res.status}`);
      }
      const buf = Buffer.from(await res.arrayBuffer());
      const isJpeg = buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8;
      const isPng = buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      const isWebp = buf.length > 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF';

      if (!isJpeg && !isPng && !isWebp) {
        throw new Error('Free AI Image endpoint did not return valid image bytes.');
      }

      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, buf);
      return outputPath;
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
      if (attempt < 4) await new Promise((r) => setTimeout(r, 2000));
    }
  }

  throw lastErr || new Error('Free AI Image generation failed.');
}

/**
 * Generates a complete Story, Character Consistency Bible, and Scene-by-Scene Breakdown via Gemini API.
 * If no Gemini API key is configured, creates a high-craft starter demo story so the user can test
 * the entire workflow immediately and swap in real API keys anytime.
 */
export async function generateStoryWithGemini(
  req: GenerateStoryRequest,
  settings: AppSettings
): Promise<GenerateStoryResult> {
  if (!settings.geminiApiKey?.trim()) {
    return buildSmartDemoStory(req);
  }

  const styleInfo = VISUAL_STYLE_PRESETS[req.style] || VISUAL_STYLE_PRESETS['cinematic-realism'];
  const requestedModel = settings.geminiModel?.trim() || 'gemini-3.5-flash-lite';
  const candidateModels = Array.from(
    new Set([requestedModel, 'gemini-3.5-flash-lite', 'gemini-3.6-flash'])
  );

  const systemPrompt = `You are a veteran Film Director & AI Video Showrunner.
Return ONLY valid JSON matching this exact schema:
{
  "name": "Short compelling project title",
  "logline": "1-2 sentence cinematic premise",
  "styleBible": "2-sentence global color palette, lighting, lens, and texture consistency guide",
  "characters": [
    {
      "tempId": "char_1",
      "name": "Character Name",
      "role": "Protagonist / Mentor / Antagonist",
      "ageAppearance": "e.g., 24-year-old Indian man, lean athletic build",
      "faceAndHair": "exact face shape, skin tone, eye color, beard/hairstyle",
      "outfitAndColors": "exact clothing items and colors kept identical in every scene",
      "distinctiveTraits": "e.g., silver wristwatch, small scar above left eyebrow, woven red wrist thread"
    }
  ],
  "scenes": [
    {
      "title": "Short scene title",
      "durationSec": ${req.sceneDuration},
      "narration": "Spoken voiceover line in ${req.language} (natural, punchy, fits in ${req.sceneDuration} seconds)",
      "visualPrompt": "Vivid English visual description of the exact action, environment, framing, and character emotion",
      "cameraMovement": "e.g., Slow cinematic dolly-in, Drone pull-back, Handheld tracking shot",
      "lightingMood": "e.g., Golden hour amber rim light, Moody monsoon blue twilight",
      "characterTempIds": ["char_1"]
    }
  ]
}
Rules:
- Create 2 to 3 memorable, visually distinct recurring characters with concrete wardrobe and facial details so image/video models maintain strict visual consistency.
- Create exactly ${req.sceneCount} sequential scenes that tell a complete beginning-middle-climax-ending story.
- Narration MUST be written in ${req.language}.
- Visual prompts, character descriptions, camera movements, and lighting MUST be in rich, clear English tailored for ${styleInfo.label} (${req.aspectRatio} aspect ratio).`;

  let data: {
    candidates?: Array<{ content?: { parts?: GeminiPart[] } }>;
  } | null = null;
  let lastError = '';

  for (const model of candidateModels) {
    const url = `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.geminiApiKey.trim())}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `${systemPrompt}\n\nUSER STORY TOPIC: ${req.topic}`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.85,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (response.ok) {
      data = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: GeminiPart[] } }>;
      };
      break;
    }

    const errText = await response.text();
    lastError = `Gemini Story API error (${response.status} on ${model}): ${errText.slice(0, 320)}`;
    if (response.status !== 404) {
      throw new Error(lastError);
    }
  }

  if (!data) {
    throw new Error(lastError || 'Gemini Story API failed on all candidate models.');
  }

  const cleaned = extractJsonFromGeminiParts(data.candidates?.[0]?.content?.parts);
  const parsed = JSON.parse(cleaned);

  const idMap = new Map<string, string>();
  const characters: Omit<CharacterProfile, 'status'>[] = (parsed.characters || []).map(
    (c: Record<string, string>, idx: number) => {
      const realId = `char_${uuidv4().slice(0, 8)}`;
      idMap.set(c.tempId || `char_${idx + 1}`, realId);
      const base = {
        name: c.name || `Character ${idx + 1}`,
        ageAppearance: c.ageAppearance || 'Young adult',
        faceAndHair: c.faceAndHair || 'Expressive eyes, dark styled hair',
        outfitAndColors: c.outfitAndColors || 'Signature dark jacket and crisp tee',
        distinctiveTraits: c.distinctiveTraits || 'Subtle signature accessory',
      };
      return {
        id: realId,
        role: c.role || 'Lead',
        ...base,
        lockedPromptDNA: buildCharacterDNA(base),
        consistencyLocked: true,
        seed: 100000 + Math.floor(Math.random() * 899999),
      };
    }
  );

  const scenes = (parsed.scenes || []).map((s: Record<string, unknown>, idx: number) => {
    const charTempIds = Array.isArray(s.characterTempIds) ? (s.characterTempIds as string[]) : [];
    const mappedCharIds = charTempIds
      .map((tid) => idMap.get(tid))
      .filter((x): x is string => Boolean(x));

    return {
      id: `scene_${uuidv4().slice(0, 8)}`,
      index: idx,
      title: String(s.title || `Scene ${idx + 1}`),
      durationSec: Number(s.durationSec) || req.sceneDuration,
      narration: String(s.narration || ''),
      visualPrompt: String(s.visualPrompt || ''),
      cameraMovement: String(s.cameraMovement || 'Slow cinematic dolly-in'),
      lightingMood: String(s.lightingMood || 'Cinematic golden hour lighting'),
      characterIds: mappedCharIds,
      provider: 'free-ai-motion' as const,
    };
  });

  return {
    name: parsed.name || req.topic.slice(0, 42) || 'AI Story Project',
    logline: parsed.logline || '',
    styleBible: parsed.styleBible || styleInfo.promptDirective,
    characters,
    scenes,
    usedMock: false,
  };
}

/**
 * Generates an image (Character Reference Portrait or Scene Keyframe) using Gemini Nano Banana 3
 * (`gemini-nano-banana-3` via generateContent) with automatic fallback support.
 */
export async function generateImageWithGemini(
  prompt: string,
  aspectRatio: AspectRatio,
  outputPath: string,
  settings: AppSettings
): Promise<string> {
  if (!settings.geminiApiKey?.trim()) {
    throw new Error('Gemini API key is not configured.');
  }

  const apiKey = settings.geminiApiKey.trim();
  const requested = settings.imagenModel?.trim() || 'gemini-nano-banana-3';

  if (requested.startsWith('imagen-')) {
    const url = `${GEMINI_BASE}/models/${encodeURIComponent(requested)}:predict?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        instances: [{ prompt }],
        parameters: {
          sampleCount: 1,
          aspectRatio,
          personGeneration: 'allow_adult',
        },
      }),
    });
    if (response.ok) {
      const data = (await response.json()) as {
        predictions?: Array<{ bytesBase64Encoded?: string }>;
      };
      const b64 = data.predictions?.[0]?.bytesBase64Encoded;
      if (b64) {
        fs.mkdirSync(path.dirname(outputPath), { recursive: true });
        fs.writeFileSync(outputPath, Buffer.from(b64, 'base64'));
        return outputPath;
      }
    }
  }

  const candidates = Array.from(
    new Set([
      requested.startsWith('imagen-') ? 'gemini-nano-banana-3' : requested,
      'gemini-nano-banana-3',
      'gemini-nano-banana-2.1',
      'gemini-2.5-flash-image',
    ])
  );

  let lastErr = '';
  for (const model of candidates) {
    const url = `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          responseModalities: ['TEXT', 'IMAGE'],
          imageConfig: { aspectRatio },
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      lastErr = `Gemini Image API error (${response.status} on ${model}): ${errText.slice(0, 260)}`;
      if (response.status === 404 || response.status === 429 || response.status === 403) continue;
      throw new Error(lastErr);
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: GeminiPart[] } }>;
    };

    const parts = data.candidates?.[0]?.content?.parts || [];
    const imgPart = parts.find((p) => p.inlineData?.data || p.inline_data?.data);
    const b64 = imgPart?.inlineData?.data || imgPart?.inline_data?.data;

    if (b64) {
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, Buffer.from(b64, 'base64'));
      return outputPath;
    }
    lastErr = `Model ${model} returned no image bytes.`;
  }

  throw new Error(lastErr || 'Gemini image generation failed (requires Paid Tier billing).');
}

function extractVideoFromInteraction(payload: Record<string, unknown>): {
  base64?: string;
  uri?: string;
} {
  const scanItems = (arr: unknown[]): { base64?: string; uri?: string } | null => {
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      if (
        obj.type === 'video' ||
        (typeof obj.mime_type === 'string' && obj.mime_type.startsWith('video/')) ||
        (typeof obj.mimeType === 'string' && obj.mimeType.startsWith('video/'))
      ) {
        if (typeof obj.data === 'string' && obj.data.length > 100) return { base64: obj.data };
        if (typeof obj.uri === 'string') return { uri: obj.uri };
      }
      if (Array.isArray(obj.content)) {
        const nested = scanItems(obj.content);
        if (nested) return nested;
      }
      if (Array.isArray(obj.parts)) {
        const nested = scanItems(obj.parts);
        if (nested) return nested;
      }
      const inline = (obj.inlineData || obj.inline_data) as Record<string, unknown> | undefined;
      if (inline && typeof inline.data === 'string' && inline.data.length > 100) {
        return { base64: inline.data };
      }
    }
    return null;
  };

  for (const key of ['outputs', 'steps', 'output']) {
    const val = payload[key];
    if (Array.isArray(val)) {
      const hit = scanItems(val);
      if (hit) return hit;
    }
  }
  return {};
}

/**
 * Generates a video clip via Google Gemini Omni 1.2 Flash (Interactions API) or Veo (:predictLongRunning),
 * conditioned on Character Reference Image when locked & available, and auto-downloads the MP4 locally.
 */
export async function generateVideoWithVeo(
  prompt: string,
  aspectRatio: AspectRatio,
  durationSec: number,
  outputPath: string,
  settings: AppSettings,
  referenceImagePath?: string,
  onProgress?: (pct: number, statusText: string) => void
): Promise<string> {
  if (!settings.geminiApiKey?.trim()) {
    throw new Error('Gemini API key is missing. Add your Gemini API key in Settings, or switch Engine to "Free AI Image + Motion (0 Cost)".');
  }

  const apiKey = settings.geminiApiKey.trim();
  const model = settings.veoModel?.trim() || 'gemini-omni-1.2-flash';

  // Path A: Modern Gemini Omni Flash via Interactions API (default in 2026)
  if (model.startsWith('gemini-omni')) {
    onProgress?.(12, `Submitting scene to ${model}...`);
    const omniDuration = Math.min(15, Math.max(3, Math.round(durationSec)));
    const omniAspect = aspectRatio === '9:16' ? '9:16' : '16:9';

    const inputParts: Array<Record<string, unknown>> = [
      {
        type: 'text',
        text: prompt,
      },
    ];

    if (referenceImagePath && fs.existsSync(referenceImagePath)) {
      const imgBuf = fs.readFileSync(referenceImagePath);
      const ext = path.extname(referenceImagePath).toLowerCase();
      const mimeType = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';
      inputParts.push({
        type: 'image',
        data: imgBuf.toString('base64'),
        mime_type: mimeType,
      });
    }

    const res = await fetch(`${GEMINI_BASE}/interactions?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        input: inputParts,
        response_format: {
          type: 'video',
          aspect_ratio: omniAspect,
          duration: omniDuration,
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      if (res.status === 403 || res.status === 429) {
        throw new Error(
          `Gemini Omni requires a Paid Tier Gemini API key (${res.status}). Tip: Switch Engine to "Free AI Image + Motion (0 Cost)" to generate scenes free without billing!`
        );
      }
      throw new Error(`Gemini Omni API error (${res.status}): ${errText.slice(0, 340)}`);
    }

    let interaction = (await res.json()) as Record<string, unknown>;
    const interactionId = typeof interaction.id === 'string' ? interaction.id : undefined;

    // Poll if interaction runs asynchronously
    let attempt = 0;
    while (
      interactionId &&
      (interaction.status === 'in_progress' || interaction.status === 'queued') &&
      attempt < 80
    ) {
      attempt++;
      await new Promise((r) => setTimeout(r, 4000));
      const pct = Math.min(86, 18 + Math.round((attempt / 80) * 68));
      onProgress?.(pct, `Rendering on ${model} (${attempt * 4}s)...`);
      const pollRes = await fetch(
        `${GEMINI_BASE}/interactions/${encodeURIComponent(interactionId)}?key=${encodeURIComponent(apiKey)}`
      );
      if (pollRes.ok) {
        interaction = (await pollRes.json()) as Record<string, unknown>;
      }
    }

    if (interaction.status === 'failed') {
      throw new Error(`Gemini Omni generation failed: ${JSON.stringify(interaction.error || 'Unknown error').slice(0, 260)}`);
    }

    const extracted = extractVideoFromInteraction(interaction);
    if (extracted.base64) {
      onProgress?.(94, 'Saving generated MP4...');
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, Buffer.from(extracted.base64, 'base64'));
      onProgress?.(100, 'Clip ready');
      return outputPath;
    }

    if (extracted.uri) {
      onProgress?.(92, 'Downloading generated MP4...');
      const dlUrl = extracted.uri.includes('?')
        ? `${extracted.uri}&key=${encodeURIComponent(apiKey)}`
        : `${extracted.uri}?key=${encodeURIComponent(apiKey)}`;
      const videoRes = await fetch(dlUrl);
      if (!videoRes.ok) throw new Error(`Failed to download Omni clip (${videoRes.status})`);
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, Buffer.from(await videoRes.arrayBuffer()));
      onProgress?.(100, 'Clip ready');
      return outputPath;
    }

    throw new Error('Gemini Omni completed but no video payload was returned. Check paid-tier billing on your Gemini API key.');
  }

  // Path B: Legacy / Enterprise Veo predictLongRunning endpoint
  const startUrl = `${GEMINI_BASE}/models/${encodeURIComponent(model)}:predictLongRunning?key=${encodeURIComponent(apiKey)}`;
  const instance: Record<string, unknown> = { prompt };

  if (referenceImagePath && fs.existsSync(referenceImagePath)) {
    const imgBuf = fs.readFileSync(referenceImagePath);
    const ext = path.extname(referenceImagePath).toLowerCase();
    const mimeType = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';
    instance.image = {
      bytesBase64Encoded: imgBuf.toString('base64'),
      mimeType,
    };
  }

  onProgress?.(10, 'Submitting job to Veo...');

  const startRes = await fetch(startUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      instances: [instance],
      parameters: {
        aspectRatio,
        durationSeconds: Math.min(8, Math.max(5, Math.round(durationSec))),
      },
    }),
  });

  if (!startRes.ok) {
    const errText = await startRes.text();
    throw new Error(`Veo API error (${startRes.status}): ${errText.slice(0, 320)}`);
  }

  const op = (await startRes.json()) as { name?: string };
  if (!op.name) {
    throw new Error('Veo API did not return an operation name.');
  }

  const pollUrl = `${GEMINI_BASE}/${op.name}?key=${encodeURIComponent(apiKey)}`;
  let attempt = 0;
  const maxAttempts = 90;

  while (attempt < maxAttempts) {
    attempt++;
    await new Promise((r) => setTimeout(r, 5000));
    const pct = Math.min(85, 15 + Math.round((attempt / maxAttempts) * 70));
    onProgress?.(pct, `Rendering on Veo (${attempt * 5}s)...`);

    const pollRes = await fetch(pollUrl);
    if (!pollRes.ok) {
      throw new Error(`Veo polling failed (${pollRes.status})`);
    }
    const pollData = (await pollRes.json()) as {
      done?: boolean;
      error?: { message?: string };
      response?: {
        generateVideoResponse?: {
          generatedSamples?: Array<{ video?: { uri?: string } }>;
        };
      };
    };

    if (pollData.error) {
      throw new Error(`Veo generation failed: ${pollData.error.message || 'Unknown error'}`);
    }

    if (pollData.done) {
      const videoUri =
        pollData.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri;
      if (!videoUri) {
        throw new Error('Veo finished but returned no video download URI.');
      }

      onProgress?.(90, 'Downloading generated clip...');
      const dlUrl = videoUri.includes('?')
        ? `${videoUri}&key=${encodeURIComponent(apiKey)}`
        : `${videoUri}?key=${encodeURIComponent(apiKey)}`;

      const videoRes = await fetch(dlUrl);
      if (!videoRes.ok) {
        throw new Error(`Failed to download Veo clip (${videoRes.status})`);
      }

      const buf = Buffer.from(await videoRes.arrayBuffer());
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, buf);
      onProgress?.(100, 'Clip ready');
      return outputPath;
    }
  }

  throw new Error('Veo video generation timed out.');
}

export async function testGeminiConnection(settings: AppSettings): Promise<{ ok: boolean; message: string }> {
  if (!settings.geminiApiKey?.trim()) {
    return { ok: false, message: 'No Gemini API key entered.' };
  }
  try {
    const url = `${GEMINI_BASE}/models?key=${encodeURIComponent(settings.geminiApiKey.trim())}`;
    const res = await fetch(url);
    if (!res.ok) {
      return { ok: false, message: `HTTP ${res.status}: Invalid key or restricted access.` };
    }
    return { ok: true, message: 'Connected to Google Gemini & Veo API successfully.' };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Network error' };
  }
}

/**
 * Rich built-in Demo Story Builder so users can test Character Consistency, Edge TTS,
 * Timeline Preview, and real FFmpeg MP4 Export immediately without needing an API key first.
 */
function buildSmartDemoStory(req: GenerateStoryRequest): GenerateStoryResult {
  const topicClean = req.topic.trim() || 'Ek chhote gaon ka ladka jo apna AI startup khada karta hai';
  const styleInfo = VISUAL_STYLE_PRESETS[req.style] || VISUAL_STYLE_PRESETS['cinematic-realism'];

  const char1Id = `char_${uuidv4().slice(0, 8)}`;
  const char2Id = `char_${uuidv4().slice(0, 8)}`;

  const char1Base = {
    name: 'Aarav',
    ageAppearance: '23-year-old Indian young man, lean determined posture',
    faceAndHair: 'warm brown skin, sharp expressive dark eyes, slightly tousled short black hair, light stubble',
    outfitAndColors: 'navy cotton overshirt rolled at the sleeves over an off-white t-shirt, dark charcoal jeans',
    distinctiveTraits: 'thin black woven wrist thread on right wrist, vintage silver digital watch on left wrist',
  };

  const char2Base = {
    name: 'Meera',
    ageAppearance: '25-year-old Indian woman, confident creative energy',
    faceAndHair: 'warm medium skin tone, bright amber-brown eyes, shoulder-length wavy black hair tucked behind one ear',
    outfitAndColors: 'mustard-ochre linen kurta with rolled cuffs and a dark olive canvas tote strap',
    distinctiveTraits: 'thin gold round spectacles, small silver stud earrings',
  };

  const narrationsByLang: Record<'Hindi' | 'Hinglish' | 'English', string[]> = {
    Hinglish: [
      `Yeh kahani hai Aarav ki — ${topicClean.slice(0, 60)}. Har bada sapna ek chhoti si chingari se shuru hota hai.`,
      'Raat ke do baje, jab poora sheher so raha tha, Aarav apni purani desk par naye ideas ko shape de raha tha.',
      'Tabhi Meera ne uska prototype dekha — pehli baar kisi ne uske vision par poora bharosa kiya.',
      'Raasta aasaan nahi tha. Kai baar failure aaya, lekin har galti ne unhe aur strong banaya.',
      'Aur aakhirkaar woh din aaya jab unki mehnat ne sabki soch badal di — ek naye daur ki shuruat.',
      'Aaj unki kahani hazaron naye creators ko himmat deti hai ki shuruat chhoti ho sakti hai, par udaan badi.',
    ],
    Hindi: [
      'यह कहानी है आरव की, जिसने एक छोटे से विचार को बड़े सपने में बदल दिया।',
      'रात के सन्नाटे में, जब पूरा शहर सो रहा था, आरव अपने कमरे की पीली रोशनी में मेहनत कर रहा था।',
      'तभी मीरा ने उसका पहला मॉडल देखा और पहली बार किसी ने उसके सपने पर पूरा विश्वास किया।',
      'रास्ता आसान नहीं था, कई बार हार मिली, लेकिन हर असफलता ने उन्हें और मजबूत बनाया।',
      'और आखिरकार वह दिन आ गया जब उनकी मेहनत रंग लाई और दुनिया ने उनकी प्रतिभा को पहचाना।',
      'आज उनकी कहानी हर नए सपने देखने वाले को आगे बढ़ने की प्रेरणा देती है।',
    ],
    English: [
      `This is the story of Aarav — ${topicClean.slice(0, 60)}. Every extraordinary journey starts with a single quiet spark.`,
      'At two in the morning while the city slept, Aarav sat beneath a warm desk lamp turning sketches into reality.',
      'When Meera saw the early prototype, she recognized something rare — a spark worth betting everything on.',
      'Setbacks came fast and heavy, testing their resolve through sleepless nights and relentless rain.',
      'Then came the breakthrough — lights flaring to life as their creation finally worked without a flaw.',
      'What began in a tiny room had become a beacon for dreamers everywhere.',
    ],
  };

  const visualTemplates = [
    {
      title: 'The Quiet Spark',
      visual: `Aarav standing on an open terracotta rooftop overlooking a misty twilight town, wind gently catching his shirt as warm streetlights flicker on below. Topic context: ${topicClean}.`,
      camera: 'Slow sweeping crane push-in from wide skyline to medium close-up',
      lighting: 'Twilight indigo sky contrasted with warm amber city glow',
      chars: [char1Id],
    },
    {
      title: 'Midnight Workshop',
      visual: 'Aarav leaning forward over a cluttered wooden desk lit by a single warm brass lamp, sketching storyboards and code on a glowing laptop screen, rain streaking down the window behind him.',
      camera: 'Smooth side-tracking dolly past foreground coffee mug into close-up of Aarav',
      lighting: 'Warm tungsten desk lamp key light with cool rainy blue rim light',
      chars: [char1Id],
    },
    {
      title: 'The Turning Point',
      visual: 'Meera standing beside Aarav at the workbench, pointing eagerly at the glowing monitor with a genuine smile as Aarav looks up with renewed determination.',
      camera: 'Gentle over-the-shoulder arc shot capturing both faces clearly',
      lighting: 'Soft morning sunlight pouring through dusty studio blinds',
      chars: [char1Id, char2Id],
    },
    {
      title: 'Storm & Resilience',
      visual: 'Aarav and Meera walking swiftly through monsoon rain under flickering warm streetlamps, determined expressions, water reflections shimmering across the dark pavement.',
      camera: 'Dynamic low-angle tracking shot moving backward ahead of them',
      lighting: 'Moody high-contrast storm clouds with glowing amber neon reflections',
      chars: [char1Id, char2Id],
    },
    {
      title: 'The Breakthrough',
      visual: 'Aarav pressing enter as a large cinema monitor illuminates the room with vibrant golden imagery; Meera cheers quietly beside him, eyes reflecting the screen glow.',
      camera: 'Heroic slow-motion push-in with subtle lens flare',
      lighting: 'Radiant golden screen illumination with crisp cinematic contrast',
      chars: [char1Id, char2Id],
    },
    {
      title: 'New Horizon',
      visual: 'Aarav and Meera looking out over a sunrise-lit cityscape from a modern glass terrace, calm triumphant smiles as warm morning light bathes the frame.',
      camera: 'Wide majestic pull-back reveal into golden sunrise horizon',
      lighting: 'Golden hour warm volumetric sunrise rays',
      chars: [char1Id, char2Id],
    },
  ];

  const count = Math.max(2, Math.min(12, req.sceneCount || 5));
  const lines = narrationsByLang[req.language] || narrationsByLang.Hinglish;

  const scenes = Array.from({ length: count }, (_, idx) => {
    const tpl = visualTemplates[idx % visualTemplates.length];
    return {
      id: `scene_${uuidv4().slice(0, 8)}`,
      index: idx,
      title: tpl.title,
      durationSec: req.sceneDuration || 5,
      narration: lines[idx % lines.length],
      visualPrompt: tpl.visual,
      cameraMovement: tpl.camera,
      lightingMood: tpl.lighting,
      characterIds: tpl.chars,
      provider: 'free-ai-motion' as const,
    };
  });

  return {
    name: topicClean.length > 38 ? `${topicClean.slice(0, 38)}...` : topicClean,
    logline: `A cinematic ${count}-scene visual story centered on Aarav and Meera bringing "${topicClean}" to life with locked character continuity.`,
    styleBible: `${styleInfo.promptDirective}. Consistent warm amber highlights, deep charcoal shadows, natural film grain, and strict wardrobe continuity across all shots.`,
    characters: [
      {
        id: char1Id,
        role: 'Protagonist',
        ...char1Base,
        lockedPromptDNA: buildCharacterDNA(char1Base),
        consistencyLocked: true,
        seed: 482913,
      },
      {
        id: char2Id,
        role: 'Creative Partner',
        ...char2Base,
        lockedPromptDNA: buildCharacterDNA(char2Base),
        consistencyLocked: true,
        seed: 731542,
      },
    ],
    scenes,
    usedMock: true,
  };
}
