import { useEffect, useState } from 'react';
import { normalizeWord, parseFileName } from '../lib/banks';
import { OwnImage, isAdmin, listImages, publishImage, removeImage } from '../lib/consignes';

type Pending = { file: File; word: string; category: string; preview: string };

export const ConsignesAdmin = () => {
  const [admin, setAdmin] = useState(false);
  const [images, setImages] = useState<OwnImage[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const refresh = () => listImages().then(setImages).catch(() => setMessage('La banque ne répond pas.'));

  useEffect(() => {
    isAdmin().then((yes) => {
      setAdmin(yes);
      if (yes) refresh();
    });
  }, []);

  if (!admin) return null;

  const known = new Set(images.map((i) => normalizeWord(i.word)));

  const publish = async () => {
    setBusy(true);
    setMessage('');
    const failed: Pending[] = [];
    for (const item of pending) {
      try {
        await publishImage(item.file, item.word, item.category);
      } catch {
        failed.push(item);
      }
    }
    setPending(failed);
    setChecked(false);
    await refresh();
    setMessage(failed.length
      ? `${failed.length} image(s) non publiée(s). Vérifiez le fichier, puis réessayez.`
      : 'Images publiées. Elles sont disponibles pour tous les utilisateurs.');
    setBusy(false);
  };

  const remove = async (image: OwnImage) => {
    if (!confirm(`Retirer « ${image.word} » pour tout le monde ? Les tableaux qui l’utilisent perdront cette image.`)) return;
    try {
      await removeImage(image);
      await refresh();
    } catch {
      setMessage('Retrait impossible. Réessayez.');
    }
  };

  return (
    <details className="plai-card">
      <summary className="font-semibold cursor-pointer">Admin : gérer la banque Consignes ({images.length} image(s))</summary>
      <div className="space-y-4 mt-4">
        <div>
          <label className="plai-label" htmlFor="consignes-files">Ajouter des images</label>
          <input id="consignes-files" type="file" multiple accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="plai-input" disabled={busy}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              setPending(files.map((file) => ({ file, ...parseFileName(file.name), preview: URL.createObjectURL(file) })));
              setChecked(false);
              setMessage('');
              e.target.value = '';
            }} />
          <p className="tla-help">
            PNG, JPEG, WebP ou SVG, carré sur fond blanc. Le nom du fichier propose le mot : « découper.png », ou la catégorie et le mot :
            « Verbes__découper.png ».
            Jamais de photo d’élève : les images sont accessibles à toute personne qui a leur adresse.
          </p>
        </div>

        {pending.map((item, n) => (
          <div key={item.preview} className="flex items-center gap-3">
            <img src={item.preview} alt="" className="w-20 h-20 object-contain border rounded bg-white" />
            <div className="flex-1">
              <label className="plai-label" htmlFor={`consignes-word-${n}`}>Mot ou consigne de cette image</label>
              <input id={`consignes-word-${n}`} className="plai-input" value={item.word} maxLength={80}
                placeholder="lave-toi les mains" disabled={busy}
                onChange={(e) => setPending(pending.map((p, i) => (i === n ? { ...p, word: e.target.value } : p)))} />
              <p className="tla-help">
                {known.has(normalizeWord(item.word))
                  ? 'Ce mot existe déjà : l’ancienne image sera remplacée.'
                  : 'Les enseignants trouvent l’image en écrivant exactement ce mot dans leur liste.'}
              </p>
              <label className="plai-label mt-2" htmlFor={`consignes-category-${n}`}>Catégorie</label>
              <input id={`consignes-category-${n}`} className="plai-input" value={item.category} maxLength={60}
                placeholder="Horaire - Rituels" disabled={busy}
                onChange={(e) => setPending(pending.map((p, i) => (i === n ? { ...p, category: e.target.value } : p)))} />
              <p className="tla-help">Range l’image dans la liste de la ligne du temps. Laissez vide si aucune.</p>
            </div>
          </div>
        ))}

        {pending.length > 0 && (
          <>
            <label className="flex gap-2 items-start">
              <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
              <span>J’ai regardé chaque image et son mot : je les valide pour les élèves.</span>
            </label>
            <button type="button" className="plai-btn" onClick={publish}
              disabled={busy || !checked || pending.some((p) => !normalizeWord(p.word))}>
              {busy ? 'Publication...' : `Publier ${pending.length} image(s)`}
            </button>
          </>
        )}

        {message && <p role="status">{message}</p>}

        <div className="flex flex-wrap gap-3">
          {images.map((image) => (
            <div key={image.id} className="border rounded p-2 text-center bg-white">
              <img src={image.url} alt="" className="w-20 h-20 object-contain mx-auto" />
              <p>{image.word}</p>
              <button type="button" className="plai-btn-ghost" onClick={() => remove(image)}
                aria-label={`Retirer ${image.word}`}>
                Retirer
              </button>
            </div>
          ))}
        </div>
      </div>
    </details>
  );
};
