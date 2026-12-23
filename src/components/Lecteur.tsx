import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, Volume2 } from 'lucide-react';
import { readByCode } from '../lib/publications';

type Loaded = { title: string; steps: { label: string; image: string | null; sound: string }[] };
type State = 'chargement' | 'indisponible' | 'hors-ligne' | Loaded;

// Écran de l'élève : une étape à la fois, aucun son ni passage sans qu'on touche.
export const Lecteur = ({ code }: { code: string }) => {
  const [state, setState] = useState<State>('chargement');
  const [attempt, setAttempt] = useState(0);
  // index égal au nombre d'étapes : « Terminé ».
  const [index, setIndex] = useState(0);
  const [note, setNote] = useState('');
  const audio = useRef<HTMLAudioElement | null>(null);

  // Tout est chargé avant l'affichage : ensuite le wifi peut disparaître.
  useEffect(() => {
    let gone = false;
    const urls: string[] = [];
    // null : le serveur n'a plus ce fichier. Une coupure du réseau, elle, lève une erreur.
    const local = async (url: string) => {
      const res = await fetch(url);
      if (!res.ok) return null;
      const copy = URL.createObjectURL(await res.blob());
      urls.push(copy);
      return copy;
    };
    const load = async () => {
      setState('chargement');
      if (!code) return setState('indisponible');
      try {
        const data = await readByCode(code);
        if (!data) {
          if (!gone) setState('indisponible');
          return;
        }
        const steps = await Promise.all(data.steps.map(async (s) => {
          const sound = await local(s.sound);
          if (!sound) throw new Error();
          // Image retirée de la banque : le mot reste seul.
          return { label: s.label, image: s.image ? await local(s.image) : null, sound };
        }));
        if (!gone) setState({ title: data.title, steps });
      } catch {
        if (!gone) setState('hors-ligne');
      }
    };
    load();
    return () => {
      gone = true;
      audio.current?.pause();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [code, attempt]);

  if (typeof state === 'string') {
    return (
      <main className="lecteur lecteur-message">
        <p role="status">
          {state === 'chargement' && 'Chargement...'}
          {state === 'indisponible' && 'Cette consigne n’est plus disponible. Demande à ton enseignant.'}
          {state === 'hors-ligne' && 'Pas de connexion. Vérifie le wifi.'}
        </p>
        {state === 'hors-ligne' && (
          <button type="button" className="lecteur-btn" onClick={() => setAttempt(attempt + 1)}>
            <RotateCcw aria-hidden="true" /> Réessayer
          </button>
        )}
      </main>
    );
  }

  const step = state.steps[index];

  const go = (next: number) => {
    audio.current?.pause();
    setNote('');
    setIndex(next);
  };

  // play() est appelé directement au toucher : sinon l'iPad reste muet.
  const listen = () => {
    setNote('');
    audio.current ??= new Audio();
    audio.current.src = step.sound;
    // Un second toucher interrompt le premier : ce n'est pas un échec.
    audio.current.play().catch((error: Error) => {
      if (error.name !== 'AbortError') setNote('Touche encore « Écouter ».');
    });
  };

  if (!step) {
    return (
      <main className="lecteur lecteur-message">
        <h1>{state.title}</h1>
        <p className="lecteur-mot" role="status">Terminé</p>
        <button type="button" className="lecteur-btn" onClick={() => go(0)}>
          <RotateCcw aria-hidden="true" /> Recommencer
        </button>
      </main>
    );
  }

  return (
    <main className="lecteur">
      <header className="lecteur-head">
        <h1>{state.title}</h1>
        <span>{index + 1} / {state.steps.length}</span>
      </header>
      <div className="lecteur-visuel">{step.image && <img src={step.image} alt="" />}</div>
      <p className="lecteur-mot" aria-live="polite">{step.label}</p>
      {note && <p role="status">{note}</p>}
      <nav className="lecteur-boutons">
        <button type="button" className="lecteur-btn" disabled={index === 0} onClick={() => go(index - 1)}>
          <ChevronLeft aria-hidden="true" /> Précédent
        </button>
        <button type="button" className="lecteur-btn lecteur-ecouter" onClick={listen}>
          <Volume2 aria-hidden="true" /> Écouter
        </button>
        <button type="button" className="lecteur-btn" onClick={() => go(index + 1)}>
          Suivant <ChevronRight aria-hidden="true" />
        </button>
      </nav>
    </main>
  );
};
