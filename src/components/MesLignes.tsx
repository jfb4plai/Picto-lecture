import { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { Line, printBlocker, readLine } from '../lib/ligne';
import { soundPaths } from '../lib/lecteur';
import { SavedLine, listLines, removeLine, saveLine } from '../lib/lignes';
import { sweepDrafts, sweepSounds, unpublish } from '../lib/publications';
import { Cards, LecteurEleves } from './LecteurEleves';

// Quelle ligne du compte est ouverte, et dans quel état elle a été enregistrée.
const OPEN_KEY = 'picto-ligne-ouverte';
const loadOpen = (): { id: string | null; snapshot: string } => {
  try {
    return { id: null, snapshot: '', ...JSON.parse(localStorage.getItem(OPEN_KEY) ?? '{}') };
  } catch {
    return { id: null, snapshot: '' };
  }
};

type Props = {
  line: Line;
  onOpen: (line: Line) => void;
  onChange: (update: (line: Line) => Line) => void;
  onPrintCards: (cards: Cards) => void;
  // Verrou posé par le lecteur pendant un enregistrement ou une publication.
  locked: boolean;
  onLock: (locked: boolean) => void;
};

export const MesLignes = ({ line, onOpen, onChange, onPrintCards, locked, onLock }: Props) => {
  const [open, setOpen] = useState(loadOpen);
  const [lines, setLines] = useState<SavedLine[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const blocker = printBlocker(line.steps);
  const snapshot = JSON.stringify(line);
  const empty = !line.title && !line.footer && line.steps.length === 0;
  const unsaved = !empty && snapshot !== open.snapshot;

  const remember = (next: { id: string | null; snapshot: string }) => {
    setOpen(next);
    localStorage.setItem(OPEN_KEY, JSON.stringify(next));
  };

  const refresh = () => listLines().then(setLines)
    .catch(() => setMessage('Vos lignes enregistrées ne sont pas accessibles pour le moment.'));

  useEffect(() => { refresh(); }, []);

  // Renvoie l'identifiant de la ligne enregistrée, ou null.
  const save = async (asCopy: boolean): Promise<string | null> => {
    if (!line.title.trim()) {
      setMessage('Donnez d’abord un titre à la ligne (champ « Titre »).');
      return null;
    }
    let saved: string | null = null;
    // Enregistrements cités par la version précédente : à retirer s'ils ne servent plus.
    const before = asCopy ? undefined : lines.find((l) => l.id === open.id);
    setSaving(true);
    setMessage('');
    try {
      const id = await saveLine(asCopy ? null : open.id, line);
      remember({ id, snapshot });
      saved = id;
      setMessage(`« ${line.title.trim()} » est enregistrée dans votre compte.`);
      if (before) sweepSounds(soundPaths(readLine(before.data)), [line]);
      sweepDrafts([line]);
      await refresh();
    } catch {
      setMessage('Enregistrement impossible. Vérifiez la connexion, puis réessayez.');
    }
    setSaving(false);
    return saved;
  };

  const mayReplace = () => !unsaved || confirm('La ligne affichée a des changements non enregistrés. Continuer sans les garder ?');

  const show = (saved: SavedLine) => {
    if (!mayReplace()) return;
    const next = readLine(saved.data);
    onOpen(next);
    remember({ id: saved.id, snapshot: JSON.stringify(next) });
    setMessage('');
  };

  const startNew = () => {
    if (!mayReplace()) return;
    const next = readLine({});
    onOpen(next);
    remember({ id: null, snapshot: JSON.stringify(next) });
    setMessage('');
  };

  const remove = async (saved: SavedLine) => {
    if (!confirm(`Supprimer « ${saved.title} » de votre compte ?`)) return;
    try {
      // La publication et ses sons d'abord : sinon ils resteraient en ligne.
      await unpublish(saved.id);
      await removeLine(saved.id);
      sweepSounds(soundPaths(readLine(saved.data)), [line]);
      if (saved.id === open.id) remember({ id: null, snapshot: '' });
      await refresh();
    } catch {
      setMessage('Suppression impossible. Réessayez.');
    }
  };

  return (
    <>
    <div className="plai-card space-y-3">
      <div className="flex flex-wrap gap-2 items-center">
        <button type="button" className="plai-btn" disabled={saving || locked || empty} onClick={() => save(false)}>
          {saving ? 'Enregistrement...' : 'Enregistrer'}
        </button>
        {open.id && (
          <button type="button" className="plai-btn-ghost" disabled={saving || locked} onClick={() => save(true)}>
            Enregistrer une copie
          </button>
        )}
        <button type="button" className="plai-btn-ghost" disabled={saving || locked} onClick={startNew}>Nouvelle ligne</button>
        <button type="button" className="plai-btn flex items-center gap-2" disabled={blocker !== null}
          onClick={() => window.print()}>
          <Printer className="w-4 h-4" /> Imprimer
        </button>
        {unsaved && <span>Changements non enregistrés.</span>}
      </div>
      {blocker && !empty && <p className="tla-help">Pour imprimer : {blocker}</p>}
      <p className="tla-help">
        La ligne est rangée dans votre compte sous son titre : vous la retrouvez sur tout appareil.
        N’y écrivez pas de nom d’élève. Le format d’impression (bande ou cartes) se choisit en bas de page.
      </p>
      {message && <p role="status">{message}</p>}
      <details>
        <summary className="font-semibold cursor-pointer">Mes lignes ({lines.length})</summary>
        {lines.length === 0 && <p className="tla-help">Aucune ligne enregistrée.</p>}
        <ul className="mt-2 space-y-2">
          {lines.map((saved) => (
            <li key={saved.id} className="flex flex-wrap items-center gap-2 border rounded p-2">
              <span className="flex-1">
                <strong>{saved.title}</strong>
                {saved.id === open.id && ' (ouverte)'}
                <span className="tla-help block">Modifiée le {new Date(saved.updated_at).toLocaleDateString('fr-BE')}</span>
              </span>
              <button type="button" className="plai-btn" disabled={saving || locked} onClick={() => show(saved)}
                aria-label={`Ouvrir ${saved.title}`}>Ouvrir</button>
              <button type="button" className="plai-btn-ghost" disabled={saving || locked} onClick={() => remove(saved)}
                aria-label={`Supprimer ${saved.title}`}>Supprimer</button>
            </li>
          ))}
        </ul>
      </details>
    </div>
    <LecteurEleves line={line} lineId={open.id} onChange={onChange} save={() => save(false)} onPrintCards={onPrintCards} onLock={onLock} />
    </>
  );
};
