# Lecteur pas à pas : plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** publier une ligne du temps pour qu'un groupe d'élèves la relise sur tablette, étape par étape, avec le son, à partir d'un QR code.

**Architecture:** copie figée de la ligne dans `picto_publications`, lue sans compte par la seule fonction `picto_lire(code)`. Sons dans le bucket `picto-sons`. Lecteur à l'adresse `/?lire=<code>`, rendu avant l'authentification. La logique sans réseau vit dans `src/lib/lecteur.ts` (testée), les accès Supabase dans `src/lib/publications.ts`.

**Tech Stack:** React 18, Vite 5, TypeScript, Supabase v2 (projet `otiorljbujqzruulmqrs`), `uqr` (QR code en SVG, MIT, sans dépendance).

**Spec:** `docs/superpowers/specs/2026-12-23-lecteur-pas-a-pas-design.md`

## Global Constraints

- Branche `feat/lecteur`. Ni fusion ni push sans l'accord de JF.
- La migration est appliquée par JF avant tout déploiement.
- Fichiers en CRLF : ajouter un par un avec `git -c core.autocrlf=input add <fichier>`. Jamais `git add -A`. Ne pas toucher `docs/logos/`.
- `node_modules` du dépôt vient de Windows : `npm install uqr --package-lock-only` dans le dépôt ; le build se fait dans la copie `$B` (`/private/tmp/claude-501/s/340591054829/scratchpad/build`) : `rsync -a --delete src/ $B/src/ && rsync -a tests/ $B/tests/ && cp package.json package-lock.json $B/ && (cd $B && npm install && npx vite build)`.
- `npm test` passe ; `npm run typecheck` (dans `$B`) n'ajoute aucune erreur aux 3 existantes.
- Aucun nom d'élève. Texte d'au moins 16 px. Aucun `console.log`. `/api/tts` inchangé.
- Messages exacts : « Cette consigne n'est plus disponible. Demande à ton enseignant. » ; « Toute personne qui a le lien peut voir cette consigne. N'y mettez aucun nom d'élève. » ; « Les élèves voient encore l'ancienne version. » ; « Scanne pour écouter ».
- Enregistrement : 15 secondes au plus, WAV mono 16 kHz.

## Review Focus

- Mot modifié après l'enregistrement : la voix de l'enseignant n'est plus utilisée (tâche 1).
- Mot effacé à la main (étape marquée confirmée mais vide) : publication bloquée (tâche 1).
- Lien recopié avec majuscules, espaces ou tronqué : lu quand possible, sinon message « plus disponible » (tâche 1).
- Image changée après l'enregistrement : la voix est conservée (tâche 1).
- Copie publiée forgée ou abîmée (adresse externe, champs manquants) : rien d'externe n'est chargé (tâche 1).

---

### Task 1: Logique sans réseau

**Files:** Modify `src/lib/ligne.ts` · Create `src/lib/lecteur.ts` · Test `tests/lecteur.test.ts`, `tests/ligne.test.ts`

**Interfaces — Produces:**
- `type Voice = { path: string; label: string }` ; `Step.voice?: Voice` (clé absente si pas d'enregistrement, pour ne pas marquer « non enregistrées » les lignes existantes).
- `CODE_LENGTH = 16`, `MAX_SECONDS = 15`, `SAMPLE_RATE = 16000`
- `makeCode(): string` ; `codeFrom(search: string): string | null`
- `usableVoice(step: Step): string | null` ; `publishBlocker(line: Line): string | null` ; `fingerprint(line: Line): string`
- `soundPaths(line: Line): string[]` ; `orphanSounds(candidates: string[], lines: Line[]): string[]`
- `encodeWav(samples: Float32Array, rate: number): ArrayBuffer`
- `type Published = { title: string; steps: { label: string; image: string | null; sound: string }[] }`
- `readPublished(data: unknown, base: string): Published | null`

- [ ] **Step 1: écrire les tests**

```ts
const step = (label: string, extra = {}) => ({ name: label, label, image: null, checked: true, ...extra });
const line = (steps: any[], title = 'Atelier') => readLine({ title, steps });
const voiced = step('je range', { voice: { path: 'u/brouillon/a.wav', label: 'je range' } });

test('code : 16 signes sans ambiguïté, jamais deux fois le même', () => {
  assert.match(makeCode(), /^[a-hj-km-np-z2-9]{16}$/);
  assert.notEqual(makeCode(), makeCode());
});
test('lien : absent, propre, recopié, tronqué', () => {
  assert.equal(codeFrom(''), null);
  assert.equal(codeFrom('?lire=abcdefgh23456789'), 'abcdefgh23456789');
  assert.equal(codeFrom('?lire=%20ABCDEFGH23456789%20'), 'abcdefgh23456789');
  assert.equal(codeFrom('?lire=abc'), '');
});
test('voix : suit les mots, survit au changement d’image', () => {
  assert.equal(usableVoice(line([voiced]).steps[0]), 'u/brouillon/a.wav');
  assert.equal(usableVoice({ ...line([voiced]).steps[0], label: 'je nettoie' }), null);
  const moved = placeImage(line([voiced]).steps, { word: 'x', url: 'v' }, 0);
  assert.equal(usableVoice(moved[0]), 'u/brouillon/a.wav');
});
test('publier : titre, 2 étapes, mots confirmés et non vides', () => {
  assert.ok(publishBlocker(line([step('a'), step('b')], ' ')));
  assert.ok(publishBlocker(line([step('a')])));
  assert.ok(publishBlocker(line([step('a'), step('b', { checked: false })])));
  assert.ok(publishBlocker(line([step('a'), step('  ')])));
  assert.equal(publishBlocker(line([step('a'), step('b')])), null);
});
test('empreinte : change avec ce que voit l’élève, pas avec le pied de page', () => {
  const base = line([step('a'), step('b')]);
  assert.equal(fingerprint(base), fingerprint({ ...base, footer: 'M2', format: 'cartes' }));
  assert.notEqual(fingerprint(base), fingerprint(line([step('a'), step('c')])));
  assert.notEqual(fingerprint(base), fingerprint(line([step('b'), step('a')])));
});
test('sons orphelins : ceux qu’aucune ligne ne cite', () => {
  assert.deepEqual(soundPaths(line([voiced, step('b')])), ['u/brouillon/a.wav']);
  assert.deepEqual(orphanSounds(['u/brouillon/a.wav', 'u/brouillon/z.wav'], [line([voiced])]), ['u/brouillon/z.wav']);
});
test('wav : en-tête 16 kHz mono 16 bits, coupé à 15 secondes', () => {
  const view = new DataView(encodeWav(new Float32Array(20 * 16000), 16000));
  assert.equal(view.byteLength, 44 + 15 * 16000 * 2);
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(24, true), 16000);
  assert.equal(new DataView(encodeWav(new Float32Array([2, -2]), 16000)).getInt16(44, true), 32767);
});
test('publication lue : rien d’externe, rien d’abîmé', () => {
  const base = 'https://s.example/storage/v1/object/public/';
  const ok = { title: 'T', steps: [{ label: 'a', image: `${base}i.png`, sound: `${base}s.mp3` }] };
  assert.deepEqual(readPublished(ok, base), ok);
  assert.equal(readPublished({ title: 'T', steps: [{ label: 'a', image: 'https://ailleurs/x.png', sound: `${base}s.mp3` }] }, base)?.steps[0].image, null);
  assert.equal(readPublished({ title: 'T', steps: [{ label: 'a', image: null, sound: 'https://ailleurs/x.mp3' }] }, base), null);
  assert.equal(readPublished(null, base), null);
  assert.equal(readPublished({ title: 'T', steps: [] }, base), null);
});
```

Ajouter dans `tests/ligne.test.ts` : `readLine` garde une `voice` bien formée et écarte une `voice` sans `path` ou sans `label` (clé absente).

- [ ] **Step 2:** `npm test` — Expected: FAIL (`src/lib/lecteur.ts` introuvable).
- [ ] **Step 3:** écrire `src/lib/lecteur.ts` (imports avec extension `.ts`). Alphabet du code : `abcdefghjkmnpqrstuvwxyz23456789`, via `crypto.getRandomValues`. Dans `ligne.ts` : `readLine` recopie `voice` valide ; `placeImage` part de `{ ...s }` pour la conserver. `publishBlocker` réutilise `printBlocker`.
- [ ] **Step 4:** `npm test` — Expected: PASS, 0 fail.
- [ ] **Step 5:** commit « Lecteur : logique de publication ».

### Task 2: Base et accès

**Files:** Create `supabase/migrations/20261223180000_picto_lecteur.sql`, `src/lib/publications.ts` · Modify `src/lib/voice.ts`

**Interfaces — Consumes:** tâche 1. **Produces:**
- `voice.ts` : `fetchVoice(text: string, speed: Speed): Promise<ArrayBuffer>` (extrait de `speak`, mêmes messages d'erreur).
- `type Publication = { code: string; source: string; data: Published; files: string[] }`
- `getPublication(ligneId: string): Promise<Publication | null>`
- `publish(ligneId: string, line: Line): Promise<Publication>`
- `unpublish(ligneId: string): Promise<void>`
- `uploadVoice(wav: ArrayBuffer): Promise<string>` ; `removeSounds(paths: string[]): Promise<void>` ; `soundUrl(path: string): string`
- `readByCode(code: string): Promise<Published | null>` (lève si le réseau manque)

- [ ] **Step 1:** écrire la migration.

```sql
-- Lecteur pas à pas : copies publiées des lignes du temps, et leurs sons.
create table if not exists public.picto_publications (
  code text primary key check (code ~ '^[a-z2-9]{16}$'),
  ligne_id uuid not null unique references public.picto_lignes(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null check (pg_column_size(data) <= 100000),
  source text not null,
  files text[] not null,
  published_at timestamptz not null default now()
);
alter table public.picto_publications enable row level security;

create policy "picto_publications_les_miennes" on public.picto_publications
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.picto_lignes l where l.id = ligne_id and l.user_id = (select auth.uid())));

revoke all on public.picto_publications from anon, authenticated;
grant select, insert, update, delete on public.picto_publications to authenticated, service_role;

-- Seule lecture sans compte : la copie d'un code connu. Impossible de lister.
create or replace function public.picto_lire(p_code text) returns jsonb
  language sql stable security definer set search_path = ''
  as $$ select data from public.picto_publications where code = p_code $$;
revoke all on function public.picto_lire(text) from public;
grant execute on function public.picto_lire(text) to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('picto-sons', 'picto-sons', true, 1048576, array['audio/wav', 'audio/mpeg'])
on conflict (id) do nothing;

create policy "picto_sons_les_miens" on storage.objects
  for all to authenticated
  using (bucket_id = 'picto-sons' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'picto-sons' and (storage.foldername(name))[1] = (select auth.uid())::text);
```

- [ ] **Step 2:** écrire `publications.ts`. Chemins : `<uid>/brouillon/<uuid>.wav` et `<uid>/publie/<code>/<uuid>.<wav|mp3>`. Ordre de `publish` :
  1. `publishBlocker` nul, sinon lever son message ;
  2. réunir tous les sons en mémoire (`usableVoice` → `download`, sinon `fetchVoice(label, 100)`) ;
  3. reprendre le code existant ou `makeCode()`, envoyer les sons ;
  4. `upsert(..., { onConflict: 'ligne_id' })` ;
  5. en cas d'échec aux points 3 ou 4, retirer les fichiers envoyés et lever ;
  6. après succès, retirer les anciens `files`.

  `unpublish` retire les fichiers d'abord, puis la ligne de table. `readByCode` = `rpc('picto_lire', { p_code })` puis `readPublished(data, `${VITE_SUPABASE_URL}/storage/v1/object/public/`)`.
- [ ] **Step 3:** build et typecheck dans `$B` — Expected: build OK, 3 erreurs de type inchangées.
- [ ] **Step 4:** commit « Lecteur : table, stockage et publication ».

La migration n'est pas exécutée ici (pas de Postgres local) : elle est contrôlée après application par JF (voir « Contrôles finaux »).

### Task 3: L'écran de l'élève

**Files:** Create `src/components/Lecteur.tsx` · Modify `src/App.tsx`, `src/plai-style.css`

**Interfaces — Consumes:** `codeFrom`, `readByCode`, `Published`. **Produces:** `Lecteur({ code }: { code: string })`.

- [ ] **Step 1:** `App.tsx` : si `codeFrom(location.search) !== null`, rendre `<Lecteur>` et `<DysToggle>` sans `AuthProvider`.
- [ ] **Step 2:** `Lecteur.tsx`.
  - États : chargement ; indisponible (code vide ou inconnu : message exact) ; hors connexion (« Pas de connexion. Vérifie le wifi. » + « Réessayer ») ; lecture ; fin (« Terminé » + « Recommencer »).
  - Tout est chargé avant l'affichage : images et sons en `blob` + `URL.createObjectURL`, libérés au démontage. Image en échec : le mot seul. Son en échec : état hors connexion.
  - Titre, « 2 / 4 », image, mot, puis « Précédent », « Écouter », « Suivant » (pictogramme et texte, 88 px de haut au moins). Aucun son ni passage automatique ; changer d'étape coupe le son.
  - Son : un seul `HTMLAudioElement`, `play()` appelé directement au toucher (nécessaire sur iPad).
  - Plein écran `100dvh`, lisible en portrait et paysage ; le bouton « Aa » ne couvre pas « Suivant ».
- [ ] **Step 3:** vérifier dans `$B` avec une page d'essai (`readByCode` remplacé par un bouchon) : captures Chrome headless à 768×1024 et 1024×768, plus un code inconnu — Expected: boutons entiers et visibles, rien ne se chevauche.
- [ ] **Step 4:** build ; commit « Lecteur : écran de l'élève ».

### Task 4: Le bloc de l'enseignant

**Files:** Create `src/components/LecteurEleves.tsx` · Modify `src/components/MesLignes.tsx`, `src/components/LigneBuilder.tsx`

**Interfaces — Consumes:** tâches 1 et 2. **Produces:** `LecteurEleves({ line, lineId, onChange, save, onPrintCards })` avec `onChange(update: (line: Line) => Line)`, `save(): Promise<string | null>`, `onPrintCards(cards: { url: string; title: string; image: string | null })`.

- [ ] **Step 1:** `MesLignes` : `save` renvoie l'id (ou `null`) et rend `LecteurEleves` sous la carte d'enregistrement. Après un enregistrement et après une suppression, retirer les sons orphelins (`orphanSounds` sur les chemins de l'ancienne version, contre toutes les lignes enregistrées et la ligne affichée ; échec silencieux). Suppression d'une ligne : `unpublish` puis `removeLine`.
- [ ] **Step 2:** `LecteurEleves`, carte « Lecteur pour les élèves », avec une aide d'une phrase.
  - `<details>` « Ma voix (facultatif) » : une ligne par étape (numéro, mot, « Enregistrer ma voix » / « Arrêter », « Réécouter », « Supprimer »). Un seul enregistrement à la fois, arrêt à 15 s, micro fermé ensuite et au démontage. Conversion : `decodeAudioData` → `OfflineAudioContext(1, n, 16000)` → `encodeWav`. L'étape est retrouvée par identité d'objet (elle a pu être déplacée).
  - Messages : micro refusé ou absent : « Le micro n'est pas accessible. Autorisez-le dans le navigateur, ou gardez la voix de Charline. » ; mot changé : « Le mot a changé : la voix de Charline sera utilisée. »
  - « Publier » (désactivé avec le motif de `publishBlocker`), qui appelle `save` puis `publish`. Après publication : le lien affiché, « Copier le lien », « Imprimer les cartes QR », « Mettre à jour », « Retirer la publication » (avec confirmation).
  - Échec de publication (réseau ou voix Azure) : « Publication impossible. » suivi du motif ; le brouillon et l'ancienne version restent tels quels.
  - Les deux messages exacts (lien visible par tous ; ancienne version) ; le second quand `publication.source !== fingerprint(line)`.
- [ ] **Step 3:** page d'essai dans `$B` (publications bouchonnées) : captures du bloc avant et après publication — Expected: boutons et messages présents. Enregistrement réel du micro : non vérifiable ici, à essayer par JF.
- [ ] **Step 4:** build, typecheck, `npm test` ; commit « Lecteur : publier depuis la ligne du temps ».

### Task 5: Les cartes QR

**Files:** Create `src/components/CartesQR.tsx` · Modify `src/components/LigneBuilder.tsx`, `src/plai-style.css`, `package.json`, `package-lock.json`

**Interfaces — Consumes:** `onPrintCards` de la tâche 4. **Produces:** `CartesQR({ url, title, image })`.

- [ ] **Step 1:** `npm install uqr --package-lock-only` (dépôt), `npm install` (`$B`).
- [ ] **Step 2:** `CartesQR` : portail `.tla-print`, A4 portrait, marge 10 mm, grille 2 × 2 de cartes identiques à découper : titre, première image, QR (`renderSVG(url)`, 60 mm), « Scanne pour écouter ». Aucun pied de page ni date.
- [ ] **Step 3:** `LigneBuilder` : tant que des cartes sont demandées, `CartesQR` remplace `LignePrint` ; lancer `window.print()` une fois l'image chargée (ou en échec), revenir à l'état normal sur `afterprint`.
- [ ] **Step 4:** PDF headless d'une page d'essai — Expected: 1 page, 4 cartes ; QR relu par `BarcodeDetector` égal au lien (sinon le signaler non vérifié). Vérifier que l'impression de la ligne ne change pas.
- [ ] **Step 5:** build ; commit « Lecteur : cartes QR à imprimer ».

---

## Contrôles finaux

1. `npm test`, build et typecheck sur la branche.
2. Revue de l'ensemble de la branche.
3. JF applique `20261223180000_picto_lecteur.sql` dans le projet `otiorljbujqzruulmqrs`.
4. Avec la clé publique : `picto_lire('aaaaaaaaaaaaaaaa')` rend `null` ; lire `picto_publications` est refusé ; lister `picto-sons` ne rend rien.
5. Accord de JF, fusion dans `main`, push, contrôle de la page en ligne.
6. Essai réel par JF (critère de réussite de la conception) : micro, iPad, Android, impression, scan, mise à jour.
7. Mettre à jour `memory/picto-lecture-session-prompt.md`.
