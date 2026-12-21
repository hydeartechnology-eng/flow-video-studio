import fs from 'node:fs';
import path from 'node:path';
import type { AppSettings, AspectRatio } from '../../src/shared/types';

const FAL_QUEUE_BASE = 'https://queue.fal.run';

function toDataUri(filePath: string): string {
  const buf = fs.readFileSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : 'image/png';
  return `data:${mime};base64,${buf.toString('base64')}`;
}

/**
 * Generates an image (Character Reference Portrait or Scene Keyframe) via Fal.ai Flux
 * and downloads it locally.
 */
export async function generateImageWithFal(
  prompt: string,
  aspectRatio: AspectRatio,
  seed: number | undefined,
  outputPath: string,
  settings: AppSettings
): Promise<string> {
  if (!settings.falApiKey?.trim()) {
    throw new Error('Fal.ai API key is not configured. Open Settings to add your key.');
  }

  const model = settings.falImageModel || 'fal-ai/flux/schnell';
  const imageSize =
    aspectRatio === '9:16'
      ? 'portrait_16_9'
      : aspectRatio === '1:1'
        ? 'square_hd'
        : 'landscape_16_9';

  const res = await fetch(`https://fal.run/${model}`, {
    method: 'POST',
    headers: {
      Authorization: `Key ${settings.falApiKey.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      prompt,
      image_size: imageSize,
      ...(seed ? { seed } : {}),
      num_images: 1,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Fal.ai Image API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = (await res.json()) as { images?: Array<{ url?: string }> };
  const imgUrl = data.images?.[0]?.url;
  if (!imgUrl) {
    throw new Error('Fal.ai returned no image URL.');
  }

  const dl = await fetch(imgUrl);
  if (!dl.ok) throw new Error(`Failed to download Fal image (${dl.status})`);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, Buffer.from(await dl.arrayBuffer()));
  return outputPath;
}

/**
 * Submits a Kling / Wan video generation job to Fal.ai Queue API (passing character reference image
 * for visual continuity when available), polls status, and auto-downloads the MP4 clip.
 */
export async function generateVideoWithFal(
  prompt: string,
  aspectRatio: AspectRatio,
  durationSec: number,
  providerVariant: 'fal-kling' | 'fal-wan',
  outputPath: string,
  settings: AppSettings,
  referenceImagePath?: string,
  onProgress?: (pct: number, statusText: string) => void
): Promise<string> {
  if (!settings.falApiKey?.trim()) {
    throw new Error('Fal.ai API key is missing. Add your Fal.ai key in Settings.');
  }

  const key = settings.falApiKey.trim();
  const hasRefImg = Boolean(referenceImagePath && fs.existsSync(referenceImagePath));

  let model = settings.falVideoModel;
  if (providerVariant === 'fal-wan') {
    model = hasRefImg ? 'fal-ai/wan-i2v' : 'fal-ai/wan-t2v';
  } else {
    model = hasRefImg
      ? settings.falVideoModel || 'fal-ai/kling-video/v2.1/standard/image-to-video'
      : 'fal-ai/kling-video/v2.1/standard/text-to-video';
  }

  const payload: Record<string, unknown> = {
    prompt,
    aspect_ratio: aspectRatio,
    duration: durationSec >= 8 ? '10' : '5',
  };

  if (hasRefImg && referenceImagePath) {
    payload.image_url = toDataUri(referenceImagePath);
  }

  onProgress?.(10, `Queueing job on ${providerVariant === 'fal-wan' ? 'Wan' : 'Kling'}...`);

  const submitRes = await fetch(`${FAL_QUEUE_BASE}/${model}`, {
    method: 'POST',
    headers: {
      Authorization: `Key ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!submitRes.ok) {
    const errText = await submitRes.text();
    throw new Error(`Fal.ai Queue error (${submitRes.status}): ${errText.slice(0, 300)}`);
  }

  const queued = (await submitRes.json()) as {
    request_id?: string;
    status_url?: string;
    response_url?: string;
  };

  const statusUrl = queued.status_url || `${FAL_QUEUE_BASE}/${model}/requests/${queued.request_id}/status`;
  const responseUrl = queued.response_url || `${FAL_QUEUE_BASE}/${model}/requests/${queued.request_id}`;

  let attempt = 0;
  const maxAttempts = 90;

  while (attempt < maxAttempts) {
    attempt++;
    await new Promise((r) => setTimeout(r, 4000));
    const pct = Math.min(85, 15 + Math.round((attempt / maxAttempts) * 70));

    const stRes = await fetch(statusUrl, {
      headers: { Authorization: `Key ${key}` },
    });
    if (!stRes.ok) continue;
    const st = (await stRes.json()) as { status?: string };

    onProgress?.(pct, `Fal.ai status: ${st.status || 'IN_PROGRESS'}...`);

    if (st.status === 'COMPLETED') {
      const resultRes = await fetch(responseUrl, {
        headers: { Authorization: `Key ${key}` },
      });
      if (!resultRes.ok) {
        throw new Error(`Fal.ai result fetch failed (${resultRes.status})`);
      }
      const resultData = (await resultRes.json()) as { video?: { url?: string } };
      const videoUrl = resultData.video?.url;
      if (!videoUrl) {
        throw new Error('Fal.ai completed but returned no video URL.');
      }

      onProgress?.(92, 'Downloading generated MP4...');
      const dl = await fetch(videoUrl);
      if (!dl.ok) throw new Error(`Failed to download clip (${dl.status})`);
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(outputPath, Buffer.from(await dl.arrayBuffer()));
      onProgress?.(100, 'Clip ready');
      return outputPath;
    }

    if (st.status === 'FAILED') {
      throw new Error('Fal.ai video generation job failed.');
    }
  }

  throw new Error('Fal.ai video generation timed out.');
}

export async function testFalConnection(settings: AppSettings): Promise<{ ok: boolean; message: string }> {
  if (!settings.falApiKey?.trim()) {
    return { ok: false, message: 'No Fal.ai API key entered.' };
  }
  try {
    // Lightweight auth verification
    const res = await fetch('https://rest.alpha.fal.ai/tokens/', {
      method: 'POST',
      headers: {
        Authorization: `Key ${settings.falApiKey.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ allowed_apps: [] }),
    });
    if (res.status === 401 || res.status === 403) {
      return { ok: false, message: 'Invalid Fal.ai API key.' };
    }
    return { ok: true, message: 'Fal.ai API key format accepted and reachable.' };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Network error' };
  }
}
