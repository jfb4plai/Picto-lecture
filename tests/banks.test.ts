import { test } from 'node:test';
import assert from 'node:assert/strict';
import { imageRow, parseFileName } from '../src/lib/banks.ts';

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

test('envoi sans catégorie : celle déjà enregistrée n’est pas effacée', () => {
  assert.deepEqual(imageRow(' Lire ', 'lire', 'p.png', ''), { word: 'Lire', key: 'lire', path: 'p.png' });
  assert.equal(imageRow('Lire', 'lire', 'p.png', ' Verbes ').category, 'Verbes');
});
