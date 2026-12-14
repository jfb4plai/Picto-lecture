export const MAX_ROWS = 8;
export const MAX_COLS = 6;

export type Orientation = 'portrait' | 'paysage';
export type OrientationChoice = 'auto' | Orientation;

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

export type Cell = {
  label: string;
  color: string;
  // undefined : pas encore cherché ; null : case sans pictogramme
  pictoId?: number | null;
  checked?: boolean;
};

export const TEMPLATES: Record<string, string> = {
  Consignes: 'je\nlire\nécrire\nécouter\ndécouper\ncoller\ncolorier\nentourer\naide\nfini\nencore\nstop',
  Récréation: 'je\nvouloir\njouer\ncourir\nballon\ncorde\nami\navec\noui\nnon\naide\nstop',
  Atelier: 'je\nvouloir\nprendre\ndonner\ncouper\ncoller\nciseaux\ncolle\npapier\nencore\naide\nfini',
};

export const pictoUrl = (id: number) =>
  `https://api.arasaac.org/api/pictograms/${id}?download=false`;

// ARASAAC répond 404 quand il n'y a aucun résultat.
export async function searchPictos(word: string): Promise<number[]> {
  const term = encodeURIComponent(word.trim().toLowerCase());
  for (const mode of ['bestsearch', 'search']) {
    const res = await fetch(`https://api.arasaac.org/v1/pictograms/fr/${mode}/${term}`);
    if (res.status === 404) continue;
    if (!res.ok) throw new Error(`ARASAAC ${res.status}`);
    const data: { _id: number }[] = await res.json();
    if (data.length > 0) return data.slice(0, 12).map((p) => p._id);
  }
  return [];
}

// Une ligne = une case, dans l'ordre. Une ligne vide laisse la case vide.
// Les choix déjà faits pour un même mot sont conservés.
export function cellsFromList(list: string, previous: Cell[]): Cell[] {
  return list.replace(/\n+$/, '').split('\n').map((line) => {
    const label = line.trim();
    const known = label ? previous.find((c) => c.label === label) : undefined;
    return known ? { ...known } : { label, color: 'blanc', pictoId: label ? undefined : null };
  });
}
