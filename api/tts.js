// Voix Charline (Azure, français de Belgique). La clé reste côté serveur.
const VOICE = 'fr-BE-CharlineNeural';
const MAX_LENGTH = 100;
// Pourcentage proposé dans l'app -> débit Azure (1 = débit normal de la voix, 0.5 = minimum).
const RATES = { 100: 1, 75: 0.75, 50: 0.5 };

const escapeXml = (text) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

// Réservé aux comptes connectés : sans cela, n'importe qui consommerait le quota Azure.
async function signedIn(authorization) {
  if (!authorization?.startsWith('Bearer ')) return false;
  const res = await fetch(`${process.env.VITE_SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: process.env.VITE_SUPABASE_ANON_KEY, Authorization: authorization },
  });
  return res.ok;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  const { AZURE_SPEECH_KEY: key, AZURE_SPEECH_REGION: region } = process.env;
  if (!key || !region) return res.status(503).json({ error: 'not_configured' });

  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > MAX_LENGTH) return res.status(400).json({ error: 'text' });

  const rate = RATES[req.body.speed] ?? 1;

  try {
    if (!(await signedIn(req.headers.authorization))) return res.status(401).json({ error: 'auth' });

    const audio = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': key,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-96kbitrate-mono-mp3',
        'User-Agent': 'picto-lecture',
      },
      body: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="fr-BE"><voice name="${VOICE}"><prosody rate="${rate}">${escapeXml(text)}</prosody></voice></speak>`,
    });
    if (!audio.ok) return res.status(502).json({ error: 'azure' });

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'private, max-age=86400');
    return res.status(200).send(Buffer.from(await audio.arrayBuffer()));
  } catch {
    return res.status(502).json({ error: 'azure' });
  }
}
