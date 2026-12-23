import { supabase } from './supabase';
import { BankId, Found, normalizeWord, rankOwn, searchPictos } from './banks';

const BUCKET = 'picto-consignes';

export type OwnImage = { id: string; word: string; path: string; url: string; category: string | null };

export async function listImages(): Promise<OwnImage[]> {
  const { data, error } = await supabase.from('picto_images').select('id, word, path, category').order('word');
  if (error) throw error;
  return data.map((row) => ({ ...row, url: supabase.storage.from(BUCKET).getPublicUrl(row.path).data.publicUrl }));
}

// Recherche dans la banque choisie ; la banque Consignes n'est lue qu'une fois par remplissage.
export async function finder(bank: BankId): Promise<(word: string) => Promise<Found>> {
  if (bank !== 'consignes') return (word) => searchPictos(bank, word);
  const items = await listImages();
  return async (word) => rankOwn(word, items);
}

// La base ne renvoie à chacun que sa propre ligne : une ligne signifie « je suis admin ».
export async function isAdmin(): Promise<boolean> {
  const { data, error } = await supabase.from('picto_admins').select('user_id').limit(1);
  return !error && data.length > 0;
}

// Tout fichier devient un PNG de 700 px au plus, sur fond blanc (léger à l'impression).
async function toPng(file: File): Promise<Blob> {
  const source = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = source;
    await img.decode();
    const width = img.naturalWidth || 700;
    const height = img.naturalHeight || 700;
    // Un SVG est agrandi sans perte ; une petite photo n'est pas étirée.
    const scale = file.type === 'image/svg+xml' ? 700 / Math.max(width, height) : Math.min(1, 700 / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('conversion impossible'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(source);
  }
}

// Un mot déjà présent est remplacé. L'ancien fichier reste : des tableaux enregistrés le montrent encore.
export async function publishImage(file: File, word: string, category: string): Promise<void> {
  const key = normalizeWord(word);
  const path = `${key.replace(/[^a-z0-9]+/g, '-')}-${Date.now()}.png`;
  const upload = await supabase.storage.from(BUCKET).upload(path, await toPng(file), { contentType: 'image/png' });
  if (upload.error) throw upload.error;
  const { error } = await supabase.from('picto_images').upsert({ word: word.trim(), key, path, category: category.trim() || null }, { onConflict: 'key' });
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw error;
  }
}

export async function removeImage(image: OwnImage): Promise<void> {
  const { error } = await supabase.from('picto_images').delete().eq('id', image.id);
  if (error) throw error;
  await supabase.storage.from(BUCKET).remove([image.path]);
}
