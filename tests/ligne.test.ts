import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chunk, fromTemplate, layout, lineImages, moveStep, placeImage, printBlocker, readLine } from '../src/lib/ligne.ts';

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

test('découpage en rangées', () => {
  assert.deepEqual(chunk([1, 2, 3, 4, 5, 6, 7], 5), [[1, 2, 3, 4, 5], [6, 7]]);
});

test('choisir une image : les cases vides se remplissent avant d’en ajouter une', () => {
  const card = { word: 'lire', url: 'u' };
  const two = fromTemplate(['', ''], []);
  const filled = placeImage(two, card, null);
  assert.equal(filled.length, 2);
  assert.deepEqual(filled[0], { name: 'lire', label: 'lire', image: 'u', checked: false });
  assert.equal(placeImage([filled[0]], card, null).length, 2);
});

test('changer l’image : les mots de l’enseignant restent, le mot prérempli suit la carte', () => {
  const card = { word: 'ranger', url: 'v' };
  const mine = { name: 'lire', label: 'on lit', image: 'u', checked: true };
  assert.equal(placeImage([mine], card, 0)[0].label, 'on lit');
  assert.equal(placeImage([{ ...mine, label: 'lire', checked: false }], card, 0)[0].label, 'ranger');
});

test('ligne complète : rien n’est ajouté', () => {
  const full = readLine({ steps: Array(15).fill({ name: 'a', image: 'u' }) }).steps;
  assert.equal(placeImage(full, { word: 'b', url: 'v' }, null).length, 15);
});

test('impression : refusée tant qu’un mot n’est pas confirmé', () => {
  const step = { name: 'a', label: 'a', image: 'u', checked: true };
  assert.equal(printBlocker([step]), 'Il faut au moins 2 étapes.');
  assert.equal(printBlocker([step, { ...step, checked: false }]), 'Confirmez d’abord les mots marqués « à vérifier ».');
  assert.equal(printBlocker([step, step]), null);
});

test('ligne du temps : les 5 pictos dessinés ne sont pas proposés', () => {
  const words = ['Récréation (dessin)', 'Va aux toilettes', 'Viens au coin regroupement',
    'Viens à l’atelier', "viens à l'atelier colorier", 'Récréation', 'Toilettes'];
  const images = words.map((word) => ({ word, url: word }));
  assert.deepEqual(lineImages(images).map((i) => i.word), ['Récréation', 'Toilettes']);
});

test('voix gardée si complète, écartée sinon', () => {
  const read = (voice: unknown) => readLine({ steps: [{ voice }] }).steps[0];
  assert.deepEqual(read({ path: 'p', label: 'l' }).voice, { path: 'p', label: 'l' });
  assert.equal('voice' in read({ path: 'p' }), false);
  assert.equal('voice' in read(undefined), false);
});
