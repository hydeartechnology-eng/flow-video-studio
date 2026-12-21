import type { CharacterProfile, SceneItem, VisualStyle } from '../shared/types';

export const VISUAL_STYLE_PRESETS: Record<
  VisualStyle,
  { label: string; short: string; promptDirective: string }
> = {
  'cinematic-realism': {
    label: 'Cinematic Realism',
    short: 'Photoreal 35mm film',
    promptDirective:
      'photorealistic 35mm cinema film still, natural skin texture, shallow depth of field, anamorphic lens, rich filmic color grading, realistic lighting, ultra-detailed',
  },
  'pixar-3d': {
    label: '3D Animated Film',
    short: 'Expressive 3D CGI',
    promptDirective:
      'high-end 3D animated feature film style, expressive stylized characters, soft global illumination, subsurface scattering, vibrant cinematic lighting, Pixar and DreamWorks visual polish',
  },
  'anime-film': {
    label: 'Anime Cinema',
    short: 'Makoto Shinkai style',
    promptDirective:
      'theatrical Japanese anime film aesthetic, crisp hand-drawn line art, luminous atmospheric skies, painterly background detail, dramatic rim lighting',
  },
  'mythological-epic': {
    label: 'Mythological Epic',
    short: 'Grand Indian cinema',
    promptDirective:
      'grand mythological cinema epic, ornate gold and silk textures, volumetric divine sunbeams, dramatic atmospheric mist, IMAX scale composition, ultra-detailed',
  },
  'noir-thriller': {
    label: 'Neo-Noir Thriller',
    short: 'Moody high-contrast',
    promptDirective:
      'neo-noir thriller cinematography, wet reflective streets, moody chiaroscuro lighting, subtle teal and amber practical lights, tense framing, 35mm grain',
  },
  documentary: {
    label: 'Visual Documentary',
    short: 'Crisp natural realism',
    promptDirective:
      'high-definition documentary cinematography, authentic natural lighting, handheld realism, crisp lens clarity, National Geographic color science',
  },
};

/**
 * Builds an immutable, structured character identity descriptor ("Character DNA")
 * used verbatim across every scene prompt to preserve facial, hair, and wardrobe continuity.
 */
export function buildCharacterDNA(char: Pick<CharacterProfile, 'name' | 'ageAppearance' | 'faceAndHair' | 'outfitAndColors' | 'distinctiveTraits'>): string {
  const parts = [
    char.name,
    char.ageAppearance,
    char.faceAndHair,
    char.outfitAndColors ? `wearing ${char.outfitAndColors}` : '',
    char.distinctiveTraits,
  ]
    .map((p) => p?.trim())
    .filter(Boolean);

  return parts.join(', ');
}

/**
 * Compiles the final prompt for a scene by locking in:
 * 1. Global Story Style Bible & Visual Style preset
 * 2. Locked Character DNA for every character present in the scene
 * 3. Scene action, camera movement, and lighting
 * 4. Negative continuity guardrails
 */
export function compileScenePrompt(
  scene: SceneItem,
  characters: CharacterProfile[],
  style: VisualStyle,
  styleBible?: string
): { prompt: string; lockedCharacters: CharacterProfile[] } {
  const linked = characters.filter((c) => scene.characterIds.includes(c.id));
  const lockedCharacters = linked.filter((c) => c.consistencyLocked);

  if (scene.customCompiledPrompt && scene.customCompiledPrompt.trim().length > 0) {
    return { prompt: scene.customCompiledPrompt.trim(), lockedCharacters };
  }

  const stylePreset = VISUAL_STYLE_PRESETS[style] ?? VISUAL_STYLE_PRESETS['cinematic-realism'];

  const segments: string[] = [];

  if (lockedCharacters.length > 0) {
    const charBlock = lockedCharacters
      .map((c) => `[CHARACTER LOCK: ${c.name} — ${c.lockedPromptDNA || buildCharacterDNA(c)}]`)
      .join(' ');
    segments.push(charBlock);
  }

  segments.push(`SCENE ACTION: ${scene.visualPrompt.trim()}`);

  if (scene.cameraMovement?.trim()) {
    segments.push(`CAMERA: ${scene.cameraMovement.trim()}`);
  }

  if (scene.lightingMood?.trim()) {
    segments.push(`LIGHTING & MOOD: ${scene.lightingMood.trim()}`);
  }

  const bible = styleBible?.trim() || '';
  const globalStyle = bible
    ? bible.toLowerCase().includes(stylePreset.promptDirective.slice(0, 28).toLowerCase())
      ? bible
      : `${stylePreset.promptDirective}. ${bible}`
    : stylePreset.promptDirective;
  segments.push(`VISUAL STYLE: ${globalStyle}`);

  segments.push(
    'CONTINUITY: Keep exact same character face, hairstyle, clothing colors, and proportions consistent across shots. No text overlays, no watermarks, no split screen.'
  );

  return {
    prompt: segments.join('\n'),
    lockedCharacters,
  };
}

/**
 * Compiles a clean character turnaround/portrait prompt for generating reference sheets.
 */
export function compileCharacterReferencePrompt(
  char: CharacterProfile,
  style: VisualStyle,
  styleBible?: string
): string {
  const preset = VISUAL_STYLE_PRESETS[style] ?? VISUAL_STYLE_PRESETS['cinematic-realism'];
  const dna = char.lockedPromptDNA?.trim() || buildCharacterDNA(char);
  return [
    `Character design reference portrait of ${dna}.`,
    'Medium close-up front-facing studio portrait with clear unobstructed face, natural expression, consistent wardrobe visible from shoulders up.',
    `Style: ${preset.promptDirective}${styleBible ? `. ${styleBible}` : ''}.`,
    'Clean neutral studio backdrop, crisp focus, high detail, no text, no watermark.',
  ].join(' ');
}
