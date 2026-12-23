import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { renderSVG } from 'uqr';
import { Cards } from './LecteurEleves';

// Une page A4 portrait, 4 cartes identiques à découper. « onDone » : l'impression est passée.
export const CartesQR = ({ url, title, image, onDone }: Cards & { onDone: () => void }) => {
  const [ready, setReady] = useState(!image);
  const [broken, setBroken] = useState(false);
  const code = renderSVG(url, { border: 1 });

  useEffect(() => {
    if (!ready) return;
    window.addEventListener('afterprint', onDone, { once: true });
    // Laisse le temps à la page de se dessiner.
    const timer = setTimeout(() => {
      window.print();
      // Certains navigateurs n'annoncent pas la fin de l'impression : le toucher suivant rend la ligne.
      window.addEventListener('pointerdown', onDone, { once: true });
    }, 100);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', onDone);
      window.removeEventListener('pointerdown', onDone);
    };
  }, [ready, onDone]);

  return createPortal(
    <div className="tla-print cartes-qr">
      <style>{'@page { size: A4 portrait; margin: 10mm; }'}</style>
      {[0, 1, 2, 3].map((n) => (
        <div key={n} className="carte-qr">
          <h2 style={title.length > 50 ? { fontSize: '11pt' } : undefined}>{title}</h2>
          {image && !broken && (
            <img src={image} alt="" onLoad={() => setReady(true)}
              onError={() => { setBroken(true); setReady(true); }} />
          )}
          <div className="carte-qr-code" dangerouslySetInnerHTML={{ __html: code }} />
          <strong>Scanne pour écouter</strong>
        </div>
      ))}
    </div>,
    document.body,
  );
};
