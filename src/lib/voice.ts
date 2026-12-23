import { supabase } from './supabase';
import type { Speed } from './tla';


const cache = new Map<string, ArrayBuffer>();
let context: AudioContext | null = null;
let playing: AudioBufferSourceNode | null = null;
let latest = 0;

// Le son de Charline pour ces mots, gardé en mémoire le temps de la visite.
export async function fetchVoice(text: string, speed: Speed): Promise<ArrayBuffer> {
  const key = `${speed}:${text}`;
  let audio = cache.get(key);
  if (!audio) {
    const { data } = await supabase.auth.getSession();
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token}` },
      body: JSON.stringify({ text, speed }),
    }).catch(() => {
      throw new Error('La voix ne répond pas. Vérifiez la connexion.');
    });
    if (res.status === 503) throw new Error('La voix n’est pas encore configurée (clé Azure manquante).');
    if (res.status === 401) throw new Error('Session expirée : reconnectez-vous.');
    if (!res.ok) throw new Error('La voix ne répond pas. Réessayez.');
    audio = await res.arrayBuffer();
    cache.set(key, audio);
  }
  return audio;
}

export async function speak(text: string, speed: Speed): Promise<void> {
  // Activé dès le clic, avant tout « await » : sans cela l'iPad reste muet.
  context ??= new AudioContext();
  const ready = context.resume();
  // Plusieurs touchers rapides : seul le dernier est lu.
  const turn = ++latest;

  const audio = await fetchVoice(text, speed);
  await ready;
  const source = context.createBufferSource();
  // decodeAudioData vide le tampon reçu : on lui donne une copie.
  source.buffer = await context.decodeAudioData(audio.slice(0));
  source.connect(context.destination);
  if (turn !== latest) return;
  playing?.stop();
  playing = source;
  source.start();
}
