import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, Search, X } from 'lucide-react';
import { Cell, COLORS, GRIDS, TEMPLATES, cellsFromList, pictoUrl, searchPictos } from '../lib/tla';

const STORAGE_KEY = 'picto-tla';

type Saved = { title: string; gridId: string; list: string; cells: Cell[]; footer: string };

const load = (): Saved => {
  const empty = { title: '', gridId: '3x4', list: '', cells: [], footer: '' };
  try {
    return { ...empty, ...JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') };
  } catch {
    return empty;
  }
};

// Date locale au format du champ date (AAAA-MM-JJ).
const today = () => new Date().toLocaleDateString('sv-SE');

const colorOf = (id: string) => COLORS.find((c) => c.id === id)?.value ?? '#ffffff';

export const TlaBuilder = () => {
  const [saved] = useState(load);
  const [title, setTitle] = useState(saved.title);
  const [gridId, setGridId] = useState(saved.gridId);
  const [list, setList] = useState(saved.list);
  const [cells, setCells] = useState<Cell[]>(saved.cells);
  const [selected, setSelected] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<number[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [footer, setFooter] = useState(saved.footer);
  // Non mémorisée : chaque nouvelle visite repart de la date du jour.
  const [date, setDate] = useState(today);

  const grid = GRIDS.find((g) => g.id === gridId) ?? GRIDS[0];
  const size = grid.rows * grid.cols;
  const visible: Cell[] = Array.from(
    { length: size },
    (_, i) => cells[i] ?? { label: '', color: 'blanc', pictoId: null },
  );
  const toCheck = visible.filter((c) => c.label && !c.checked).length;
  const overflow = Math.max(0, cells.length - size);
  const current = selected === null ? null : visible[selected];

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ title, gridId, list, cells, footer }));
  }, [title, gridId, list, cells, footer]);

  const patch = (index: number, change: Partial<Cell>) =>
    setCells((previous) =>
      Array.from(
        { length: Math.max(previous.length, index + 1) },
        (_, i): Cell => {
          const cell = previous[i] ?? { label: '', color: 'blanc', pictoId: null };
          return i === index ? { ...cell, ...change } : cell;
        },
      ),
    );

  const build = async () => {
    setBusy(true);
    setMessage('');
    setSelected(null);
    const next = cellsFromList(list, cells);
    let failed = false;
    await Promise.all(
      next.map(async (cell) => {
        if (!cell.label || cell.pictoId !== undefined) return;
        try {
          cell.pictoId = (await searchPictos(cell.label))[0] ?? null;
        } catch {
          failed = true;
        }
      }),
    );
    setCells(next);
    if (failed) setMessage('ARASAAC ne répond pas pour certains mots. Relancez « Remplir la grille ».');
    setBusy(false);
  };

  const search = async (word: string) => {
    setResults([]);
    setMessage('');
    if (!word.trim()) return;
    try {
      const ids = await searchPictos(word);
      setResults(ids);
      if (ids.length === 0) setMessage('Aucun pictogramme. Essayez un synonyme ou l’infinitif.');
    } catch {
      setMessage('ARASAAC ne répond pas. Réessayez.');
    }
  };

  const open = (index: number) => {
    setSelected(index);
    setQuery(visible[index].label);
    search(visible[index].label);
  };

  const sheetCells = (onClick?: (i: number) => void) =>
    visible.map((cell, i) => {
      const Tag = onClick ? 'button' : 'div';
      return (
        <Tag
          key={i}
          className={`tla-cell${onClick && selected === i ? ' tla-selected' : ''}`}
          style={{ background: colorOf(cell.color) }}
          {...(onClick && {
            type: 'button' as const,
            onClick: () => onClick(i),
            'aria-label': `Case ${i + 1} : ${cell.label || 'vide'}`,
          })}
        >
          {cell.pictoId ? <img src={pictoUrl(cell.pictoId)} alt="" /> : <span className="tla-noimg" />}
          <span className="tla-label">{cell.label}</span>
          {onClick && cell.label && !cell.checked && <span className="tla-flag">à vérifier</span>}
        </Tag>
      );
    });

  const gridStyle = {
    gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${grid.rows}, minmax(0, 1fr))`,
  };

  return (
    <div className="space-y-4">
      <div className="plai-card space-y-4">
        <h2 className="font-semibold text-xl">Tableau de langage assisté</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-4">
            <div>
              <label className="plai-label" htmlFor="tla-title">Titre du tableau</label>
              <input id="tla-title" className="plai-input" value={title}
                onChange={(e) => setTitle(e.target.value)} placeholder="Atelier cuisine du mardi" />
              <p className="tla-help">Imprimé en haut de la page.</p>
            </div>
            <div>
              <label className="plai-label" htmlFor="tla-grid">Grille (lignes × colonnes)</label>
              <select id="tla-grid" className="plai-input" value={gridId}
                onChange={(e) => { setGridId(e.target.value); setSelected(null); }}>
                {GRIDS.map((g) => (
                  <option key={g.id} value={g.id}>{`${g.rows} × ${g.cols} (${g.rows * g.cols} cases)`}</option>
                ))}
              </select>
              <p className="tla-help">Moins de cases : pictogrammes plus grands.</p>
            </div>
            <div>
              <span className="plai-label">Partir d’un modèle</span>
              <div className="flex flex-wrap gap-2">
                {Object.entries(TEMPLATES).map(([name, words]) => (
                  <button key={name} type="button" className="plai-btn-ghost"
                    onClick={() => {
                      if (list.trim() && !confirm('Remplacer votre liste de mots ?')) return;
                      setList(words);
                    }}>
                    {name}
                  </button>
                ))}
              </div>
              <p className="tla-help">Remplace la liste. Adaptez-la ensuite à votre classe.</p>
            </div>
          </div>
          <div>
            <label className="plai-label" htmlFor="tla-list">Mots, un par ligne</label>
            <textarea id="tla-list" className="plai-input" rows={10} value={list}
              onChange={(e) => setList(e.target.value)} placeholder={'je\nvouloir\ncouper\npomme'} />
            <p className="tla-help">
              L’ordre des lignes fixe la place des cases, de gauche à droite. Une ligne vide laisse une case vide.
              Écrivez les verbes à l’infinitif.
            </p>
          </div>
        </div>
        <button type="button" className="plai-btn" onClick={build} disabled={busy || !list.trim()}>
          {busy ? 'Recherche des pictogrammes...' : 'Remplir la grille'}
        </button>
        {overflow > 0 && (
          <p className="plai-error">{overflow} ligne(s) dépassent la grille et ne seront pas imprimées.</p>
        )}
        {message && <p className="plai-error" role="alert">{message}</p>}
      </div>

      {cells.length > 0 && (
        <div className="plai-card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>
              Cliquez sur une case pour choisir le pictogramme et la couleur.
              {toCheck > 0 && <strong> {toCheck} case(s) à vérifier.</strong>}
            </p>
            <button type="button" className="plai-btn flex items-center gap-2" onClick={() => window.print()}>
              <Printer className="w-4 h-4" /> Imprimer ou enregistrer en PDF
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="plai-label" htmlFor="tla-footer">Texte en pied de page</label>
              <input id="tla-footer" className="plai-input" value={footer} maxLength={150}
                onChange={(e) => setFooter(e.target.value)} placeholder="Classe de M2, atelier cuisine" />
              <p className="tla-help">Imprimé en bas de la page. N’écrivez pas de nom d’élève.</p>
            </div>
            <div>
              <label className="plai-label" htmlFor="tla-date">Date</label>
              <input id="tla-date" type="date" className="plai-input" value={date}
                onChange={(e) => setDate(e.target.value)} />
              <p className="tla-help">Date du jour par défaut. Effacez-la pour ne rien imprimer.</p>
            </div>
          </div>
          <div className="tla-grid tla-screen" style={gridStyle}>{sheetCells(open)}</div>

          {current && selected !== null && (
            <div className="border rounded-lg p-4 space-y-3" style={{ borderColor: 'var(--accent-dark)' }}>
              <div className="flex justify-between items-center">
                <strong>Case {selected + 1}</strong>
                <button type="button" aria-label="Fermer" onClick={() => setSelected(null)}>
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div>
                <label className="plai-label" htmlFor="tla-cell-label">Mot écrit dans la case</label>
                <input id="tla-cell-label" className="plai-input" value={current.label} placeholder="couper"
                  onChange={(e) => patch(selected, { label: e.target.value })} />
                <p className="tla-help">Votre formulation. Le pictogramme ne change pas.</p>
              </div>
              <div>
                <label className="plai-label" htmlFor="tla-search">Chercher un autre pictogramme</label>
                <div className="flex gap-2">
                  <input id="tla-search" className="plai-input" value={query} placeholder="ciseaux"
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && search(query)} />
                  <button type="button" className="plai-btn" aria-label="Chercher" onClick={() => search(query)}>
                    <Search className="w-4 h-4" />
                  </button>
                </div>
                <p className="tla-help">Recherche en français dans ARASAAC. Cliquez sur une image pour la retenir.</p>
                <div className="flex flex-wrap gap-2">
                  {results.map((id) => (
                    <button key={id} type="button" className="border rounded p-1"
                      aria-label={`Choisir le pictogramme ${id}`}
                      onClick={() => patch(selected, { pictoId: id, checked: true })}>
                      <img src={pictoUrl(id)} alt="" className="w-16 h-16" />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="plai-label">Couleur de la case</span>
                <div className="flex flex-wrap gap-2">
                  {COLORS.map((c) => (
                    <button key={c.id} type="button" className="border rounded px-3 py-1"
                      aria-pressed={current.color === c.id}
                      style={{ background: c.value, borderWidth: current.color === c.id ? 3 : 1, borderColor: '#1a1814' }}
                      onClick={() => patch(selected, { color: c.id })}>
                      {c.name}
                    </button>
                  ))}
                </div>
                <p className="tla-help">Gardez le même code couleur d’un tableau à l’autre.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="plai-btn" onClick={() => { patch(selected, { checked: true }); setSelected(null); }}>
                  Case vérifiée
                </button>
                <button type="button" className="plai-btn-ghost" onClick={() => patch(selected, { pictoId: null })}>
                  Sans pictogramme
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {createPortal(
        <div className="tla-print">
          <div className="tla-print-head">
            <img src="/plai-logo.jpg" alt="PLAI" />
            <h1>{title}</h1>
          </div>
          <div className="tla-grid" style={gridStyle}>{sheetCells()}</div>
          <div className="tla-print-foot">
            <span>{footer}</span>
            <span>{date && date.split('-').reverse().join('/')}</span>
          </div>
          <p>Pictogrammes : Sergio Palao, ARASAAC (arasaac.org), propriété du Gouvernement d’Aragon, CC BY-NC-SA.</p>
        </div>,
        document.body,
      )}
    </div>
  );
};
