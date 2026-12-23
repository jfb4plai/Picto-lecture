// Extension explicite : le fichier est aussi chargé tel quel par les tests Node.
import { normalizeWord } from './banks.ts';

export const MAX_STEPS = 15;
export const PER_ROW = 5;
export const MAX_LABEL = 60;
export const MAX_TITLE = 120;
export const MAX_FOOTER = 150;

export type Format = 'bande' | 'cartes';
// name : nom de la carte dans la banque ; label : les mots de l'enseignant.
// voice : enregistrement de l'enseignant ; absent tant qu'il n'y en a pas.
export type Voice = { path: string; label: string };
export type Step = { name: string; label: string; image: string | null; checked: boolean; voice?: Voice };
// ordre : l'élève valide chaque étape par « Fait » ; absent quand la lecture est libre.
export type Line = { title: string; steps: Step[]; footer: string; format: Format; ordre?: boolean };

export const TEMPLATES: Record<string, string[]> = {
  'Arrivée': ['dire bonjour', 'ranger le manteau', 'ranger le cartable', 'mettre les chaussons', 'se laver les mains'],
  'Atelier autonome': ['je prends mon plateau ou ma boîte', 'je regarde le modèle', 'je fais mon travail', 'je vérifie', 'je range le matériel'],
  'Maintenant / ensuite': ['', ''],
  'Vide': [],
};

export function readLine(stored: unknown): Line {
  const s = (stored ?? {}) as Partial<Line>;
  const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');
  return {
    title: text(s.title, MAX_TITLE),
    // Même ordre des champs qu'à l'écran : la comparaison « enregistré ou non » en dépend.
    steps: (Array.isArray(s.steps) ? s.steps : []).slice(0, MAX_STEPS).map((raw) => {
      const step = (raw ?? {}) as Partial<Step>;
      return {
        name: text(step.name, 80),
        label: text(step.label, MAX_LABEL),
        image: typeof step.image === 'string' ? step.image : null,
        checked: step.checked === true,
        ...(typeof step.voice?.path === 'string' && typeof step.voice.label === 'string'
          ? { voice: { path: step.voice.path, label: step.voice.label } }
          : {}),
      };
    }),
    footer: text(s.footer, MAX_FOOTER),
    format: s.format === 'cartes' ? 'cartes' : 'bande',
    ...(s.ordre === true ? { ordre: true } : {}),
  };
}

// Mesures en mm sur une page A4 paysage de 277 × 188 (marge de 10 mm).
export function layout(count: number, format: Format) {
  // Cartes mobiles : la case « Fini » occupe une place de plus.
  const perRow = Math.min(PER_ROW, Math.max(1, format === 'cartes' ? count + 1 : count));
  const side = Math.min(90, Math.floor((277 - (perRow - 1) * 10) / perRow)); // flèche 8 mm + 2 mm
  const row = side + 12 + 4; // mot, puis espace entre rangées
  return {
    perRow,
    side,
    rowsPerPage: Math.max(1, Math.floor((157 + 4) / row)), // 31 mm d'en-tête et de pied
    cardRowsPerPage: Math.max(1, Math.floor((188 + 4) / row)),
  };
}

export const chunk = <T>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

export function moveStep(steps: Step[], from: number, delta: -1 | 1): Step[] {
  const to = from + delta;
  if (to < 0 || to >= steps.length) return steps;
  const next = [...steps];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

export function fromTemplate(names: string[], images: { word: string; url: string }[]): Step[] {
  return names.map((name) => {
    const found = name ? images.find((i) => normalizeWord(i.word) === normalizeWord(name)) : undefined;
    return { name, label: name, image: found?.url ?? null, checked: false };
  });
}

// Sans case désignée, la première case encore vide est remplie ; sinon une étape est ajoutée.
export function placeImage(steps: Step[], image: { word: string; url: string }, target: number | null): Step[] {
  const at = target ?? steps.findIndex((s) => !s.image && !s.name);
  const old = steps[at];
  if (!old) {
    if (steps.length >= MAX_STEPS) return steps;
    return [...steps, { name: image.word, label: image.word, image: image.url, checked: false }];
  }
  // Un mot confirmé est celui de l'enseignant ; un mot prérempli suit la carte.
  const label = old.checked && old.label ? old.label : image.word;
  return steps.map((s, i) => (i === at ? { ...s, name: image.word, label, image: image.url, checked: s.checked && !!s.label } : s));
}

// Une ligne ne s'imprime que relue : chaque mot écrit ou confirmé par l'enseignant.
export function printBlocker(steps: Step[]): string | null {
  if (steps.length < 2) return 'Il faut au moins 2 étapes.';
  return steps.every((s) => s.checked) ? null : 'Confirmez d’abord les mots marqués « à vérifier ».';
}

// Dessins de l'ancienne série, incohérents à côté des photos. Ils restent dans la banque pour les tableaux TLA.
const DESSINS = ['recreation (dessin)', 'va aux toilettes', 'viens au coin regroupement',
  'viens a l atelier', 'viens a l atelier colorier'];

export const lineImages = <T extends { word: string }>(images: T[]): T[] =>
  images.filter((i) => !DESSINS.includes(normalizeWord(i.word)));
