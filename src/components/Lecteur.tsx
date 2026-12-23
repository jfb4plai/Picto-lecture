import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, RotateCcw, Volume2 } from 'lucide-react';
import { readProgress } from '../lib/lecteur';
import { readByCode } from '../lib/publications';

type Loaded = {
  title: string;
  // « Dans l'ordre » : version sert à oublier l'avancement d'une ancienne publication.
  ordre: boolean;
  version: string;
  steps: { label: string; image: string | null; sound: string }[];
};
type State = 'chargement' | 'indisponible' | 'hors-ligne' | Loaded;

// L'avancement reste sur la tablette ; rien n'est envoyé. Sans mémoire disponible, on repart du début.
const key = (code: string) => `picto-fait-${code}`;
const saved = (code: string) => {
  try {
    return localStorage.getItem(key(code));
  } catch {
    return null;
  }
};
const keep = (code: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key(code));
    else localStorage.setItem(key(code), value);
  } catch {
    // Navigation privée : l'avancement n'est pas gardé.
  }
};

// Écran de l'élève : une étape à la fois, aucun son ni passage sans qu'on touche.
export const Lecteur = ({ code }: { code: string }) => {
  const [state, setState] = useState<State>('chargement');
  const [attempt, setAttempt] = useState(0);
  // index égal au nombre d'étapes : « Terminé ».
  const [index, setIndex] = useState(0);
  const [note, setNote] = useState('');
  const [done, setDone] = useState(0);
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
        if (gone) return;
        const ordre = data.ordre === true;
        const version = data.steps.map((s) => s.sound).join();
        const resume = ordre ? readProgress(saved(code), version, steps.length, Date.now()) : 0;
        setDone(resume);
        setIndex(resume);
        setState({ title: data.title, ordre, version, steps });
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

  // Première fois sur cette étape : « Fait ». En revoyant une étape : « Suivant ».
  const toConfirm = state.ordre && index >= done;

  const forward = () => {
    if (toConfirm) {
      setDone(index + 1);
      keep(code, JSON.stringify({ version: state.version, done: index + 1, at: Date.now() }));
    }
    go(index + 1);
  };

  const restart = () => {
    setDone(0);
    keep(code, null);
    go(0);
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
        <button type="button" className="lecteur-btn" onClick={restart}>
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
      {state.ordre && (
        <div className="lecteur-suivi">
          <ol aria-label={`${done} étapes faites sur ${state.steps.length}`}>
            {state.steps.map((_, i) => (
              <li key={i} aria-current={i === index ? 'step' : undefined} className={i < done ? 'fait' : undefined}>
                {i < done ? <Check aria-hidden="true" /> : i + 1}
              </li>
            ))}
          </ol>
          {done > 0 && (
            <button type="button" onClick={restart}>
              <RotateCcw aria-hidden="true" /> Recommencer
            </button>
          )}
        </div>
      )}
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
        <button type="button" className="lecteur-btn" onClick={forward}>
          {toConfirm ? <><Check aria-hidden="true" /> Fait</> : <>Suivant <ChevronRight aria-hidden="true" /></>}
        </button>
      </nav>
    </main>
  );
};
