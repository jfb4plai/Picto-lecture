import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight, Printer, Volume2, X } from 'lucide-react';
import { normalizeWord } from '../lib/banks';
import { OwnImage, listImages } from '../lib/consignes';
import {
  Format, Line, MAX_FOOTER, MAX_LABEL, MAX_STEPS, MAX_TITLE, Step, TEMPLATES, fromTemplate, lineImages, moveStep, placeImage, printBlocker, readLine,
} from '../lib/ligne';
import { speak } from '../lib/voice';
import { CartesQR } from './CartesQR';
import type { Cards } from './LecteurEleves';
import { LignePrint, StepImage } from './LignePrint';
import { MesLignes } from './MesLignes';

const STORAGE_KEY = 'picto-ligne';
const NONE = 'Sans catégorie';

const load = (): Line => {
  try {
    return readLine(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}'));
  } catch {
    return readLine({});
  }
};

// Date locale au format du champ date (AAAA-MM-JJ).
const today = () => new Date().toLocaleDateString('sv-SE');

export const LigneBuilder = () => {
  const [line, setLine] = useState(load);
  const [images, setImages] = useState<OwnImage[] | null>(null);
  const [bankError, setBankError] = useState('');
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  // Étape dont on change l'image ; null : le choix ajoute une étape.
  const [target, setTarget] = useState<number | null>(null);
  const [voiceError, setVoiceError] = useState('');
  // Non mémorisée : chaque nouvelle visite repart de la date du jour.
  const [date, setDate] = useState(today);
  // Cartes QR demandées : elles prennent la place de la ligne le temps de l'impression.
  const [cards, setCards] = useState<Cards | null>(null);
  const donePrinting = useCallback(() => setCards(null), []);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(line));
  }, [line]);

  useEffect(() => {
    listImages().then((all) => setImages(lineImages(all)))
      .catch(() => setBankError('La banque Consignes ne répond pas. Rechargez la page.'));
  }, []);

  const change = (next: Partial<Line>) => setLine((previous) => ({ ...previous, ...next }));
  const setSteps = (steps: Step[]) => change({ steps });
  const patch = (index: number, next: Partial<Step>) =>
    setSteps(line.steps.map((s, i) => (i === index ? { ...s, ...next } : s)));

  const categories = [...new Set((images ?? []).map((i) => i.category ?? NONE))].sort((a, b) => a.localeCompare(b, 'fr'));
  const wanted = normalizeWord(query);
  const shown = (images ?? []).filter((i) =>
    (!category || (i.category ?? NONE) === category) && (!wanted || normalizeWord(i.word).includes(wanted)));
  const full = line.steps.length >= MAX_STEPS && line.steps.every((s) => s.image || s.name);
  const toCheck = line.steps.filter((s) => !s.checked).length;
  const blocker = printBlocker(line.steps);

  const start = (name: string) => {
    if (line.steps.length > 0 && !confirm('Remplacer les étapes de la ligne affichée ?')) return;
    setSteps(fromTemplate(TEMPLATES[name], images ?? []));
    setTarget(null);
  };

  const pick = (image: OwnImage) => {
    setSteps(placeImage(line.steps, image, target));
    setTarget(null);
  };

  const listen = async (text: string) => {
    setVoiceError('');
    try {
      await speak(text, 100);
    } catch (error) {
      setVoiceError((error as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <MesLignes line={line} onOpen={(next) => { setLine(next); setTarget(null); }}
        onChange={setLine} onPrintCards={setCards} locked={locked} onLock={setLocked} />

      {/* Enregistrement ou publication en cours : la ligne ne change pas sous les doigts. */}
      <fieldset disabled={locked} className="space-y-4 min-w-0">

      <div className="plai-card space-y-4">
        <h2 className="font-semibold text-xl">Ligne du temps</h2>
        <div>
          <label className="plai-label" htmlFor="ligne-title">Titre</label>
          <input id="ligne-title" className="plai-input" value={line.title} maxLength={MAX_TITLE}
            placeholder="Ma matinée" onChange={(e) => change({ title: e.target.value })} />
          <p className="tla-help">Imprimé en haut de la bande.</p>
        </div>
        <div>
          <span className="plai-label">Partir d’un modèle</span>
          <div className="flex flex-wrap gap-2">
            {Object.keys(TEMPLATES).map((name) => (
              <button key={name} type="button" className="plai-btn-ghost" disabled={images === null}
                onClick={() => start(name)}>
                {name}
              </button>
            ))}
          </div>
          <p className="tla-help">Remplace les étapes. Adaptez-les ensuite à votre classe.</p>
        </div>
      </div>

      <div className="plai-card space-y-3">
        <p>
          {line.steps.length} étape(s), de gauche à droite (15 au plus).
          {toCheck > 0 && <strong> {toCheck} mot(s) à vérifier.</strong>}
        </p>
        <ol className="ligne-screen">
          {line.steps.map((step, i) => (
            <li key={i} className="ligne-step">
              <div className={`ligne-card${target === i ? ' tla-selected' : ''}`}>
                <span className="ligne-num">{i + 1}</span>
                <StepImage step={step} />
                <label className="plai-label" htmlFor={`ligne-label-${i}`}>Mot sous l’image</label>
                <input id={`ligne-label-${i}`} className="plai-input" value={step.label} maxLength={MAX_LABEL}
                  placeholder="J’arrive" aria-describedby="ligne-label-help"
                  onChange={(e) => patch(i, { label: e.target.value, checked: true })} />
                {!step.checked && (
                  <button type="button" className="plai-btn-ghost" onClick={() => patch(i, { checked: true })}>
                    À vérifier : confirmer
                  </button>
                )}
                <div className="flex flex-wrap justify-center gap-1">
                  <button type="button" className="plai-btn-ghost" disabled={i === 0}
                    aria-label={`Déplacer l’étape ${i + 1} à gauche`}
                    onClick={() => { setSteps(moveStep(line.steps, i, -1)); setTarget(null); }}>
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <button type="button" className="plai-btn-ghost" disabled={i === line.steps.length - 1}
                    aria-label={`Déplacer l’étape ${i + 1} à droite`}
                    onClick={() => { setSteps(moveStep(line.steps, i, 1)); setTarget(null); }}>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button type="button" className="plai-btn-ghost" disabled={!step.label.trim()}
                    aria-label={`Écouter l’étape ${i + 1}`} onClick={() => listen(step.label)}>
                    <Volume2 className="w-4 h-4" />
                  </button>
                  <button type="button" className="plai-btn-ghost" aria-label={`Retirer l’étape ${i + 1}`}
                    onClick={() => { setSteps(line.steps.filter((_, n) => n !== i)); setTarget(null); }}>
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <button type="button" className="plai-btn-ghost" aria-pressed={target === i}
                  onClick={() => setTarget(target === i ? null : i)}>
                  {target === i ? 'Choisissez ci-dessous' : 'Changer l’image'}
                </button>
              </div>
              {i < line.steps.length - 1 && <ChevronRight className="ligne-arrow" aria-hidden="true" />}
            </li>
          ))}
        </ol>
        {line.steps.length > 0 && (
          <p className="tla-help" id="ligne-label-help">
            Sous chaque image, écrivez les mots que vous dites à vos élèves. Pas de nom d’élève.
          </p>
        )}
        {voiceError && <p className="plai-error" role="alert">{voiceError}</p>}
      </div>

      <div className="plai-card space-y-3">
        <h3 className="font-semibold text-lg">{target === null ? 'Ajouter une étape' : `Nouvelle image pour l’étape ${target + 1}`}</h3>
        {bankError && <p className="plai-error" role="alert">{bankError}</p>}
        {!bankError && images === null && <p role="status">Chargement de la banque...</p>}
        {images?.length === 0 && <p>La banque Consignes est vide : un admin doit d’abord y ajouter des images.</p>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="plai-label" htmlFor="ligne-category">Catégorie</label>
            <select id="ligne-category" className="plai-input" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">Toutes</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <p className="tla-help">Réduit la liste des images proposées.</p>
          </div>
          <div>
            <label className="plai-label" htmlFor="ligne-search">Chercher un mot</label>
            <input id="ligne-search" className="plai-input" value={query} placeholder="manteau"
              onChange={(e) => setQuery(e.target.value)} />
            <p className="tla-help">Cherche dans le nom des cartes.</p>
          </div>
        </div>
        {full && target === null && <p className="tla-help">15 étapes : la ligne est complète.</p>}
        <div className="ligne-bank">
          {shown.map((image) => (
            <button key={image.id} type="button" className="border rounded p-1 bg-white"
              disabled={full && target === null} onClick={() => pick(image)}>
              <img src={image.url} alt="" loading="lazy" />
              <span>{image.word}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="plai-card space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="plai-label" htmlFor="ligne-format">Impression</label>
            <select id="ligne-format" className="plai-input" value={line.format}
              onChange={(e) => change({ format: e.target.value as Format })}>
              <option value="bande">Bande fixe</option>
              <option value="cartes">Cartes mobiles</option>
            </select>
            <p className="tla-help">
              {line.format === 'bande'
                ? 'La ligne entière, à afficher.'
                : 'Une bande à cases vides avec case « Fini », puis les cartes à découper.'}
            </p>
          </div>
          <div>
            <label className="plai-label" htmlFor="ligne-footer">Texte en pied de page</label>
            <input id="ligne-footer" className="plai-input" value={line.footer} maxLength={MAX_FOOTER}
              placeholder="Classe de M2" onChange={(e) => change({ footer: e.target.value })} />
            <p className="tla-help">Imprimé en bas. N’écrivez pas de nom d’élève.</p>
          </div>
          <div>
            <label className="plai-label" htmlFor="ligne-date">Date</label>
            <input id="ligne-date" type="date" className="plai-input" value={date} onChange={(e) => setDate(e.target.value)} />
            <p className="tla-help">Date du jour par défaut. Effacez-la pour ne rien imprimer.</p>
          </div>
        </div>
        <button type="button" className="plai-btn flex items-center gap-2" disabled={blocker !== null}
          onClick={() => window.print()}>
          <Printer className="w-4 h-4" /> Imprimer ou enregistrer en PDF
        </button>
        {blocker && <p className="tla-help">{blocker}</p>}
      </div>

      </fieldset>

      {cards ? <CartesQR {...cards} onDone={donePrinting} /> : <LignePrint line={line} date={date} />}
    </div>
  );
};
