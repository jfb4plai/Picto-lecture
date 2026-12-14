import { useEffect, useState } from 'react';
import { Board, readBoard } from '../lib/tla';
import { SavedBoard, listBoards, removeBoard, saveBoard } from '../lib/tableaux';

// Quel tableau du compte est ouvert, et dans quel état il a été enregistré.
const OPEN_KEY = 'picto-tla-ouvert';
const loadOpen = (): { id: string | null; snapshot: string } => {
  try {
    return { id: null, snapshot: '', ...JSON.parse(localStorage.getItem(OPEN_KEY) ?? '{}') };
  } catch {
    return { id: null, snapshot: '' };
  }
};

type Props = { board: Board; busy: boolean; onOpen: (board: Board) => void };

export const MyBoards = ({ board, busy, onOpen }: Props) => {
  const [open, setOpen] = useState(loadOpen);
  const [boards, setBoards] = useState<SavedBoard[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const snapshot = JSON.stringify(board);
  const empty = !board.title && !board.list && board.cells.length === 0;
  const unsaved = !empty && snapshot !== open.snapshot;

  const remember = (next: { id: string | null; snapshot: string }) => {
    setOpen(next);
    localStorage.setItem(OPEN_KEY, JSON.stringify(next));
  };

  const refresh = () => listBoards().then(setBoards)
    .catch(() => setMessage('Vos tableaux enregistrés ne sont pas accessibles pour le moment.'));

  useEffect(() => { refresh(); }, []);

  const save = async (asCopy: boolean) => {
    if (!board.title.trim()) return setMessage('Donnez d’abord un titre au tableau (champ « Titre du tableau »).');
    setSaving(true);
    setMessage('');
    try {
      const id = await saveBoard(asCopy ? null : open.id, board);
      remember({ id, snapshot });
      setMessage(`« ${board.title.trim()} » est enregistré dans votre compte.`);
      await refresh();
    } catch {
      setMessage('Enregistrement impossible. Vérifiez la connexion, puis réessayez.');
    }
    setSaving(false);
  };

  const mayReplace = () => !unsaved || confirm('Le tableau affiché a des changements non enregistrés. Continuer sans les garder ?');

  const show = (saved: SavedBoard) => {
    if (!mayReplace()) return;
    const next = readBoard(saved.data);
    onOpen(next);
    remember({ id: saved.id, snapshot: JSON.stringify(next) });
    setMessage('');
  };

  const startNew = () => {
    if (!mayReplace()) return;
    const next = readBoard({});
    onOpen(next);
    remember({ id: null, snapshot: JSON.stringify(next) });
    setMessage('');
  };

  const remove = async (saved: SavedBoard) => {
    if (!confirm(`Supprimer « ${saved.title} » de votre compte ?`)) return;
    try {
      await removeBoard(saved.id);
      if (saved.id === open.id) remember({ id: null, snapshot: '' });
      await refresh();
    } catch {
      setMessage('Suppression impossible. Réessayez.');
    }
  };

  return (
    <div className="plai-card space-y-3">
      <div className="flex flex-wrap gap-2 items-center">
        <button type="button" className="plai-btn" disabled={saving || busy || empty} onClick={() => save(false)}>
          {saving ? 'Enregistrement...' : 'Enregistrer'}
        </button>
        {open.id && (
          <button type="button" className="plai-btn-ghost" disabled={saving || busy} onClick={() => save(true)}>
            Enregistrer une copie
          </button>
        )}
        <button type="button" className="plai-btn-ghost" disabled={busy} onClick={startNew}>Nouveau tableau</button>
        {unsaved && <span>Changements non enregistrés.</span>}
      </div>
      <p className="tla-help">
        Le tableau est rangé dans votre compte sous son titre : vous le retrouvez sur tout appareil, tablette comprise.
        N’y écrivez pas de nom d’élève.
      </p>
      {message && <p role="status">{message}</p>}
      <details>
        <summary className="font-semibold cursor-pointer">Mes tableaux ({boards.length})</summary>
        {boards.length === 0 && <p className="tla-help">Aucun tableau enregistré.</p>}
        <ul className="mt-2 space-y-2">
          {boards.map((saved) => (
            <li key={saved.id} className="flex flex-wrap items-center gap-2 border rounded p-2">
              <span className="flex-1">
                <strong>{saved.title}</strong>
                {saved.id === open.id && ' (ouvert)'}
                <span className="tla-help block">Modifié le {new Date(saved.updated_at).toLocaleDateString('fr-BE')}</span>
              </span>
              <button type="button" className="plai-btn" disabled={busy} onClick={() => show(saved)}
                aria-label={`Ouvrir ${saved.title}`}>Ouvrir</button>
              <button type="button" className="plai-btn-ghost" onClick={() => remove(saved)}
                aria-label={`Supprimer ${saved.title}`}>Supprimer</button>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
};
