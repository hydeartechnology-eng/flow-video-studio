import type {
  FlowCharacter,
  FlowEnvironment,
  FlowShot,
  FlowVoiceName,
} from '../shared/types';

export const FICTIONAL_MANDATE_DEFAULT =
  '100% Fictional Creative Storytelling Mandate (Fictional Folk Drama): Purely imaginative fictional drama, creative storytelling, and family entertainment. Strictly zero connection to real living persons or real-world events. All characters, dramatic tensions, and dialogues are completely artistic, fictitious, and safe for creative video generation.';

const VALID_VOICES: FlowVoiceName[] = [
  'Puck',
  'Fenrir',
  'Charon',
  'Kore',
  'Aoede',
  'Achernar',
  'Orus',
  'Zephyr',
];

function normalizeVoice(raw: string | undefined, isNarrator: boolean): FlowVoiceName {
  if (raw) {
    const clean = raw.trim().toLowerCase();
    const hit = VALID_VOICES.find((v) => v.toLowerCase() === clean);
    if (hit) return hit;
  }
  return isNarrator ? 'Achernar' : 'Puck';
}

export const COMEDY_PRESET_STORY = `Agle din suraj ugne se pehle hi Vikram pahaadon ki aur nikal pada. Rasta kaanton aur barf se bhara tha, par woh ruka nahi. Kai ghanton ki chadhaai ke baad woh us gufa ke bahar pahuncha jahan se garam hawa aur dhuaan nikal raha tha.

Vikram ne gehri saans li aur gufa ke andar aawaz lagayi, "Ai Agni-sarp! Bahar aa aur mujhse lad!"

Gufa ke andar se ek bhayanak dahaad gunji. Zameen hilne lagi aur woh vishal dragon apni gufa se bahar nikla. Vikram ko dekhte hi woh hansne laga—uske munh se aag ki chingariyan nikli. "Ek chhota sa insaan mujhe chunauti de raha hai?" usne kaha.

Jung shuru hui. Agni-sarp ne apna munh khola aur aag ka ek bada gola Vikram ki taraf chhoda. Vikram ne phurti se ek badi chattan ke peeche chhalang lagayi.

Vikram jaanta tha ki woh seedhi taqat se dragon ko nahi hara sakta. Usne apne dimaag ka istemal kiya aur dragon ko ek tang darre mein le aaya. Aakhirkaar Vikram ne apni himmat aur samajhdari se Agni-sarp ko hara diya aur Surya-pur gaon laut aaya.`;

/**
 * Generates Step 1 Director Prompt ("1. Copy Chars & Env") designed to paste into
 * Gemini / ChatGPT / Claude and return clean plain-text Characters & Environments with zero JSON errors.
 */
export function buildStep1CharsEnvPrompt(rawStory: string): string {
  return `You are an expert Film Director preparing a character & environment bible for Google Flow (Nano Banana 3 + Omni 1.2 Flash).
Read the story below and output ONLY clean plain text in the EXACT format shown (NO JSON, NO markdown tables, NO extra chatter).

FORMAT TO FOLLOW EXACTLY:
--- CHARACTERS ---
CHARACTER: Narrator
ROLE: Voice-Over Narrator
VOICE: Achernar
VOICE_STYLE: Warm, cinematic, expressive Hindi storyteller voice
SAMPLE_LINE: Yeh kahani hai himmat aur samajhdari ki.
DESC: Omniscient off-screen storyteller (no physical body needed).
TURNAROUND: None (Voice-Over Only)

CHARACTER: <Character Name>
ROLE: <Protagonist / Antagonist / Supporting>
VOICE: <Choose one: Puck, Fenrir, Charon, Kore, Aoede, Achernar, Orus, Zephyr>
VOICE_STYLE: <Short vocal direction, e.g. Deep, thunderous, gravelly tone>
SAMPLE_LINE: <1 short dialogue line from this character in story language>
DESC: <Personality traits and brief appearance summary>
TURNAROUND: A 4-view multi-angle character turnaround reference sheet of <Name>: front-facing view, 3/4 perspective view, side profile view, and back view, standing on a clean white studio background. Exact age, facial features, hairstyle, clothing colors, and accessories kept 100% consistent across all 4 angles, photorealistic cinema quality.

--- ENVIRONMENTS ---
ENVIRONMENT: <Location Name>
DESC: <Rich cinematic environment description: architecture, weather, time of day, lighting, textures>

RULES:
- Include Narrator first if narration is used, then all recurring physical characters (2 to 5 max).
- Every physical character MUST have a concrete, unchanging outfit and visual identity in TURNAROUND so Google Flow keeps them 100% consistent across shots.
- Include 2 to 4 key environments from the story.

RAW STORY:
${rawStory.trim()}`;
}

/**
 * Generates Step 2 Director Prompt ("2. Copy 10s Script") using the locked Characters & Environments
 * to break the story into sequential 10-second Google Flow Omni 1.2 Flash shots.
 */
export function buildStep2ShotsPrompt(
  rawStory: string,
  characters: FlowCharacter[],
  environments: FlowEnvironment[],
  aspectRatio: string
): string {
  const charList = characters
    .map((c) => `- ${c.name} (${c.isNarrator ? 'Voice-Over Narrator' : `Voice: ${c.voice}`}): ${c.description}`)
    .join('\n');
  const envList = environments.map((e) => `- ${e.name}: ${e.description}`).join('\n');

  return `You are a Master Film Director creating a shot-by-shot 10-second video script for Google Flow (Omni 1.2 Flash).
Using ONLY the locked characters and environments below, break the story into 6 to 12 sequential 10-second shots.
Output ONLY clean plain text in the EXACT format shown (NO JSON, NO markdown tables).

LOCKED CHARACTERS:
${charList || '- Narrator'}

LOCKED ENVIRONMENTS:
${envList || '- Main Story Location'}

TARGET ASPECT RATIO: ${aspectRatio}

FORMAT TO FOLLOW EXACTLY FOR EACH SHOT:
--- SHOT ---
SHOT_ID: S01_SH01
TITLE: <Short 3-5 word shot title>
DURATION: 10
CHARS: <Comma-separated physical character names visible in this shot, e.g. Vikram, Agni-sarp — NEVER list Narrator here>
ENV: <Environment name>
SPEAKER: <Who speaks: Narrator or Character Name>
DIALOGUE: <Exact spoken line in the story's language that fits comfortably in 8-10 seconds>
PROMPT: <Detailed English cinematic video prompt for Google Flow Omni 1.2 Flash: describe exact action, camera movement, lighting, facial expressions, environment details, and include exact spoken dialogue audio direction in quotes so Omni renders synchronized voice and cinematic sound effects.>

RAW STORY:
${rawStory.trim()}`;
}

/**
 * Parses Step 1 plain-text LLM output into locked FlowCharacters & FlowEnvironments.
 */
export function parseStep1CharactersAndEnvs(rawText: string): {
  characters: FlowCharacter[];
  environments: FlowEnvironment[];
} {
  const text = rawText.replace(/\r\n/g, '\n').trim();
  const characters: FlowCharacter[] = [];
  const environments: FlowEnvironment[] = [];

  // Split into CHARACTER blocks and ENVIRONMENT blocks
  const lines = text.split('\n');
  let mode: 'none' | 'char' | 'env' = 'none';
  let currentChar: Partial<FlowCharacter> | null = null;
  let currentEnv: Partial<FlowEnvironment> | null = null;
  let lastField = '';

  const flushChar = () => {
    if (!currentChar?.name) return;
    const nameClean = currentChar.name.trim();
    const isNarrator =
      /narrator|voice[\s-]?over/i.test(nameClean) ||
      /voice[\s-]?over/i.test(currentChar.role || '');
    const id = `char_${nameClean.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${characters.length + 1}`;
    const desc = (currentChar.description || '').trim();
    const turnaround =
      (currentChar.turnaroundPrompt || '').trim() ||
      (isNarrator
        ? 'Voice-Over Narrator (No physical body required)'
        : `A 4-view multi-angle character turnaround reference sheet of ${nameClean}: front-facing view, 3/4 perspective view, side profile view, and back view, standing on a clean white studio background. ${desc}`);

    characters.push({
      id,
      name: nameClean,
      role: (currentChar.role || (isNarrator ? 'Voice-Over Narrator' : 'Character')).trim(),
      isNarrator,
      voice: normalizeVoice(currentChar.voice, isNarrator),
      voicePerformance: (currentChar.voicePerformance || 'Clear, cinematic, natural delivery').trim(),
      sampleDialogue: (currentChar.sampleDialogue || `Hello, I am ${nameClean}.`).trim(),
      description: desc || `${nameClean} character from story`,
      turnaroundPrompt: turnaround,
      portraitCached: false,
      bodyCached: false,
      flowSynced: false,
      status: 'idle',
    });
    currentChar = null;
  };

  const flushEnv = () => {
    if (!currentEnv?.name) return;
    const nameClean = currentEnv.name.trim();
    environments.push({
      id: `env_${environments.length + 1}`,
      name: nameClean,
      description: (currentEnv.description || nameClean).trim(),
    });
    currentEnv = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || /^---/.test(line)) continue;

    const charMatch = line.match(/^(?:\*\*)?CHARACTER(?:\*\*)?\s*:\s*(.+)$/i);
    if (charMatch) {
      flushChar();
      flushEnv();
      mode = 'char';
      currentChar = { name: charMatch[1].replace(/\*\*/g, '').trim() };
      lastField = 'name';
      continue;
    }

    const envMatch = line.match(/^(?:\*\*)?ENVIRONMENT(?:\*\*)?\s*:\s*(.+)$/i);
    if (envMatch) {
      flushChar();
      flushEnv();
      mode = 'env';
      currentEnv = { name: envMatch[1].replace(/\*\*/g, '').trim() };
      lastField = 'name';
      continue;
    }

    if (mode === 'char' && currentChar) {
      const kv = line.match(/^(?:\*\*)?(ROLE|VOICE|VOICE_STYLE|SAMPLE_LINE|DESC|DESCRIPTION|TURNAROUND)(?:\*\*)?\s*:\s*(.*)$/i);
      if (kv) {
        const key = kv[1].toUpperCase();
        const val = kv[2].trim();
        lastField = key;
        if (key === 'ROLE') currentChar.role = val;
        else if (key === 'VOICE') currentChar.voice = normalizeVoice(val, false);
        else if (key === 'VOICE_STYLE') currentChar.voicePerformance = val;
        else if (key === 'SAMPLE_LINE') currentChar.sampleDialogue = val;
        else if (key === 'DESC' || key === 'DESCRIPTION') currentChar.description = val;
        else if (key === 'TURNAROUND') currentChar.turnaroundPrompt = val;
      } else if (lastField === 'DESC' || lastField === 'DESCRIPTION') {
        currentChar.description = `${currentChar.description || ''} ${line}`.trim();
      } else if (lastField === 'TURNAROUND') {
        currentChar.turnaroundPrompt = `${currentChar.turnaroundPrompt || ''} ${line}`.trim();
      }
    } else if (mode === 'env' && currentEnv) {
      const kv = line.match(/^(?:\*\*)?(DESC|DESCRIPTION)(?:\*\*)?\s*:\s*(.*)$/i);
      if (kv) {
        currentEnv.description = kv[2].trim();
        lastField = 'DESC';
      } else {
        currentEnv.description = `${currentEnv.description || ''} ${line}`.trim();
      }
    }
  }

  flushChar();
  flushEnv();
  return { characters, environments };
}

/**
 * Parses Step 2 plain-text LLM shot list into structured FlowShots (`S01_SH01`, `S01_SH02`, ...).
 */
export function parseStep2Shots(
  rawText: string,
  fictionalMandatePrefix = FICTIONAL_MANDATE_DEFAULT
): FlowShot[] {
  const text = rawText.replace(/\r\n/g, '\n').trim();
  const shots: FlowShot[] = [];
  const lines = text.split('\n');

  let cur: Partial<FlowShot> | null = null;
  let lastField = '';

  const flush = () => {
    if (!cur || (!cur.masterPrompt && !cur.dialogue && !cur.title)) return;
    const idx = shots.length;
    const sceneNum = Math.floor(idx / 3) + 1;
    const shotInScene = (idx % 3) + 1;
    const defaultId = `S${String(sceneNum).padStart(2, '0')}_SH${String(shotInScene).padStart(2, '0')}`;
    const rawPrompt = (cur.masterPrompt || cur.dialogue || '').trim();
    const fullPrompt =
      fictionalMandatePrefix.trim() && !rawPrompt.startsWith('100% Fictional')
        ? `${fictionalMandatePrefix.trim()}\n\n${rawPrompt}`
        : rawPrompt;

    shots.push({
      id: (cur.id || defaultId).trim().replace(/[^a-zA-Z0-9_-]/g, '_'),
      index: idx,
      title: (cur.title || `Shot ${idx + 1}`).trim(),
      speaker: (cur.speaker || 'Narrator').trim(),
      dialogue: (cur.dialogue || '').trim(),
      durationSec: Number(cur.durationSec) || 10,
      characterNames: (cur.characterNames || []).filter(
        (n) => n && !/^none|narrator$/i.test(n)
      ),
      environmentName: cur.environmentName?.trim(),
      masterPrompt: fullPrompt,
      status: 'queued',
      progress: 0,
    });
    cur = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^---\s*SHOT/i.test(line)) {
      flush();
      cur = {};
      lastField = '';
      continue;
    }

    const kv = line.match(
      /^(?:\*\*)?(SHOT_ID|SHOT|TITLE|DURATION|CHARS|CHARACTERS|ENV|ENVIRONMENT|SPEAKER|DIALOGUE|PROMPT)(?:\*\*)?\s*:\s*(.*)$/i
    );
    if (kv) {
      const key = kv[1].toUpperCase();
      const val = kv[2].replace(/\*\*/g, '').trim();
      if ((key === 'SHOT_ID' || key === 'SHOT') && cur?.id) {
        flush();
        cur = {};
      }
      if (!cur) cur = {};
      lastField = key;

      if (key === 'SHOT_ID' || key === 'SHOT') cur.id = val;
      else if (key === 'TITLE') cur.title = val;
      else if (key === 'DURATION') cur.durationSec = parseInt(val, 10) || 10;
      else if (key === 'CHARS' || key === 'CHARACTERS') {
        cur.characterNames = val
          .split(/,|&|\+/)
          .map((s) => s.replace(/[[\]'"]/g, '').trim())
          .filter(Boolean);
      } else if (key === 'ENV' || key === 'ENVIRONMENT') cur.environmentName = val;
      else if (key === 'SPEAKER') cur.speaker = val;
      else if (key === 'DIALOGUE') cur.dialogue = val;
      else if (key === 'PROMPT') cur.masterPrompt = val;
    } else if (cur && lastField === 'PROMPT') {
      cur.masterPrompt = `${cur.masterPrompt || ''}\n${line}`.trim();
    } else if (cur && lastField === 'DIALOGUE') {
      cur.dialogue = `${cur.dialogue || ''} ${line}`.trim();
    }
  }

  flush();
  return shots;
}

/**
 * Built-in Demo Step 1 + Step 2 text so users can test the entire 6-tab Google Flow workflow
 * (including Character Studio, Shot Runner, and Flow NLE Editor) in 1 click.
 */
export const DEMO_STEP1_OUTPUT = `--- CHARACTERS ---
CHARACTER: Narrator
ROLE: Voice-Over Narrator
VOICE: Achernar
VOICE_STYLE: Warm, epic Indian folktale narrator
SAMPLE_LINE: Bahut samay pehle, neele pahaadon ki ghati mein ek shant gaon basa tha, jiska naam tha Surya-pur.
DESC: Omniscient, expressive Hindi storyteller voice.
TURNAROUND: None (Voice-Over Only)

CHARACTER: Vikram
ROLE: Protagonist
VOICE: Puck
VOICE_STYLE: Courageous, resolute, steady young warrior tone
SAMPLE_LINE: Ai Agni-sarp! Bahar aa aur mujhse lad!
DESC: Courageous, resourceful, calm under pressure, selfless, and protective of his village.
TURNAROUND: A 4-view multi-angle character turnaround reference sheet of Vikram: front-facing view, 3/4 perspective view, side profile view, and back view on a clean white studio background. 26-year-old athletic Indian warrior with sun-tanned skin, shoulder-length tousled dark hair, determined brown eyes, wearing a weathered indigo-blue quilted leather vest over a linen tunic, braided brown leather belt, wrist wraps, and carrying a steel sword sheath. Photorealistic cinema quality, 100% identical face and wardrobe across all views.

CHARACTER: Agni-sarp
ROLE: Antagonist
VOICE: Fenrir
VOICE_STYLE: Deep, thunderous, gravelly, monstrous booming bass tone with fiery reverberation
SAMPLE_LINE: Ek chhota sa insaan mujhe chunauti de raha hai?
DESC: Arrogant, terrifying, wrathful obsidian-scaled mountain dragon.
TURNAROUND: A 4-view multi-angle character turnaround reference sheet of Agni-sarp: front-facing view, 3/4 perspective view, side profile view, and back view on a clean white studio background. Massive ancient volcanic dragon with jagged charcoal-obsidian scales, glowing ember cracks along chest and throat, wide bat-like crimson-veined wings, curved obsidian horns, and fierce molten-orange eyes. Photorealistic VFX cinema creature design.

--- ENVIRONMENTS ---
ENVIRONMENT: Surya-pur Village
DESC: Peaceful rustic Himalayan foothill village with stone-and-mud cottages, lush green terrace fields, and dramatic misty blue mountains under gathering storm clouds.

ENVIRONMENT: Dragon Mountain Pass
DESC: High snow-dusted volcanic mountain ridge with jagged dark basalt cliffs, glowing embers drifting in the icy wind, and a cavernous smoky dragon lair.`;

export const DEMO_STEP2_OUTPUT = `--- SHOT ---
SHOT_ID: S01_SH01
TITLE: Dawn Over Surya-pur Village
DURATION: 10
CHARS: Agni-sarp
ENV: Surya-pur Village
SPEAKER: Narrator
DIALOGUE: Bahut samay pehle, neele pahaadon ki ghati mein ek shant gaon basa tha, jiska naam tha Surya-pur.
PROMPT: Wide cinematic aerial push-in over peaceful Himalayan foothill village Surya-pur with rustic thatched mud cottages and misty green mountains; dark storm clouds gather as the silhouette of massive obsidian dragon Agni-sarp glides high across the red-tinted sky. Warm cinematic lighting, natural film grain, epic folk drama atmosphere. Voice-over narration in Hindi: "Bahut samay pehle, neele pahaadon ki ghati mein ek shant gaon basa tha, jiska naam tha Surya-pur."

--- SHOT ---
SHOT_ID: S01_SH02
TITLE: Vikram Stands For Village
DURATION: 10
CHARS: Vikram
ENV: Surya-pur Village
SPEAKER: Narrator
DIALOGUE: Vikram ke paas koi jaadui taqat nahi thi, bas uska haunsla aur uske pita ki di hui ek purani majboot talwar thi.
PROMPT: Medium cinematic shot of Indian warrior Vikram standing heroically at the center of Surya-pur village square with anxious villagers behind him, distant lightning flashing over mountain peaks, wind blowing his dark hair as he grips his father's weathered steel sword. Anamorphic 35mm cinema lens, dramatic storm light. Hindi narration: "Vikram ke paas koi jaadui taqat nahi thi, bas uska haunsla aur uske pita ki di hui ek purani majboot talwar thi."

--- SHOT ---
SHOT_ID: S02_SH01
TITLE: Climbing Frozen Mountain Ridge
DURATION: 10
CHARS: Vikram
ENV: Dragon Mountain Pass
SPEAKER: Narrator
DIALOGUE: Agle din suraj ugne se pehle hi Vikram pahaadon ki aur nikal pada. Rasta kaanton aur barf se bhara tha, par woh ruka nahi.
PROMPT: Tracking side-angle cinema shot of Vikram trekking determinately up a steep snow-dusted rocky mountain slope with sword strapped across his back, icy mist swirling against towering Himalayan peaks at cold blue dawn. Hindi narration: "Agle din suraj ugne se pehle hi Vikram pahaadon ki aur nikal pada. Rasta kaanton aur barf se bhara tha, par woh ruka nahi."

--- SHOT ---
SHOT_ID: S03_SH01
TITLE: Confrontation At Dragon Cave
DURATION: 10
CHARS: Vikram, Agni-sarp
ENV: Dragon Mountain Pass
SPEAKER: Agni-sarp
DIALOGUE: Ek chhota sa insaan mujhe chunauti de raha hai?
PROMPT: Dramatic low-angle wide shot at the smoky mouth of a volcanic mountain cave; Vikram stands fearlessly holding his steel sword as massive obsidian dragon Agni-sarp emerges from swirling smoke with glowing ember scales and roaring jaws. Sparks float through the air, dramatic fiery rim lighting. Agni-sarp speaks in thunderous Hindi voice: "Ek chhota sa insaan mujhe chunauti de raha hai?"`;
