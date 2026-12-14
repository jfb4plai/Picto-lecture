import { supabase } from './supabase';
import { Board } from './tla';

export type SavedBoard = { id: string; title: string; data: unknown; updated_at: string };

export async function listBoards(): Promise<SavedBoard[]> {
  const { data, error } = await supabase.from('picto_tableaux')
    .select('id, title, data, updated_at').order('updated_at', { ascending: false });
  if (error) throw error;
  return data;
}

// Met à jour le tableau ouvert ; sinon (ou s'il a été supprimé ailleurs) en crée un.
export async function saveBoard(id: string | null, board: Board): Promise<string> {
  const row = { title: board.title.trim(), data: board, updated_at: new Date().toISOString() };
  if (id) {
    const { data, error } = await supabase.from('picto_tableaux').update(row).eq('id', id).select('id').maybeSingle();
    if (error) throw error;
    if (data) return data.id;
  }
  const { data, error } = await supabase.from('picto_tableaux').insert(row).select('id').single();
  if (error) throw error;
  return data.id;
}

export async function removeBoard(id: string): Promise<void> {
  const { error } = await supabase.from('picto_tableaux').delete().eq('id', id);
  if (error) throw error;
}
