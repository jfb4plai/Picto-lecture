# Picto Lecture : onglet « Ligne du temps » (conception, 2026-12-23)

Statut : à valider.

## Intention

Un enseignant compose une séquence horizontale avec les images de la banque Consignes, écrit ses propres mots, puis l'imprime pour sa classe. But : l'élève voit ce qui vient maintenant et ensuite, et agit plus seul. Public premier : maternelle, début du primaire, spécialisé.

## Objectifs

- Composer une ligne de 2 à 15 étapes, de gauche à droite.
- Deux impressions : **bande fixe** (à afficher) et **cartes mobiles** (bande vide + cartes à découper, avec case « Fini »).
- Enregistrer et rouvrir ses lignes.
- Alimenter la banque Consignes avec les images de `tla-consignes/`, rangées par catégorie.

## Hors champ (version 1)

Mode tablette et case cochée à l'écran ; semainier ; durées et minuteur ; génération d'images ; génération de texte par IA ; variantes d'une même scène par personnage ; export Word.

## Ce qui serait un échec

Une ligne toute faite imprimée sans que l'enseignant l'ait regardée ; des images trop petites pour un jeune élève ; un nom d'élève demandé quelque part ; un tableau TLA existant modifié.

## Approches envisagées

| Approche | Pour | Contre |
|---|---|---|
| **Onglet dans Picto Lecture** (choisie par JF) | comptes, banque, voix, impression déjà là | catégories et envoi des cartes à ajouter |
| App séparée | interface plus simple | second outil à maintenir |
| Bandes imprimées par script, sans app | essai en classe très rapide | l'enseignant ne compose rien |

Choisi par JF aussi : les deux impressions (bande fixe et cartes mobiles).

## Parcours

1. Onglet « Ligne du temps », à côté d'« Histoire » et « Tableau (TLA) ».
2. « Mes lignes » : ouvrir, supprimer, nouvelle.
3. Titre, puis départ : Arrivée, Atelier autonome, Maintenant / ensuite, ou Vide.
4. « Ajouter une étape » : choisir une catégorie (ou chercher un mot), cliquer une image.
5. Sous chaque image : le mot, à écrire ou confirmer ; marqué « à vérifier » tant qu'il n'a pas été confirmé. Boutons déplacer à gauche, à droite, retirer. Écouter (voix Charline).
6. Choisir « Bande fixe » ou « Cartes mobiles », puis imprimer ou enregistrer en PDF.

Chaque champ a label, exemple et texte d'aide, comme dans l'onglet TLA.

## Impression (A4 paysage, marge 10 mm)

- 5 étapes par ligne au plus ; au-delà, ligne suivante, numérotation continue. Images d'environ 47 mm de côté ; 2 ou 3 étapes : agrandies, 90 mm au plus.
- **Bande fixe** : titre, numéro, image, mot, flèche entre les étapes, pied de page et date.
- **Cartes mobiles** : d'abord la bande à cases numérotées vides avec flèches et une case « Fini » ; ensuite les cartes (numéro absent, image et mot) à la taille exacte des cases, avec traits de découpe.
- Saut de page propre : aucune case coupée.
- Crédit : « Images : banque Consignes PLAI, Pôle territorial de Liège, générées par IA. »

## Banque Consignes

- Migration : `picto_images.category text` (facultatif, 60 caractères au plus).
- Envoi groupé : la page admin lit la catégorie dans le nom du fichier, `Catégorie__Nom de la carte.jpg`. Champ catégorie modifiable avant publication. Sans `__`, comportement actuel.
- Un script dans `tla-consignes/` prépare le dossier à envoyer depuis `index-images.csv` : sans les 10 illustrations (personnages non conformes) ni les 6 bandes déjà assemblées, noms rendus uniques (« associer ombre », « associer chiffre », « associer mots », « je dis merci », « je dis pardon », « récréation dessin »).
- L'envoi lui-même est fait par JF, connecté en admin.
- Effet sur le TLA : sa recherche dans Consignes montrerait toute la banque ; la limiter aux 24 images les plus proches.

## Données

Table `picto_lignes` : `id`, `user_id` (défaut `auth.uid()`), `title` (1 à 120), `data` jsonb (taille bornée), `created_at`, `updated_at`. RLS `user_id = auth.uid()`, grants `authenticated` et `service_role`, rien pour `anon`. Aucune donnée d'élève.

## Code

- `src/lib/ligne.ts` : modèle, lecture tolérante d'une ligne enregistrée, découpage en rangées et tailles (fonctions pures, testées).
- `src/lib/lignes.ts` : enregistrer, lister, supprimer.
- `src/components/LigneBuilder.tsx` : composition et impression.
- `consignes.ts`, `ConsignesAdmin.tsx` : catégorie. `Dashboard.tsx` : onglet. `plai-style.css` : styles d'impression.

## Vérification

Tests des fonctions pures ; `npx vite build` et `npm run typecheck` ; aperçu avant impression des deux formats (2, 5, 7 et 15 étapes) ; un TLA existant inchangé. L'essai avec des élèves reste à faire par l'enseignant : rien n'est encore testé en classe.

## Appuis

RISS : Cam 2015 (dumas-01331238), frise en photos en 1re maternelle, mémoire d'une classe ; Vaillant et al. 2009 (halshs-01689896), un pictogramme s'apprend. Aucune source trouvée sur le nombre idéal d'étapes : les 5 par ligne sont un choix de mise en page. L'app n'affiche aucune référence.

## Choix faits par Claude, à contrôler

- 15 étapes au plus, 5 par ligne.
- Mot prérempli avec le nom de la carte, puis à confirmer.
- Seules les images de la banque Consignes (pas ARASAAC ni Sclera).
- Les illustrations de `serie-horaire/` ne sont pas envoyées.
- La migration SQL est appliquée dans l'éditeur Supabase, comme fichier versionné.
