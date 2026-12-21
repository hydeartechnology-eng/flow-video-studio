import fs from 'node:fs';
import path from 'node:path';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import type { TtsVoiceOption } from '../../src/shared/types';
import { probeDurationSec, generateSilentAudio } from './ffmpegService';

export const CURATED_VOICES: TtsVoiceOption[] = [
  { id: 'hi-IN-MadhurNeural', label: 'Madhur (Hindi Male — Cinematic)', locale: 'hi-IN', gender: 'Male' },
  { id: 'hi-IN-SwaraNeural', label: 'Swara (Hindi Female — Expressive)', locale: 'hi-IN', gender: 'Female' },
  { id: 'en-IN-PrabhatNeural', label: 'Prabhat (Indian English Male)', locale: 'en-IN', gender: 'Male' },
  { id: 'en-IN-NeerjaNeural', label: 'Neerja (Indian English Female)', locale: 'en-IN', gender: 'Female' },
  { id: 'en-US-AndrewNeural', label: 'Andrew (US Storyteller Male)', locale: 'en-US', gender: 'Male' },
  { id: 'en-US-AriaNeural', label: 'Aria (US Narrator Female)', locale: 'en-US', gender: 'Female' },
  { id: 'en-GB-RyanNeural', label: 'Ryan (British Documentary Male)', locale: 'en-GB', gender: 'Male' },
  { id: 'en-GB-SoniaNeural', label: 'Sonia (British Narrator Female)', locale: 'en-GB', gender: 'Female' },
];

/**
 * Generates free neural voiceover MP3 using Microsoft Edge TTS (`msedge-tts`).
 * Returns the saved audio file path and its exact probed duration in seconds.
 */
export async function synthesizeVoiceover(
  text: string,
  voiceId: string,
  outputPath: string,
  rate = '+0%',
  pitch = '+0Hz'
): Promise<{ audioPath: string; durationSec: number; usedFallback: boolean }> {
  const cleanText = text.trim();
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  if (!cleanText) {
    await generateSilentAudio(outputPath, 3);
    return { audioPath: outputPath, durationSec: 3, usedFallback: true };
  }

  try {
    const tts = new MsEdgeTTS({ connectionTimeoutMs: 12000, synthesisTimeoutMs: 30000 });
    await tts.setMetadata(
      voiceId || 'hi-IN-MadhurNeural',
      OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3
    );

    const { audioStream } = tts.toStream(cleanText, {
      rate: rate || '+0%',
      pitch: pitch || '+0Hz',
    });

    const chunks: Buffer[] = [];
    await new Promise<void>((resolve, reject) => {
      audioStream.on('data', (chunk: Buffer) => chunks.push(chunk));
      audioStream.on('end', () => resolve());
      audioStream.on('error', (err: Error) => reject(err));
    });
    tts.close();

    const buffer = Buffer.concat(chunks);
    if (buffer.length < 100) {
      throw new Error('Edge TTS returned empty audio stream.');
    }

    fs.writeFileSync(outputPath, buffer);
    const durationSec = await probeDurationSec(outputPath);
    return {
      audioPath: outputPath,
      durationSec: Math.max(1.5, Number(durationSec.toFixed(2))),
      usedFallback: false,
    };
  } catch (err) {
    // Graceful offline fallback: estimate duration from word count and synthesize subtle ambient tone/silence
    const wordCount = cleanText.split(/\s+/).length;
    const estSec = Math.max(3, Math.min(15, Math.ceil(wordCount / 2.4)));
    await generateSilentAudio(outputPath, estSec);
    console.warn('[TTS] Edge TTS unavailable, created timed placeholder audio:', err);
    return { audioPath: outputPath, durationSec: estSec, usedFallback: true };
  }
}
