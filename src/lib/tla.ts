export const GRIDS = [
  { id: '3x4', rows: 3, cols: 4 },
  { id: '4x5', rows: 4, cols: 5 },
  { id: '4x6', rows: 4, cols: 6 },
];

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
