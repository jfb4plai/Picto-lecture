import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Cell, COLORS } from '../lib/tla';
import { Speed, speak } from '../lib/voice';

type Props = { title: string; cells: Cell[]; rows: number; cols: number; speed: Speed; onClose: () => void };

export const TabletBoard = ({ title, cells, rows, cols, speed, onClose }: Props) => {
  const [active, setActive] = useState<number | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState('');
  const timers = useRef<number[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    // Le vrai plein écran n'existe pas partout (iPhone) : le voile couvre déjà toute la page.
    root.current?.requestFullscreen?.().catch(() => {});
    root.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Sortir du plein écran (touche Échap, geste) ferme aussi le mode tablette.
    const left = () => { if (!document.fullscreenElement) close.current(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close.current(); };
    document.addEventListener('fullscreenchange', left);
    document.addEventListener('keydown', key);
    const pending = timers.current;
    return () => {
      document.removeEventListener('fullscreenchange', left);
      document.removeEventListener('keydown', key);
      pending.forEach(clearTimeout);
      document.body.style.overflow = overflow;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, []);

  const later = (run: () => void, ms: number) => timers.current.push(window.setTimeout(run, ms));

  const say = async (cell: Cell, index: number) => {
    setError('');
    setLeaving(false);
    setActive(index);
    later(() => setActive((current) => (current === index ? null : current)), 1200);
    try {
      await speak(cell.speech || cell.label, speed);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  // Deux touchers pour sortir : un enfant ne quitte pas le tableau par mégarde.
  const quit = () => {
    if (leaving) return onClose();
    setLeaving(true);
    later(() => setLeaving(false), 3000);
  };

  return createPortal(
    <div className="tla-tablet" ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Mode tablette">
      <div className="tla-tablet-head">
        <h2>{title}</h2>
        {error && <p role="alert">{error}</p>}
        <button type="button" className="plai-btn-ghost" onClick={quit}>
          {leaving ? 'Toucher encore pour quitter' : 'Quitter'}
        </button>
      </div>
      <div
        className="tla-grid"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}
      >
        {cells.map((cell, i) => {
          const Tag = cell.label ? 'button' : 'div';
          return (
            <Tag
              key={i}
              className={`tla-cell${active === i ? ' tla-speaking' : ''}`}
              style={{ background: COLORS.find((c) => c.id === cell.color)?.value ?? '#ffffff' }}
              {...(cell.label && { type: 'button' as const, onClick: () => say(cell, i) })}
            >
              {cell.image ? <img src={cell.image} alt="" draggable={false} /> : <span className="tla-noimg" />}
              <span className="tla-label">{cell.label}</span>
            </Tag>
          );
        })}
      </div>
    </div>,
    document.body,
  );
};
