import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changeLabel, isPhotoPath, isEditable, applyEdits } from '../src/lib/changeView.ts';

test('changeLabel names a change path in plain French', () => {
  assert.equal(changeLabel('hours.mon'), 'Horaires · lundi');
  assert.equal(changeLabel('hero.title.fr'), 'Accueil · titre (fr)');
  assert.equal(changeLabel('offer.groups.0.items.2.price'), 'Prestations · groupe 1 · élément 3 · prix');
  assert.equal(changeLabel('news.1.text.fr'), 'Actualités · n°2 · texte (fr)');
  assert.equal(changeLabel('gallery.images.4.src'), 'Galerie · photo 5 · photo');
  assert.equal(changeLabel('brand.phone'), 'Coordonnées · téléphone');
  assert.equal(changeLabel('unknown.field_x'), 'unknown · field_x');
});

test('isPhotoPath: image and src leaves are photos, alt texts are not', () => {
  assert.equal(isPhotoPath('hero.image'), true);
  assert.equal(isPhotoPath('gallery.images.0.src'), true);
  assert.equal(isPhotoPath('shop.items.1.image'), true);
  assert.equal(isPhotoPath('hero.image_alt.fr'), false);
  assert.equal(isPhotoPath('hero.title.fr'), false);
});

test('isEditable: texts and numbers only, not whole items or removals', () => {
  assert.equal(isEditable('Bonjour'), true);
  assert.equal(isEditable(12), true);
  assert.equal(isEditable({ name: 'x' }), false);
  assert.equal(isEditable(undefined), false);
  assert.equal(isEditable(true), false);
});

test('applyEdits replaces the edited texts, keeps the rest, checks numbers', () => {
  const changes = [
    { path: 'hero.title.fr', before: 'A', after: 'B' },
    { path: 'availability.items.0.places', before: 3, after: 4 },
    { path: 'news.2', before: undefined, after: { title: { fr: 'x' } } },
  ];
  const out = applyEdits(changes, { 0: '  Bon titre ', 1: '6', 2: 'ignored' });
  assert.deepEqual(out, [
    { path: 'hero.title.fr', before: 'A', after: 'Bon titre' },
    { path: 'availability.items.0.places', before: 3, after: 6 },
    { path: 'news.2', before: undefined, after: { title: { fr: 'x' } } },
  ]);
  assert.notEqual(out[0], changes[0]);
  assert.equal(changes[0].after, 'B');
  assert.throws(() => applyEdits(changes, { 1: 'beaucoup' }), /nombre/);
  assert.deepEqual(applyEdits(changes, {}), changes);
});
