// Extension explicite : le fichier est aussi chargé tel quel par les tests Node.
import { BANKS, type BankId, arasaacUrl } from './banks.ts';

export const MAX_ROWS = 8;
export const MAX_COLS = 6;

export type Orientation = 'portrait' | 'paysage';
export type OrientationChoice = 'auto' | Orientation;

export const SPEEDS = [100, 75, 50] as const;
export type Speed = (typeof SPEEDS)[number];

// Zone imprimable d'une page A4 avec 10 mm de marge, en mm.
export const SHEET = {
  paysage: { width: 277, height: 188 },
  portrait: { width: 190, height: 275 },
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const PT_TO_MM = 0.353;

// Accepte aussi les tableaux mémorisés avec l'ancien choix « 3x4 ».
export function parseGrid(saved: { rows?: number; cols?: number; gridId?: string }) {
  const [oldRows, oldCols] = (saved.gridId ?? '').split('x').map(Number);
  return {
    rows: clamp(saved.rows ?? (oldRows || 3), 1, MAX_ROWS),
    cols: clamp(saved.cols ?? (oldCols || 4), 1, MAX_COLS),
  };
}

// Corps du mot imprimé : réduit pour que le plus long mot tienne dans la case (9 à 14 pt).
export function labelPt(cols: number, orientation: Orientation, longest: number): number {
  const cell = (SHEET[orientation].width - 2 * (cols - 1)) / cols - 4;
  // 0.55 : largeur moyenne d'un caractère gras, en proportion du corps.
  return clamp(Math.floor(cell / (Math.max(longest, 1) * 0.55 * PT_TO_MM)), 9, 14);
}

// Côté approximatif du pictogramme imprimé, en mm.
export function pictoMm(rows: number, cols: number, orientation: Orientation, longest = 8): number {
  const { width, height } = SHEET[orientation];
  const cellWidth = (width - 2 * (cols - 1)) / cols;
  // 31 mm : en-tête, pied de page, crédit et espacements.
  const cellHeight = (height - 31 - 2 * (rows - 1)) / rows;
  const label = labelPt(cols, orientation, longest) * PT_TO_MM * 1.2;
  return Math.round(Math.min(cellWidth - 3.5, cellHeight - 3.5 - label));
}

// Le paysage reste le choix par défaut : le portrait doit apporter au moins 10 %.
export function bestOrientation(rows: number, cols: number, longest = 8): Orientation {
  return pictoMm(rows, cols, 'portrait', longest) > pictoMm(rows, cols, 'paysage', longest) * 1.1
    ? 'portrait'
    : 'paysage';
}

export const COLORS = [
  { id: 'blanc', name: 'Autre', value: '#ffffff' },
  { id: 'jaune', name: 'Personne, pronom', value: '#fff3a3' },
  { id: 'vert', name: 'Action (verbe)', value: '#c9efc2' },
  { id: 'orange', name: 'Objet (nom)', value: '#ffd9ae' },
  { id: 'bleu', name: 'Description', value: '#c7e0ff' },
  { id: 'rose', name: 'Social', value: '#ffd0e4' },
];

type Choice = { image?: string | null; checked?: boolean };

export type Cell = Choice & {
  label: string;
  color: string;
  // Ce que la voix lit, quand ce n'est pas le mot écrit (« fisse » pour « fils »).
  speech?: string;
  // image undefined : pas encore cherché ; null : case sans pictogramme
  // kept : choix faits dans les autres banques, retrouvés si on y revient.
  kept?: Record<string, Choice>;
};

// Les tableaux mémorisés avant les banques notaient un numéro ARASAAC.
export function migrateCell({ pictoId, ...cell }: Cell & { pictoId?: number | null }): Cell {
  if (cell.image !== undefined || pictoId === undefined) return cell;
  return { ...cell, image: pictoId === null ? null : arasaacUrl(pictoId) };
}

export function switchBank(cells: Cell[], from: string, to: string): Cell[] {
  return cells.map((cell) => {
    const kept = { ...cell.kept, [from]: { image: cell.image, checked: cell.checked } };
    const back = kept[to];
    const image = cell.label ? back?.image : null;
    return { ...cell, image, checked: back?.checked ?? false, kept };
  });
}

export const TEMPLATES: Record<string, string> = {
  Consignes: 'je\nlire\nécrire\nécouter\ndécouper\ncoller\ncolorier\nentourer\naide\nfini\nencore\nstop',
  Récréation: 'je\nvouloir\njouer\ncourir\nballon\ncorde\nami\navec\noui\nnon\naide\nstop',
  Atelier: 'je\nvouloir\nprendre\ndonner\ncouper\ncoller\nciseaux\ncolle\npapier\nencore\naide\nfini',
};

// Une ligne = une case, dans l'ordre. Une ligne vide laisse la case vide.
// Les choix déjà faits pour un même mot sont conservés.
export function cellsFromList(list: string, previous: Cell[]): Cell[] {
  return list.replace(/\n+$/, '').split('\n').map((line) => {
    const label = line.trim();
    const known = label ? previous.find((c) => c.label === label) : undefined;
    return known ? { ...known } : { label, color: 'blanc', image: label ? undefined : null };
  });
}

export type Board = {
  title: string; list: string; cells: Cell[]; footer: string;
  rows: number; cols: number; orientation: OrientationChoice; bank: BankId; speed: Speed;
};

// Sert au tableau gardé dans le navigateur comme à ceux du compte : rien n'est repris sans contrôle.
export function readBoard(stored: unknown): Board {
  const s = (stored ?? {}) as Partial<Board> & { gridId?: string };
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  return {
    title: text(s.title),
    list: text(s.list),
    // Même ordre des champs que dans l'écran : la comparaison « enregistré ou non » en dépend.
    cells: Array.isArray(s.cells) ? s.cells.map(migrateCell) : [],
    footer: text(s.footer),
    ...parseGrid(s),
    orientation: s.orientation === 'portrait' || s.orientation === 'paysage' ? s.orientation : 'auto',
    bank: s.bank && s.bank in BANKS ? s.bank : 'arasaac',
    speed: SPEEDS.find((v) => v === s.speed) ?? 100,
  };
}
