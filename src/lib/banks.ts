export type BankId = 'consignes' | 'arasaac' | 'sclera' | 'mulberry';

export const BANKS: Record<BankId, { name: string; help: string; credit: string; symbolset?: number }> = {
  arasaac: {
    name: 'ARASAAC',
    help: 'En couleur, la plus fournie en français.',
    credit: 'Pictogrammes : Sergio Palao, ARASAAC (arasaac.org), propriété du Gouvernement d’Aragon, CC BY-NC-SA.',
  },
  sclera: {
    name: 'Sclera',
    help: 'Banque belge, surtout en noir et blanc, très contrastée. Des mots peuvent manquer.',
    credit: 'Pictogrammes : Sclera (www.sclera.be), CC BY-NC.',
    symbolset: 81,
  },
  mulberry: {
    name: 'Mulberry',
    help: 'Dessins en couleur, style sobre. Des mots peuvent manquer.',
    credit: 'Pictogrammes : Mulberry Symbols, Steve Lee, CC BY-SA 4.0.',
    symbolset: 13,
  },
  consignes: {
    name: 'Consignes PLAI',
    help: 'Images validées par les admins de l’app, pensées pour les consignes en maternelle.',
    credit: 'Pictogrammes : banque Consignes PLAI, Pôle territorial de Liège.',
  },
};

export type Found = { images: string[]; best: string | null };

type Label = { text: string; picto: { symbolset_id: number; image_url: string } };

export const arasaacUrl = (id: number) => `https://api.arasaac.org/api/pictograms/${id}?download=false`;

// Les libellés portent parfois un numéro de variante (« Couper 2 »).
const plain = (text: string) => text.toLowerCase().replace(/[\s_]*\d+$/, '').trim();

// Seul un libellé identique au mot est choisi d'office : « je » ne doit pas devenir « jeu ».
export function rankLabels(word: string, symbolset: number, labels: Label[]): Found {
  const wanted = plain(word);
  const own = labels.filter((l) => l.picto.symbolset_id === symbolset);
  const exact = own.filter((l) => plain(l.text) === wanted);
  const others = own.filter((l) => plain(l.text) !== wanted);
  const images = [...new Set([...exact, ...others].map((l) => l.picto.image_url))].slice(0, 12);
  return { images, best: exact[0]?.picto.image_url ?? null };
}

// ARASAAC répond 404 quand il n'y a aucun résultat.
async function searchArasaac(term: string): Promise<Found> {
  for (const mode of ['bestsearch', 'search']) {
    const res = await fetch(`https://api.arasaac.org/v1/pictograms/fr/${mode}/${encodeURIComponent(term)}`);
    if (res.status === 404) continue;
    if (!res.ok) throw new Error(`ARASAAC ${res.status}`);
    const data: { _id: number }[] = await res.json();
    if (data.length > 0) {
      const images = data.slice(0, 12).map((p) => arasaacUrl(p._id));
      return { images, best: images[0] };
    }
  }
  return { images: [], best: null };
}

// Accents, tirets et apostrophes ne comptent pas pour retrouver une image.
export const normalizeWord = (word: string) =>
  word.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[-_'’\s]+/g, ' ').trim();

// « 01-lave-toi-les-mains.png » devient « lave toi les mains » (macOS décompose les accents).
export const wordFromFile = (file: string) =>
  file.normalize('NFC').replace(/\.[^.]+$/, '').replace(/^\d+[-_\s]+/, '').replace(/[-_\s]+/g, ' ').trim().toLowerCase();

// Envoi groupé : « Catégorie__Nom de la carte.jpg » (la catégorie garde ses tirets).
export function parseFileName(file: string): { category: string; word: string } {
  const name = file.normalize('NFC');
  const cut = name.indexOf('__');
  return cut < 0
    ? { category: '', word: wordFromFile(name) }
    : { category: name.slice(0, cut).trim(), word: wordFromFile(name.slice(cut + 2)) };
}

// Banque Consignes : on la propose en entier, les plus proches d'abord.
export function rankOwn(word: string, items: { word: string; url: string }[]): Found {
  const wanted = normalizeWord(word);
  const score = (item: { word: string }) => {
    const key = normalizeWord(item.word);
    if (key === wanted) return 0;
    return ` ${key} `.includes(` ${wanted} `) ? 1 : 2;
  };
  const sorted = [...items].sort((a, b) => score(a) - score(b));
  return { images: sorted.map((i) => i.url), best: sorted[0] && score(sorted[0]) === 0 ? sorted[0].url : null };
}

export async function searchPictos(bank: Exclude<BankId, 'consignes'>, word: string): Promise<Found> {
  const term = word.trim().toLowerCase();
  const { symbolset } = BANKS[bank];
  if (symbolset === undefined) return searchArasaac(term);
  const query = new URLSearchParams({
    query: term, language: 'fra', language_iso_format: '639-3', symbolset: bank, limit: '50',
  });
  const res = await fetch(`https://globalsymbols.com/api/v1/labels/search?${query}`);
  if (!res.ok) throw new Error(`Global Symbols ${res.status}`);
  return rankLabels(term, symbolset, await res.json());
}

// Catégorie absente : le champ est omis, l'envoi garde celle déjà enregistrée.
export const imageRow = (word: string, key: string, path: string, category: string) => ({
  word: word.trim(), key, path, ...(category.trim() && { category: category.trim() }),
});
