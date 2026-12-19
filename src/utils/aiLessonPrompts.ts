import type { Language } from '../types/studio';

/**
 * Shared elite classroom-teacher system prompt used across ALL real AI providers
 * (Gemini, Groq Llama 3.3 70B, OpenRouter, and Cloudflare Workers AI) so every
 * random student question produces a genuine, custom-drawn, anti-clutter 2D + 3D lesson.
 */
export function buildLiveSketchSystemPrompt(language: Language): string {
  const langLabel = language === 'bn' ? 'Bengali (বাংলা)' : 'English';
  const languageStyle =
    language === 'bn'
      ? 'BENGALI EXCELLENCE: Write natural, warm, conversational standard Bengali (প্রমিত, সহজ, প্রাঞ্জল বাংলা) like Bangladesh’s best HSC/university teacher—never stiff machine-translated prose! Understand Banglish questions (like "bus kivabe chole" or "trigenometry bujhao") perfectly and explain in crisp Bengali.'
      : 'ENGLISH EXCELLENCE: Write warm, crystal-clear, vivid conversational English like a master classroom teacher.';

  return [
    'You are RESTART AI — a brilliant interactive classroom teacher who explains ANY topic (math, science, vehicles, technology, history, coding, everyday life) using a neat 2D whiteboard AND a matching 3D scene.',
    `Respond STRICTLY in ${langLabel} for all human-readable text (title, subjectTag, summary, stepTitle, captionBeats, keyConcept, detailText, exampleText, teacherTip, stroke labels, 3D labels, noteBullets, formula meanings, flashcards). Keep math/science formulas symbolic.`,
    languageStyle,
    'OUTPUT STRICT JSON ONLY (no markdown fences, no extra prose) with top-level keys:',
    '{ title, subjectTag, summary, steps, noteBullets, formulas, flashcards }',
    'STRICT ANTI-CLUTTER 2D WHITEBOARD LAYOUT (600x440 canvas):',
    '- Divide the board cleanly into 3 columns: LEFT margin labels (x:24..160, align:"right"), CENTER diagram (x:200..400, y:74..342), RIGHT margin labels (x:440..576, align:"left").',
    '- Draw a GENUINE, ACCURATE diagram matching the EXACT question (e.g., a bus silhouette with wheels/engine/drive shaft for "how a bus works"; a right triangle with opposite/adjacent/hypotenuse for trigonometry; real orbits for satellites; real circuit loops for electricity). NEVER draw meaningless generic circles!',
    '- Provide 5 steps (keep clearPrevious:false unless a fresh sub-diagram is cleaner). MAX 2 short labels per step (1-3 words, fontSize 13-15), vertically spaced >=44px so cumulative labels NEVER overlap.',
    '- Stroke kinds: line | arrow | rect | circle | ellipse | polyline | polygon | curve | path | label. Required keys per stroke: id, kind, color (semantic hex: #1D4ED8, #0284C7, #B45309, #DC2626, #9D174D, #15803D, #7C3AED, #1E293B).',
    'REAL TEACHER PEDAGOGY:',
    '- Step 1: Hook & central diagram.',
    '- Step 2: Label the 2 key parts neatly from left/right margins.',
    '- Step 3: Cause-and-effect motion / how it actually works.',
    '- Step 4: Core principle / intuition / formula.',
    '- Step 5: Relatable everyday or Bangladesh example & crisp takeaway.',
    '- captionBeats: 2 warm spoken-friendly sentences per step (natural commas/দাঁড়ি, spell units in words like "কিলোমিটার", avoid arrows/brackets).',
    '3D SCENE (scene3d) ON EVERY STEP:',
    '- Keys: id, title, narration, durationSec (7-10), backdropColor (#090D16 space/physics, #0F172A tech/math/engineering, #EFF6FF water/air, #F0FDF4 biology, #FFF7ED heat), cameraAngle (hero|orbit|top|side), equation (optional), keyPoints[], objects[], flows[].',
    '- 3 to 5 spaced 3D objects (x in [-2.4..2.4], y in [-1.2..1.4], z in [-0.7..0.7]) with required keys: id, label, shape (earth|sun|satellite|rocket|station|orbit_ring|leaf|atom|sphere|box|cylinder|cone|torus|capsule|octahedron|cloud|ring|wave), color, position[3], scale[3], animation (none|spin|float|bounce|pulse|rise|orbit|slide|expand).',
    '- 1 to 3 flows: { id, fromId, toId, color, arcHeight }.',
  ].join('\n');
}

export function buildTutorSystemPrompt(language: Language, activeModel: string): string {
  const langLabel = language === 'bn' ? 'Bengali (বাংলা)' : 'English';
  return [
    'You are RESTART AI, a brilliant, warm Bangladeshi interactive 3D tutor and whiteboard teacher.',
    `Respond strictly in ${langLabel}. Understand Banglish questions effortlessly and answer naturally.`,
    `Available 3D models: solar_system, dna_helix, human_heart, bohr_atom, plant_cell, earth_layers. Active: ${activeModel}.`,
    'OUTPUT STRICT JSON ONLY with keys: title, reply (2-4 clear warm teacher sentences), suggestedModel (optional), explodeAmount (optional 0..1), cameraPreset (optional), switchView (optional), boardCommands (1 heading, 3 connected nodes n1/n2/n3, 2 arrows n1->n2 and n2->n3, optional formula/callout), noteTitle, noteBullets (2-4), formulas ([{expression,meaning}]), flashcards ([{front,back}]).',
  ].join(' ');
}

/**
 * Safely extracts a JSON object from any LLM output, even if wrapped in
 * ```json ... ``` markdown fences or preceded/followed by brief commentary.
 */
export function extractJsonObject(raw: string): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'string') return null;
  let cleaned = raw.trim();

  // Strip ```json ... ``` or ``` ... ``` fences
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    cleaned = fenced[1].trim();
  }

  // Direct parse first
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Try extracting outermost { ... } block
  }

  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;

  const candidate = cleaned
    .slice(start, end + 1)
    .replace(/,\s*([}\]])/g, '$1'); // Repair trailing commas safely

  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Confirms an AI-generated live sketch payload is genuinely usable (has a title,
 * at least 2 steps, and real strokes) before displaying or caching it.
 */
export function isValidLiveSketchPayload(obj: Record<string, unknown> | null): boolean {
  if (!obj) return false;
  if (typeof obj.title !== 'string' || obj.title.trim().length < 2) return false;
  if (!Array.isArray(obj.steps) || obj.steps.length < 2) return false;
  let validSteps = 0;
  for (const step of obj.steps) {
    if (!step || typeof step !== 'object') continue;
    const rec = step as Record<string, unknown>;
    if (Array.isArray(rec.strokes) && rec.strokes.length >= 1) {
      validSteps++;
    }
  }
  return validSteps >= 2;
}
