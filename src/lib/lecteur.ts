// Extension explicite : le fichier est aussi chargé tel quel par les tests Node.
import { MAX_STEPS, printBlocker } from './ligne.ts';
import type { Line, Step } from './ligne.ts';

export const CODE_LENGTH = 16;
export const MAX_SECONDS = 15;
export const SAMPLE_RATE = 16000;

// Sans i, l, o, 0 ni 1 : un lien recopié à la main reste lisible.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export const makeCode = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (n) => ALPHABET[n % ALPHABET.length]).join('');

// null : pas un lien de lecture ; '' : un lien de lecture abîmé.
export function codeFrom(search: string): string | null {
  const raw = new URLSearchParams(search).get('lire');
  if (raw === null) return null;
  const code = raw.trim().toLowerCase();
  return code.length === CODE_LENGTH && /^[a-z2-9]+$/.test(code) ? code : '';
}

// Un enregistrement vaut pour les mots affichés au moment où il a été fait.
export const usableVoice = (step: Step): string | null =>
  step.voice && step.voice.label === step.label.trim() ? step.voice.path : null;

export function publishBlocker(line: Line): string | null {
  if (!line.title.trim()) return 'Donnez un titre à la ligne.';
  const blocker = printBlocker(line.steps);
  if (blocker) return blocker;
  return line.steps.every((s) => s.label.trim()) ? null : 'Écrivez un mot sous chaque image.';
}

// Tout ce que l'élève voit ou entend ; sert à savoir si la version publiée est à jour.
export const fingerprint = (line: Line): string =>
  JSON.stringify([
    line.title.trim(),
    line.steps.map((s) => [s.label.trim(), s.image, usableVoice(s)]),
    // Ajouté seulement si coché : les lignes déjà publiées restent « à jour ».
    ...(line.ordre ? ['ordre'] : []),
  ]);

export const soundPaths = (line: Line): string[] => line.steps.flatMap((s) => (s.voice ? [s.voice.path] : []));

export function orphanSounds(candidates: string[], lines: Line[]): string[] {
  const used = new Set(lines.flatMap(soundPaths));
  return candidates.filter((path) => !used.has(path));
}

// Enregistrements jamais gardés dans une ligne. Les récents restent : la ligne qui les cite
// n'est peut-être pas encore enregistrée sur un autre appareil.
export function staleDrafts(files: { path: string; createdAt: string }[], lines: Line[], now: number): string[] {
  const old = files.filter((f) => now - Date.parse(f.createdAt) > 24 * 3600 * 1000);
  return orphanSounds(old.map((f) => f.path), lines);
}

// Fichier WAV mono 16 bits, lu aussi bien par un iPad que par une tablette Android.
export function encodeWav(samples: Float32Array, rate: number): ArrayBuffer {
  const count = Math.min(samples.length, MAX_SECONDS * rate);
  const buffer = new ArrayBuffer(44 + count * 2);
  const view = new DataView(buffer);
  const text = (at: number, value: string) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + count * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, count * 2, true);
  for (let i = 0; i < count; i++) {
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  }
  return buffer;
}

export type Published = { title: string; ordre?: boolean; steps: { label: string; image: string | null; sound: string }[] };

// base : seul préfixe d'adresse accepté (le stockage public de l'app).
export function readPublished(data: unknown, base: string): Published | null {
  const d = (data ?? {}) as { title?: unknown; ordre?: unknown; steps?: unknown };
  if (typeof d.title !== 'string' || !Array.isArray(d.steps)) return null;
  if (d.steps.length < 1 || d.steps.length > MAX_STEPS) return null;
  const own = (url: unknown): url is string => typeof url === 'string' && url.startsWith(base);
  const steps: Published['steps'] = [];
  for (const raw of d.steps) {
    const s = (raw ?? {}) as { label?: unknown; image?: unknown; sound?: unknown };
    if (typeof s.label !== 'string' || !s.label.trim() || !own(s.sound)) return null;
    steps.push({ label: s.label, image: own(s.image) ? s.image : null, sound: s.sound });
  }
  return { title: d.title, ...(d.ordre === true ? { ordre: true } : {}), steps };
}

// Au-delà, c'est sans doute un autre groupe qui a la tablette : on repart du début.
const PROGRESS_LIFE = 3600 * 1000;

// Nombre d'étapes déjà faites, repris après une mise en veille ou un rechargement.
export function readProgress(stored: string | null, version: string, count: number, now: number): number {
  try {
    const p = JSON.parse(stored ?? '') as { version?: unknown; done?: unknown; at?: unknown };
    if (p.version !== version || typeof p.done !== 'number' || typeof p.at !== 'number') return 0;
    if (now - p.at > PROGRESS_LIFE) return 0;
    return Math.max(0, Math.min(count, Math.floor(p.done)));
  } catch {
    return 0;
  }
}
