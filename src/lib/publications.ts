import { supabase } from './supabase';
import { Line, readLine } from './ligne';
import { listLines } from './lignes';
import { Published, fingerprint, makeCode, publishBlocker, readPublished, usableVoice, orphanSounds, staleDrafts } from './lecteur';
import { fetchVoice } from './voice';

const SOUNDS = 'picto-sons';
const PUBLIC_BASE = `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/`;

export type Publication = { code: string; source: string; data: Published; files: string[] };

export const soundUrl = (path: string): string => supabase.storage.from(SOUNDS).getPublicUrl(path).data.publicUrl;

// Chaque compte écrit dans son propre dossier.
async function userId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Session expirée : reconnectez-vous.');
  return data.session.user.id;
}

async function upload(path: string, body: Blob): Promise<void> {
  const { error } = await supabase.storage.from(SOUNDS).upload(path, body, { contentType: body.type });
  if (error) throw new Error('L’envoi du son a échoué.');
}

export async function uploadVoice(wav: ArrayBuffer): Promise<string> {
  const path = `${await userId()}/brouillon/${crypto.randomUUID()}.wav`;
  await upload(path, new Blob([wav], { type: 'audio/wav' }));
  return path;
}

export async function removeSounds(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from(SOUNDS).remove(paths);
  if (error) throw error;
}

// Retire les enregistrements que plus aucune ligne ne cite. Un échec est sans conséquence pour l'utilisateur.
export async function sweepSounds(candidates: string[], screen: Line[] = []): Promise<void> {
  if (candidates.length === 0) return;
  try {
    const saved = (await listLines()).map((l) => readLine(l.data));
    await removeSounds(orphanSounds(candidates, [...saved, ...screen]));
  } catch {
    // Le fichier reste dans le stockage.
  }
}

// Voix enregistrées puis abandonnées sans que la ligne soit enregistrée : elles ne restent pas en ligne.
export async function sweepDrafts(screen: Line[]): Promise<void> {
  try {
    const folder = `${await userId()}/brouillon`;
    const { data, error } = await supabase.storage.from(SOUNDS).list(folder, { limit: 1000 });
    if (error) return;
    const saved = (await listLines()).map((l) => readLine(l.data));
    const files = data.map((f) => ({ path: `${folder}/${f.name}`, createdAt: f.created_at ?? '' }));
    await removeSounds(staleDrafts(files, [...saved, ...screen], Date.now()));
  } catch {
    // Nouvel essai au prochain enregistrement.
  }
}

export async function getPublication(ligneId: string): Promise<Publication | null> {
  const { data, error } = await supabase.from('picto_publications')
    .select('code, source, data, files').eq('ligne_id', ligneId).maybeSingle();
  if (error) throw error;
  return data;
}

async function recording(path: string): Promise<Blob> {
  const { data, error } = await supabase.storage.from(SOUNDS).download(path);
  if (error) throw new Error('Un de vos enregistrements est introuvable : refaites-le.');
  return new Blob([data], { type: 'audio/wav' });
}

export async function publish(ligneId: string, line: Line): Promise<Publication> {
  const blocker = publishBlocker(line);
  if (blocker) throw new Error(blocker);

  // Tous les sons d'abord : si la voix ne répond pas, rien n'est modifié.
  const sounds: Blob[] = [];
  for (const step of line.steps) {
    const voice = usableVoice(step);
    sounds.push(voice
      ? await recording(voice)
      : new Blob([await fetchVoice(step.label.trim(), 100)], { type: 'audio/mpeg' }));
  }

  const previous = await getPublication(ligneId).catch(() => {
    throw new Error('La base ne répond pas. Réessayez.');
  });
  const code = previous?.code ?? makeCode();
  const folder = `${await userId()}/publie/${code}`;
  const files: string[] = [];
  try {
    for (const sound of sounds) {
      const path = `${folder}/${crypto.randomUUID()}.${sound.type === 'audio/wav' ? 'wav' : 'mp3'}`;
      await upload(path, sound);
      files.push(path);
    }
    const publication: Publication = {
      code,
      source: fingerprint(line),
      data: {
        title: line.title.trim(),
        ...(line.ordre ? { ordre: true } : {}),
        steps: line.steps.map((s, i) => ({ label: s.label.trim(), image: s.image, sound: soundUrl(files[i]) })),
      },
      files,
    };
    const { error } = await supabase.from('picto_publications').upsert(
      { ...publication, ligne_id: ligneId, published_at: new Date().toISOString() }, { onConflict: 'ligne_id' });
    if (error) throw new Error('La base n’a pas accepté la publication. Réessayez.');
    // La nouvelle version est en place : les anciens sons peuvent partir.
    await removeSounds(previous?.files ?? []).catch(() => {});
    return publication;
  } catch (error) {
    await removeSounds(files).catch(() => {});
    throw error;
  }
}

// Les fichiers d'abord : en cas d'échec, la publication reste visible et on peut recommencer.
export async function unpublish(ligneId: string): Promise<void> {
  const publication = await getPublication(ligneId);
  if (!publication) return;
  await removeSounds(publication.files);
  const { error } = await supabase.from('picto_publications').delete().eq('ligne_id', ligneId);
  if (error) throw error;
}

// Sans compte : seule la copie du code demandé est rendue.
export async function readByCode(code: string): Promise<Published | null> {
  const { data, error } = await supabase.rpc('picto_lire', { p_code: code });
  if (error) throw error;
  return readPublished(data, PUBLIC_BASE);
}
