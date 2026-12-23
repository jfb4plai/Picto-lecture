# Ligne du temps : plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Onglet « Ligne du temps » dans Picto Lecture : composer une séquence horizontale avec la banque Consignes, l'enregistrer, l'imprimer en bande fixe ou en cartes mobiles.

**Architecture:** Logique pure dans `src/lib/ligne.ts` (testée avec Node), écran `LigneBuilder`, impression isolée dans `LignePrint` (portail vers `body`, comme le TLA). La banque Consignes gagne un champ catégorie et un envoi groupé.

**Tech Stack:** React 18, Vite 5, TypeScript, Supabase v2, `node --test` (Node 26, TypeScript lu directement, aucune dépendance ajoutée).

**Spec:** `docs/superpowers/specs/2026-12-23-ligne-du-temps-design.md`

## Global Constraints

- 2 à 15 étapes ; 5 par ligne au plus ; A4 paysage, marge 10 mm (zone 277 × 188 mm) ; images de 90 mm au plus, environ 47 mm à 5 par ligne.
- Crédit imprimé, mot pour mot : « Images : banque Consignes PLAI, Pôle territorial de Liège, générées par IA. »
- Aucun nom d'élève demandé ; chaque champ a label, exemple (placeholder) et texte d'aide.
- Table `picto_lignes`, RLS `user_id = auth.uid()`, grants `authenticated` et `service_role`, rien pour `anon`.
- Images : banque Consignes seulement. Les tableaux TLA existants ne changent pas.
- Fichiers chargés par les tests : imports avec extension `.ts` (comme `src/lib/tla.ts`).
- Branche `feat/ligne-du-temps` ; commits fichier par fichier ; aucun push ni fusion sans accord de JF ; `npx vite build` avant tout push.

## Review Focus

- Code déployé avant la migration : `listImages` demanderait une colonne absente et la banque Consignes du TLA tomberait. Appliquer le SQL d'abord (tâche 2, étape 1).
- Image retirée de la banque après enregistrement d'une ligne : la case montre le nom de la carte, pas une image cassée (tâche 4).
- Ligne enregistrée abîmée ou de plus de 15 étapes : lue sans erreur, tronquée à 15 (test tâche 1).
- Mot très long : il passe à la ligne dans sa case, sans pousser la mise en page (tâche 5).
- Page rechargée avant enregistrement : la ligne en cours est retrouvée (tâche 4).

---

### Task 1: Modèle et mise en page

**Files:**
- Create: `src/lib/ligne.ts`
- Test: `tests/ligne.test.ts`
- Modify: `package.json` (script `"test": "node --test tests/*.test.ts"`)

**Interfaces — Produces:**
- `MAX_STEPS = 15`, `PER_ROW = 5`
- `type Format = 'bande' | 'cartes'`
- `type Step = { name: string; label: string; image: string | null; checked: boolean }`
- `type Line = { title: string; steps: Step[]; footer: string; format: Format }`
- `readLine(stored: unknown): Line`
- `layout(count: number, format: Format): { perRow: number; side: number; rowsPerPage: number; cardRowsPerPage: number }`
- `chunk<T>(items: T[], size: number): T[][]`
- `moveStep(steps: Step[], from: number, delta: -1 | 1): Step[]`
- `TEMPLATES: Record<string, string[]>`
- `fromTemplate(names: string[], images: { word: string; url: string }[]): Step[]`

- [ ] **Step 1: Créer la branche** : `git switch -c feat/ligne-du-temps`

- [ ] **Step 2: Écrire les tests** (`node:test`, `node:assert/strict`)

```ts
test('tailles : 5 par ligne, 90 mm au plus', () => {
  assert.deepEqual(layout(5, 'bande'), { perRow: 5, side: 47, rowsPerPage: 2, cardRowsPerPage: 3 });
  assert.deepEqual(layout(2, 'bande'), { perRow: 2, side: 90, rowsPerPage: 1, cardRowsPerPage: 1 });
  assert.equal(layout(15, 'bande').perRow, 5);
});
test('cartes mobiles : la case Fini compte dans la largeur', () => {
  assert.equal(layout(2, 'cartes').perRow, 3);
  assert.equal(layout(2, 'cartes').side, 85);
});
test('lecture tolérante', () => {
  assert.deepEqual(readLine(null), { title: '', steps: [], footer: '', format: 'bande' });
  assert.equal(readLine({ steps: Array(20).fill({}) }).steps.length, 15);
  assert.deepEqual(readLine({ steps: [{ label: 3 }] }).steps[0], { name: '', label: '', image: null, checked: false });
});
test('déplacer : les bords ne bougent pas', () => {
  const s = readLine({ steps: [{ name: 'a' }, { name: 'b' }] }).steps;
  assert.deepEqual(moveStep(s, 0, 1).map((x) => x.name), ['b', 'a']);
  assert.deepEqual(moveStep(s, 0, -1), s);
});
test('modèle : accents ignorés, carte absente laissée vide', () => {
  const [a, b] = fromTemplate(['se laver les mains', 'inconnue'], [{ word: 'Se laver les mains', url: 'u' }]);
  assert.deepEqual(a, { name: 'se laver les mains', label: 'se laver les mains', image: 'u', checked: false });
  assert.equal(b.image, null);
});
```

- [ ] **Step 3:** `npm test` — attendu : échec (module absent).

- [ ] **Step 4: Implémenter.** Calcul de `layout` :

```ts
const columns = clamp(format === 'cartes' ? count + 1 : count, 1, PER_ROW);
const side = Math.min(90, Math.floor((277 - (columns - 1) * 10) / columns)); // flèche 8 mm + 2 mm
const row = side + 12 + 4; // mot, puis espace entre rangées
rowsPerPage = Math.max(1, Math.floor((157 + 4) / row));      // 31 mm d'en-tête et de pied
cardRowsPerPage = Math.max(1, Math.floor((188 + 4) / row));
```

`TEMPLATES` :
- `Arrivée` : dire bonjour, ranger le manteau, ranger le cartable, mettre les chaussons, se laver les mains
- `Atelier autonome` : je prends mon plateau ou ma boîte, je regarde le modèle, je fais mon travail, je vérifie, je range le matériel
- `Maintenant / ensuite` : `['', '']`
- `Vide` : `[]`

Comparaison des noms avec `normalizeWord` de `./banks.ts`. `label` limité à 60 caractères, `title` à 120, `footer` à 150.

- [ ] **Step 5:** `npm test` — attendu : 5 tests passent.
- [ ] **Step 6:** Commit `src/lib/ligne.ts tests/ligne.test.ts package.json` — « Ligne du temps : modèle et mise en page ».

### Task 2: Banque Consignes avec catégories

**Files:**
- Create: `supabase/migrations/20261223100000_picto_categories_et_lignes.sql`
- Modify: `src/lib/banks.ts`, `src/lib/consignes.ts`, `src/components/ConsignesAdmin.tsx`, `src/components/TlaBuilder.tsx:136`
- Test: `tests/banks.test.ts`

**Interfaces — Produces:**
- `parseFileName(file: string): { category: string; word: string }`
- `type OwnImage = { id: string; word: string; path: string; url: string; category: string | null }`
- `publishImage(file: File, word: string, category: string): Promise<void>`

- [ ] **Step 1: Migration.** Vérifier d'abord, depuis la racine du workspace : `grep -rIn "picto_lignes" --include=*.sql --exclude-dir=node_modules .` (attendu : rien). Le fichier contient : `alter table public.picto_images add column if not exists category text check (char_length(category) <= 60);` puis `picto_lignes`, sur le modèle exact de `20261214160000_picto_tableaux.sql` (mêmes colonnes, contraintes, RLS, index `picto_lignes_user`, policy `picto_lignes_les_miennes`, revoke et grants). Donner le SQL à JF pour l'éditeur Supabase. **La tâche 6 attend sa confirmation.**

- [ ] **Step 2: Tests**

```ts
test('catégorie lue dans le nom du fichier', () => {
  assert.deepEqual(parseFileName('Horaire - Rituels__Jour de la semaine.jpg'),
    { category: 'Horaire - Rituels', word: 'jour de la semaine' });
});
test('sans double soulignement : comportement actuel', () => {
  assert.deepEqual(parseFileName('01-lave-toi-les-mains.png'), { category: '', word: 'lave toi les mains' });
});
test('accents décomposés par macOS recomposés', () => {
  assert.equal(parseFileName('Activite\u0301s__a.png').category, 'Activités');
});
```

- [ ] **Step 3:** `npm test` — attendu : échec (`parseFileName` absent).
- [ ] **Step 4:** Implémenter `parseFileName` dans `banks.ts` (le mot passe par `wordFromFile`). `listImages` sélectionne `category` ; `publishImage` l'enregistre (`category.trim() || null`).
- [ ] **Step 5:** `ConsignesAdmin` : un champ « Catégorie » par image en attente (placeholder « Horaire - Rituels », aide « Range l'image dans la liste de la ligne du temps. Laissez vide si aucune. »), prérempli par `parseFileName`. Mettre à jour l'aide de l'envoi avec la forme `Catégorie__Nom de la carte.jpg`.
- [ ] **Step 6:** `TlaBuilder.search` : `setResults(images.slice(0, 24))`.
- [ ] **Step 7:** `npm test && npm run typecheck` — attendu : tout passe.
- [ ] **Step 8:** Commit des fichiers de la tâche — « Banque Consignes : catégories ».

### Task 3: Dossier d'envoi des cartes

**Files (dossier `claude-workspace/tla-consignes/`, hors dépôt, sans commit):**
- Create: `preparer-envoi.py` → dossier `envoi-banque/`

**Interfaces — Consumes:** forme `Catégorie__Nom de la carte.ext` (tâche 2), noms de `TEMPLATES` (tâche 1).

- [ ] **Step 1:** Écrire le script (lit `index-images.csv`, copie les fichiers, ne touche aux originaux). Règles :
  - exclure le style `illustration` et les fichiers de `serie-photo/sequences/` ;
  - ` / ` et `/` deviennent ` ou ` dans les noms, ` et ` dans les catégories ;
  - `027-associer-a/b/c` → « Associer (ombre) », « (chiffre) », « (mots) » ;
  - `009-je-dis-merci` / `-pardon` → « Je dis merci », « Je dis pardon » ;
  - les 5 pictos de `serie/` → « Récréation (dessin) », « Va aux toilettes », « Viens à l'atelier colorier », « Viens à l'atelier », « Viens au coin regroupement ».
  - Le script s'arrête si deux noms donnent la même clé (sans accents, casse, tirets ni apostrophes) ou si un nom des modèles manque.
- [ ] **Step 2:** `python3 -I preparer-envoi.py` — attendu : 196 fichiers, aucune collision.

### Task 4: Onglet de composition et enregistrement

**Files:**
- Create: `src/lib/lignes.ts`, `src/components/LigneBuilder.tsx`, `src/components/MesLignes.tsx`
- Modify: `src/components/Dashboard.tsx`

**Interfaces:**
- Consumes: tâche 1 ; `listImages`, `OwnImage` (tâche 2) ; `speak(text, 100)` de `lib/voice`.
- Produces: `listLines()`, `saveLine(id: string | null, line: Line): Promise<string>`, `removeLine(id: string)` ; `LigneBuilder` (sans props) rend `<LignePrint line={line} date={date} />` (tâche 5).

- [ ] **Step 1:** `lignes.ts` sur le modèle de `tableaux.ts`, table `picto_lignes`.
- [ ] **Step 2:** `MesLignes` sur le modèle de `MyBoards` (mêmes messages avec « ligne », clé `picto-ligne-ouverte`), props `{ line, onOpen }`.
- [ ] **Step 3:** `LigneBuilder`, dans l'ordre du parcours de la spec :
  - ligne en cours gardée dans `localStorage` (`picto-ligne`), relue avec `readLine` ;
  - titre ; départ par `TEMPLATES` (confirmation si des étapes existent) ;
  - « Ajouter une étape » : liste des catégories (« Sans catégorie » pour les images qui n'en ont pas) et recherche par mot (`normalizeWord`) ; désactivé à 15 ;
  - étapes en rangée de gauche à droite avec flèches : image, champ mot (badge « à vérifier » tant que non confirmé ; bouton « Mot vérifié »), déplacer, retirer, Écouter, changer d'image ;
  - image en échec de chargement ou absente : case avec le nom de la carte ;
  - format « Bande fixe » / « Cartes mobiles », pied de page, date du jour, bouton « Imprimer ou enregistrer en PDF » désactivé sous 2 étapes ;
  - banque vide ou injoignable : message clair.
- [ ] **Step 4:** `Dashboard` : troisième onglet `['ligne', 'Ligne du temps']`, monté seulement quand il est actif (un seul portail d'impression à la fois).
- [ ] **Step 5:** `npm run typecheck && npx vite build` — attendu : sans erreur (après la tâche 5).
- [ ] **Step 6:** Commit après la tâche 5.

### Task 5: Impression

**Files:**
- Create: `src/components/LignePrint.tsx`
- Modify: `src/plai-style.css` (classes `ligne-*`, sans toucher aux règles `tla-*`)

**Interfaces — Produces:** `LignePrint({ line, date }: { line: Line; date: string })`, portail vers `document.body`, racine `tla-print ligne-print`.

- [ ] **Step 1:** Composant. `.ligne-print` : `display: block`, hauteur libre, `overflow: visible` ; une `div.ligne-page` par page avec `break-after: page` (sauf la dernière) ; `@page A4 landscape 10mm`. Tailles en mm depuis `layout`.
  - Bande fixe : logo et titre, rangées de `perRow` (numéro, image, mot, flèche entre étapes, y compris en fin de rangée qui continue), pied, date, crédit.
  - Cartes mobiles : pages « bande » (cases numérotées vides, flèches, puis case « Fini »), ensuite pages « cartes » (image et mot, sans numéro, bord en tirets de découpe), même largeur et hauteur que les cases.
  - Mot : `overflow-wrap: anywhere`, deux lignes dans 12 mm, corps réduit au-delà de 24 caractères.
- [ ] **Step 2:** Page d'essai temporaire (non commitée) qui rend `LignePrint` avec de fausses données, ouverte avec `vite` en local ; contrôler à l'aperçu PDF les deux formats à 2, 5, 7 et 15 étapes : aucune case coupée, aucune page blanche, côtés mesurés conformes à `layout`. Supprimer la page d'essai.
- [ ] **Step 3:** `npm test && npm run typecheck && npx vite build` — attendu : tout passe.
- [ ] **Step 4:** Commit des fichiers des tâches 4 et 5 — « Onglet Ligne du temps ».

### Task 6: Recette avec JF

- [ ] **Step 1:** Confirmer que la migration est appliquée ; `npx vercel dev` (la voix passe par `/api`).
- [ ] **Step 2:** JF, connecté en admin, envoie `tla-consignes/envoi-banque/`.
- [ ] **Step 3:** JF compose une ligne, l'enregistre, la rouvre, imprime les deux formats ; vérifier qu'un tableau TLA enregistré s'affiche comme avant.
- [ ] **Step 4:** Fusion dans `main` et push seulement sur accord de JF.
