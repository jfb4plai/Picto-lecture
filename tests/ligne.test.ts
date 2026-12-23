import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chunk, fromTemplate, layout, moveStep, readLine } from '../src/lib/ligne.ts';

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
