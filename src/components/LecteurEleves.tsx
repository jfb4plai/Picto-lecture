import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Trash2, Volume2 } from 'lucide-react';
import { Line, Step } from '../lib/ligne';
import { MAX_SECONDS, SAMPLE_RATE, encodeWav, fingerprint, publishBlocker } from '../lib/lecteur';
import {
  Publication, getPublication, publish, soundUrl, sweepSounds, unpublish, uploadVoice,
} from '../lib/publications';

export type Cards = { url: string; title: string; image: string | null };

type Props = {
  line: Line;
  lineId: string | null;
  onChange: (update: (line: Line) => Line) => void;
  save: () => Promise<string | null>;
  onPrintCards: (cards: Cards) => void;
  // Vrai pendant un enregistrement ou une publication : la ligne ne doit pas bouger.
  onLock: (locked: boolean) => void;
};

const NO_MIC = 'Le micro n’est pas accessible. Autorisez-le dans le navigateur, ou gardez la voix de Charline.';

// Le format d'enregistrement varie d'un appareil à l'autre : tout devient un WAV lu partout.
async function toWav(blob: Blob): Promise<ArrayBuffer> {
  const context = new AudioContext();
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer());
    if (decoded.duration < 0.3) throw new Error('vide');
    const offline = new OfflineAudioContext(1, Math.ceil(decoded.duration * SAMPLE_RATE), SAMPLE_RATE);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start();
    return encodeWav((await offline.startRendering()).getChannelData(0), SAMPLE_RATE);
  } finally {
    context.close();
  }
}

export const LecteurEleves = ({ line, lineId, onChange, save, onPrintCards, onLock }: Props) => {
  // La publication est liée à sa ligne : changer de ligne ne montre jamais celle d'une autre.
  const [found, setFound] = useState<{ id: string; publication: Publication | null } | null>(null);
  const publication = found && found.id === lineId ? found.publication : null;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [recording, setRecording] = useState<number | null>(null);
  const [voiceMessage, setVoiceMessage] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);
  const discard = useRef(false);
  const sending = useRef(false);

  const locked = busy || recording !== null;
  useEffect(() => {
    onLock(locked);
    return () => onLock(false);
  }, [locked, onLock]);

  useEffect(() => {
    // Une première publication donne son identifiant à la ligne : le message d'attente reste.
    if (!sending.current) setMessage('');
    if (!lineId) return;
    let gone = false;
    getPublication(lineId)
      .then((p) => {
        if (!gone) setFound((current) => (current?.id === lineId ? current : { id: lineId, publication: p }));
      })
      .catch(() => { if (!gone) setMessage('Impossible de savoir si cette ligne est publiée.'); });
    return () => { gone = true; };
  }, [lineId]);

  // Quitter l'onglet ferme le micro et abandonne l'enregistrement.
  useEffect(() => {
    discard.current = false;
    return () => {
      discard.current = true;
      if (recorder.current?.state === 'recording') recorder.current.stop();
    };
  }, []);

  const setVoice = (step: Step, voice: Step['voice']) => onChange((current) => {
    // L'étape a pu être déplacée pendant l'envoi.
    let at = current.steps.indexOf(step);
    if (at < 0) at = current.steps.findIndex((s) => s.name === step.name && s.label === step.label && s.image === step.image);
    if (at < 0) return current;
    return {
      ...current,
      steps: current.steps.map((s, i) => {
        if (i !== at) return s;
        const { voice: _old, ...rest } = s;
        return voice ? { ...rest, voice } : rest;
      }),
    };
  });

  const record = async (step: Step, index: number) => {
    setVoiceMessage('');
    // Posé avant la demande d'autorisation : pas deux enregistrements en même temps.
    setRecording(index);
    let stream: MediaStream | null = null;
    let next: MediaRecorder;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      next = new MediaRecorder(stream);
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      setRecording(null);
      return setVoiceMessage(NO_MIC);
    }
    const tracks = stream.getTracks();
    if (discard.current) return tracks.forEach((track) => track.stop());
    const chunks: Blob[] = [];
    const timer = setTimeout(() => { if (next.state === 'recording') next.stop(); }, MAX_SECONDS * 1000);
    next.ondataavailable = (e) => chunks.push(e.data);
    next.onstop = async () => {
      clearTimeout(timer);
      tracks.forEach((track) => track.stop());
      recorder.current = null;
      if (discard.current) return;
      setRecording(null);
      setBusy(true);
      try {
        const path = await uploadVoice(await toWav(new Blob(chunks, { type: next.mimeType })));
        // Onglet quitté pendant l'envoi : l'ancien enregistrement reste celui de la ligne.
        if (discard.current) return sweepSounds([path]);
        setVoice(step, { path, label: step.label.trim() });
        if (step.voice) sweepSounds([step.voice.path]);
        setVoiceMessage(`Étape ${index + 1} : votre voix est prête. Enregistrez la ligne pour la garder.`);
      } catch {
        setVoiceMessage('Rien n’a été enregistré. Vérifiez le micro et la connexion, puis recommencez.');
      }
      setBusy(false);
    };
    recorder.current = next;
    next.start();
  };

  const forget = (step: Step) => {
    if (!step.voice) return;
    setVoice(step, undefined);
    sweepSounds([step.voice.path]);
  };

  const listen = (path: string) => {
    new Audio(soundUrl(path)).play().catch(() => setVoiceMessage('Lecture impossible. Vérifiez la connexion.'));
  };

  const send = async () => {
    setBusy(true);
    sending.current = true;
    setMessage('Préparation des sons...');
    const id = await save();
    if (!id) {
      setMessage('');
      sending.current = false;
      setBusy(false);
      return;
    }
    try {
      const next = await publish(id, line);
      setFound({ id, publication: next });
      setMessage('La consigne est en ligne.');
    } catch (error) {
      setMessage(`Publication impossible. ${(error as Error).message}`);
    }
    sending.current = false;
    setBusy(false);
  };

  const withdraw = async () => {
    if (!lineId || !confirm('Retirer la publication ? Les cartes déjà imprimées ne fonctionneront plus.')) return;
    setBusy(true);
    try {
      await unpublish(lineId);
      setFound({ id: lineId, publication: null });
      setMessage('La publication est retirée.');
    } catch {
      setMessage('Retrait impossible. Vérifiez la connexion, puis réessayez.');
    }
    setBusy(false);
  };

  const url = publication ? `${window.location.origin}/?lire=${publication.code}` : '';

  const copy = () => {
    navigator.clipboard.writeText(url)
      .then(() => setMessage('Lien copié.'))
      .catch(() => setMessage('Copie impossible : sélectionnez le lien et copiez-le.'));
  };

  const blocker = publishBlocker(line);
  const outdated = publication !== null && publication.source !== fingerprint(line);

  return (
    <div className="plai-card space-y-3">
      <h3 className="font-semibold text-lg">Lecteur pour les élèves</h3>
      <p>Les élèves scannent une carte et revoient la consigne sur tablette, une étape à la fois.</p>

      <details>
        <summary className="font-semibold cursor-pointer">Ma voix (facultatif)</summary>
        <p className="tla-help">
          Dites la consigne de chaque étape ({MAX_SECONDS} secondes au plus). Sans enregistrement, les élèves entendent
          la voix de Charline. Ne dites aucun nom d’élève.
        </p>
        {line.steps.length === 0 && <p className="tla-help">Ajoutez d’abord des étapes.</p>}
        <ul className="mt-2 space-y-2">
          {line.steps.map((step, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2 border rounded p-2">
              <span className="flex-1">
                <strong>{i + 1}. {step.label || 'Sans mot'}</strong>
                {step.voice && step.voice.label !== step.label.trim() && (
                  <span className="tla-help block">Le mot a changé : la voix de Charline sera utilisée.</span>
                )}
              </span>
              {recording === i ? (
                <button type="button" className="plai-btn flex items-center gap-1" onClick={() => recorder.current?.stop()}>
                  <Square className="w-4 h-4" /> Arrêter
                </button>
              ) : (
                <button type="button" className="plai-btn-ghost flex items-center gap-1"
                  disabled={busy || recording !== null || !step.label.trim()} onClick={() => record(step, i)}
                  aria-label={`Enregistrer ma voix pour l’étape ${i + 1}`}>
                  <Mic className="w-4 h-4" /> Enregistrer ma voix
                </button>
              )}
              {step.voice && (
                <>
                  <button type="button" className="plai-btn-ghost flex items-center gap-1"
                    onClick={() => listen(step.voice!.path)} aria-label={`Réécouter l’étape ${i + 1}`}>
                    <Volume2 className="w-4 h-4" /> Réécouter
                  </button>
                  <button type="button" className="plai-btn-ghost flex items-center gap-1" disabled={busy || recording !== null}
                    onClick={() => forget(step)} aria-label={`Supprimer l’enregistrement de l’étape ${i + 1}`}>
                    <Trash2 className="w-4 h-4" /> Supprimer
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
        {voiceMessage && <p role="status">{voiceMessage}</p>}
      </details>

      {outdated && <p className="plai-error">Les élèves voient encore l’ancienne version.</p>}

      <div>
        <label className="flex items-center gap-2 font-semibold cursor-pointer">
          <input type="checkbox" className="w-5 h-5" checked={line.ordre === true} disabled={locked}
            onChange={(e) => onChange((current) => ({ ...current, ordre: e.target.checked || undefined }))} />
          À faire dans l’ordre
        </label>
        <p className="tla-help">
          L’élève touche « Fait » pour passer à l’étape suivante et ne peut pas en sauter. Laissez décoché pour un
          simple rappel de consigne. L’app ne vérifie pas que le travail est fait.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className="plai-btn" disabled={busy || recording !== null || blocker !== null} onClick={send}>
          {publication ? 'Mettre à jour' : 'Publier'}
        </button>
        {publication && (
          <>
            <button type="button" className="plai-btn-ghost" onClick={copy}>Copier le lien</button>
            <button type="button" className="plai-btn-ghost"
              onClick={() => onPrintCards({ url, title: publication.data.title, image: publication.data.steps[0]?.image ?? null })}>
              Imprimer les cartes QR
            </button>
            <button type="button" className="plai-btn-ghost" disabled={busy} onClick={withdraw}>Retirer la publication</button>
          </>
        )}
      </div>
      {blocker && <p className="tla-help">Pour publier : {blocker}</p>}
      {publication && (
        <div>
          <label className="plai-label" htmlFor="lecteur-lien">Lien de la consigne</label>
          <input id="lecteur-lien" className="plai-input" readOnly value={url} placeholder="Créé à la publication"
            onFocus={(e) => e.target.select()} />
          <p className="tla-help">C’est l’adresse contenue dans le QR code ; elle peut aussi être écrite sur une puce NFC.</p>
        </div>
      )}
      <p className="tla-help">Toute personne qui a le lien peut voir cette consigne. N’y mettez aucun nom d’élève.</p>
      {message && <p role="status">{message}</p>}
    </div>
  );
};
