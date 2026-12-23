import { supabase } from './supabase';
import type { Line } from './ligne';

export type SavedLine = { id: string; title: string; data: unknown; updated_at: string };

export async function listLines(): Promise<SavedLine[]> {
  const { data, error } = await supabase.from('picto_lignes')
    .select('id, title, data, updated_at').order('updated_at', { ascending: false });
  if (error) throw error;
  return data;
}

// Met à jour la ligne ouverte ; sinon (ou si elle a été supprimée ailleurs) en crée une.
export async function saveLine(id: string | null, line: Line): Promise<string> {
  const row = { title: line.title.trim(), data: line, updated_at: new Date().toISOString() };
  if (id) {
    const { data, error } = await supabase.from('picto_lignes').update(row).eq('id', id).select('id').maybeSingle();
    if (error) throw error;
    if (data) return data.id;
  }
  const { data, error } = await supabase.from('picto_lignes').insert(row).select('id').single();
  if (error) throw error;
  return data.id;
}

export async function removeLine(id: string): Promise<void> {
  const { error } = await supabase.from('picto_lignes').delete().eq('id', id);
  if (error) throw error;
}
