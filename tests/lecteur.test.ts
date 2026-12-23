import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeImage, readLine } from '../src/lib/ligne.ts';
import {
  codeFrom, encodeWav, fingerprint, makeCode, orphanSounds, publishBlocker, readProgress, readPublished, soundPaths, staleDrafts, usableVoice,
} from '../src/lib/lecteur.ts';

const step = (label: string, extra = {}) => ({ name: label, label, image: null, checked: true, ...extra });
const line = (steps: unknown[], title = 'Atelier') => readLine({ title, steps });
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
  const outside = { title: 'T', steps: [{ label: 'a', image: 'https://ailleurs/x.png', sound: `${base}s.mp3` }] };
  assert.equal(readPublished(outside, base)?.steps[0].image, null);
  assert.equal(readPublished({ title: 'T', steps: [{ label: 'a', image: null, sound: 'https://ailleurs/x.mp3' }] }, base), null);
  assert.equal(readPublished(null, base), null);
  assert.equal(readPublished({ title: 'T', steps: [] }, base), null);
});

test('brouillons oubliés : non cités et vieux de plus d’un jour', () => {
  const now = Date.parse('2026-12-23T12:00:00Z');
  const old = '2026-12-21T12:00:00Z';
  const files = [
    { path: 'u/brouillon/a.wav', createdAt: old },
    { path: 'u/brouillon/z.wav', createdAt: old },
    { path: 'u/brouillon/neuf.wav', createdAt: '2026-12-23T11:00:00Z' },
  ];
  assert.deepEqual(staleDrafts(files, [line([voiced])], now), ['u/brouillon/z.wav']);
});

test('dans l’ordre : option gardée, visible dans l’empreinte et la copie publiée', () => {
  const base = line([step('a'), step('b')]);
  const ordered = readLine({ ...base, ordre: true });
  assert.equal(ordered.ordre, true);
  assert.equal('ordre' in base, false);
  assert.equal(fingerprint(base), JSON.stringify(['Atelier', [['a', null, null], ['b', null, null]]]));
  assert.notEqual(fingerprint(base), fingerprint(ordered));
  const url = 'https://s.example/';
  const data = { title: 'T', ordre: true, steps: [{ label: 'a', image: null, sound: `${url}s.mp3` }] };
  assert.equal(readPublished(data, url)?.ordre, true);
});

test('avancement : repris pendant une heure, pour la même version seulement', () => {
  const now = 10_000_000;
  const saved = (extra = {}) => JSON.stringify({ version: 'v', done: 2, at: now - 60_000, ...extra });
  assert.equal(readProgress(saved(), 'v', 5, now), 2);
  assert.equal(readProgress(saved(), 'autre', 5, now), 0);
  assert.equal(readProgress(saved({ at: now - 3_700_000 }), 'v', 5, now), 0);
  assert.equal(readProgress(saved({ done: 9 }), 'v', 5, now), 5);
  assert.equal(readProgress(saved({ done: -1 }), 'v', 5, now), 0);
  assert.equal(readProgress(null, 'v', 5, now), 0);
  assert.equal(readProgress('abîmé', 'v', 5, now), 0);
});
