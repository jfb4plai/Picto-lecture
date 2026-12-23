# Lecteur pas à pas (ligne publiée) — conception

Date : 2026-12-23. Approche choisie par JF : A, ligne publiée.

## Pourquoi

À un atelier, un groupe doit pouvoir retrouver la consigne sans l'enseignant : une image, ses mots, la voix au toucher, une étape à la fois. La tablette se promène avec le groupe ; la carte porte un QR code (et, si souhaité, une puce NFC avec le même lien).

## Buts

- Publier une ligne du temps enregistrée et obtenir un lien et une carte QR à imprimer.
- L'élève lit la consigne sans compte, sur iPad ou tablette Android.
- La voix : Charline par défaut, ou celle de l'enseignant, étape par étape.
- Une carte imprimée reste valable après correction de la ligne (« Mettre à jour »).

## Non-buts

Vidéo ou défilement automatique, enregistrement de la voix des élèves, suivi ou statistiques, fonctionnement sans aucune connexion, écriture des puces NFC depuis l'app.

## Anti-buts

- L'élève doit lire du texte pour savoir où toucher.
- Un nom d'élève ou de classe visible par le lien.
- La carte cesse de fonctionner après une modification.
- L'enseignant publie des mots qu'il n'a pas relus.

## Contraintes

- React + Vite + TS, Supabase `otiorljbujqzruulmqrs`, tables préfixées `picto_`, RLS et GRANT explicites.
- La migration est appliquée par JF avant tout déploiement.
- La clé Azure reste côté serveur ; `/api/tts` reste réservé aux comptes connectés (100 caractères au plus).
- Pas de routeur dans l'app : le lien est `/?lire=<code>`, traité avant la connexion.
- `npx vite build` réussi avant tout push ; guidage sur chaque champ ; texte de 16 px au moins.

## Approches

| Approche | Pour | Contre |
|---|---|---|
| A. Ligne publiée (retenue) | carte durable, 15 étapes, voix de l'enseignant | migration, lien lisible par qui le possède |
| B. Tout dans le QR | pas de base à changer | réimprimer à chaque changement, environ 8 étapes, voix de la tablette |
| Fichier copié sur chaque tablette | hors connexion | manipulation lourde, surtout sur iPad |

## Ce que voit l'élève

```
┌───────────────────────────┐
│  Atelier autonome   2 / 4 │
│        [ image ]          │
│   Je regarde le modèle    │
│  [◀]   [ Écouter ]   [▶]  │
└───────────────────────────┘
```

- Boutons larges avec pictogramme. Aucun son ni passage automatique.
- Après la dernière étape : « Terminé » et « Recommencer ».
- Toutes les images et tous les sons sont chargés à l'ouverture : le wifi ne sert qu'au scan.
- Seuls le titre et les étapes sont montrés, jamais le pied de page ni la date.
- Lien inconnu ou retiré : « Cette consigne n'est plus disponible. Demande à ton enseignant. »
- Image retirée de la banque : le mot reste affiché à sa place.

## Ce que fait l'enseignant

Dans « Ligne du temps », un bloc « Lecteur pour les élèves » :

1. « Publier » : disponible si la ligne a un titre et au moins 2 étapes, tous les mots confirmés. Publier enregistre la ligne.
2. Avant de publier, pour chaque étape : « Enregistrer ma voix » (15 secondes au plus), « Réécouter », « Supprimer ». Sans enregistrement, la voix de Charline est préparée à la publication.
3. Après publication : « Copier le lien », « Imprimer les cartes QR », « Mettre à jour », « Retirer la publication ».

Texte sous le bouton : « Toute personne qui a le lien peut voir cette consigne. N'y mettez aucun nom d'élève. »

Une modification non publiée est signalée : « Les élèves voient encore l'ancienne version. »

Carte QR : une page A4 avec 4 cartes identiques (titre, première image, QR, « Scanne pour écouter »).

## Données et accès

- La ligne publiée est une copie figée (titre, et pour chaque étape mot, image, son), distincte du brouillon.
- Le code du lien : au moins 12 caractères tirés au hasard, conservé à chaque mise à jour.
- Lecture anonyme par une seule fonction qui rend la copie d'un code donné. Aucune lecture anonyme de table : on ne peut pas lister les publications.
- Sons dans un stockage à adresses non devinables, écrits et supprimés par leur seul propriétaire.
- « Retirer la publication » et la suppression d'une ligne effacent la copie et ses sons. Le code n'est pas réattribué.

## Erreurs

- Micro refusé : message, et la voix de Charline reste possible.
- La voix Azure échoue à la publication : rien n'est publié, l'ancienne version reste en place.
- Publication sans connexion : message, le brouillon est intact.

## Choix faits par Claude (à corriger si besoin)

1. Un enregistrement vaut pour les mots affichés au moment où il est fait : si le mot change, l'app le signale et utilise Charline jusqu'à un nouvel enregistrement.
2. Les sons enregistrés sont lisibles sur iPad et Android (format commun, par exemple WAV mono 16 kHz).
3. 4 cartes par page A4.
4. La puce NFC se programme avec une application tierce, à partir du lien copié.
5. La publication suit la ligne enregistrée : « Enregistrer une copie » crée une ligne non publiée.

## Laissé au constructeur

Noms des tables et fonctions (préfixe `picto_`), bibliothèque de QR code, mise en forme.

## Appui scientifique (RISS), limité

- dumas-05317708 (Guilbert, 2025, mémoire de M2) : rapporte que les pauses imposées aident surtout à faible mémoire de travail et que le bouton pause est peu utilisé.
- tel-02020680 (Biard, 2019, thèse) : segmentation et contrôle du rythme dans des vidéos de procédures médicales.

Publics adultes ou plus âgés : indice pour le choix « une étape à la fois », pas une preuve pour les élèves visés. Aucune référence n'est affichée dans l'app.

## Critère de réussite

JF publie « Atelier autonome », imprime la carte, la scanne avec un iPad et une tablette Android sans compte, entend chaque étape (dont une avec sa voix), corrige un mot, met à jour, et la même carte montre la correction.

## Ajout du 2026-12-23 : « À faire dans l'ordre » (au choix par ligne, choix de JF)

Case à cocher avant la publication. Cochée : l'élève touche « Fait » pour avancer, ne peut pas sauter une étape, peut revenir en arrière ; les étapes faites sont cochées en haut ; « Recommencer » remet à zéro. L'avancement reste sur la tablette (rien n'est envoyé), une heure au plus, et repart de zéro après « Mettre à jour » (choix de Claude). L'app ne vérifie pas que le travail est fait.
