import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Line, Step, chunk, layout } from '../lib/ligne';

// Image absente ou retirée de la banque : le nom de la carte à sa place.
export const StepImage = ({ step }: { step: Step }) => {
  const [broken, setBroken] = useState<string | null>(null);
  return step.image && broken !== step.image
    ? <img className="ligne-img" src={step.image} alt="" onError={() => setBroken(step.image)} />
    : <span className="ligne-img ligne-noimg">{step.name || 'Image à choisir'}</span>;
};

// Le corps diminue pour qu'un mot long tienne dans les 12 mm réservés.
const wordPt = (label: string) => (label.length <= 24 ? 14 : label.length <= 44 ? 11 : 9);

const Word = ({ text }: { text: string }) => (
  <span className="ligne-word" style={{ fontSize: `${wordPt(text)}pt` }}>{text}</span>
);

const Arrow = () => <span className="ligne-fleche" aria-hidden="true">▶</span>;

export const LignePrint = ({ line, date }: { line: Line; date: string }) => {
  const { steps, format } = line;
  const { perRow, side, rowsPerPage, cardRowsPerPage } = layout(steps.length, format);
  const mobile = format === 'cartes';
  // La bande des cartes mobiles se termine par la case « Fini ».
  const slots: (Step | 'fini')[] = mobile ? [...steps, 'fini'] : steps;
  const strip = chunk(chunk(slots.map((slot, n) => ({ slot, n })), perRow), rowsPerPage);
  const cards = mobile ? chunk(chunk(steps, perRow), cardRowsPerPage) : [];

  return createPortal(
    <div className="tla-print ligne-print" style={{ ['--ligne-side' as string]: `${side}mm` }}>
      <style>{'@page { size: A4 landscape; margin: 10mm; }'}</style>
      {strip.map((rows, p) => (
        <div key={p} className="ligne-page">
          <div className="tla-print-head">
            <img src="/plai-logo.jpg" alt="PLAI" />
            <h1>{line.title}</h1>
          </div>
          {rows.map((row, r) => (
            <div key={r} className="ligne-row">
              {row.map(({ slot, n }) => (
                <div key={n} className="ligne-slot">
                  <div className="ligne-box">
                    {slot === 'fini' ? <span className="ligne-fini">Fini</span> : (
                      <>
                        <div className="ligne-visuel">
                          <span className="ligne-num">{n + 1}</span>
                          {!mobile && <StepImage step={slot} />}
                        </div>
                        {!mobile && <Word text={slot.label} />}
                      </>
                    )}
                  </div>
                  {n < slots.length - 1 && <Arrow />}
                </div>
              ))}
            </div>
          ))}
          <div className="tla-print-foot">
            <span>{line.footer}</span>
            <span>{date && date.split('-').reverse().join('/')}</span>
          </div>
          <p>Images : banque Consignes PLAI, Pôle territorial de Liège, générées par IA.</p>
        </div>
      ))}
      {cards.map((rows, p) => (
        <div key={p} className="ligne-page">
          {rows.map((row, r) => (
            <div key={r} className="ligne-row ligne-cartes">
              {row.map((step, i) => (
                <div key={i} className="ligne-box ligne-coupe">
                  <div className="ligne-visuel"><StepImage step={step} /></div>
                  <Word text={step.label} />
                </div>
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>,
    document.body,
  );
};
