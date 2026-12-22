const test = require('node:test');
const assert = require('node:assert');
const Store = require('../web/store.js');

const sample = { name: 'Sample' };
const load = (saved, legacy) => Store.load(saved, legacy, sample, 'https://default/');

test('the card saved by earlier versions is carried over', () => {
  const legacy = JSON.stringify({ card: { name: 'Aïcha', company: 'Acme', style: 'business' }, base: 'https://x/', mode: 'contact' });
  const s = load(null, legacy);
  assert.strictEqual(s.cards.length, 1);
  assert.strictEqual(Store.active(s).card.name, 'Aïcha');
  assert.strictEqual(Store.active(s).card.style, 'business');
  assert.strictEqual(s.base, 'https://x/');
  assert.strictEqual(s.mode, 'contact');
});

test('first start and damaged data give one usable card', () => {
  for (const s of [load(null, null), load('{oops', 'null'), load('{"cards":[null]}', null)]) {
    assert.strictEqual(s.cards.length, 1);
    assert.strictEqual(Store.active(s).card.name, 'Sample');
    assert.strictEqual(s.base, 'https://default/');
  }
  assert.strictEqual(load('{oops', '{"card":{"name":"Old"}}').cards[0].card.name, 'Old');
});

test('add, select, remove and reload', () => {
  const s = load(null, null);
  const second = Store.add(s, { name: 'Second', company: 'Own Ltd' });
  assert.strictEqual(Store.active(s).id, second.id);
  assert.strictEqual(Store.title(second, 1), 'Own Ltd');
  const again = load(JSON.stringify(s), '{"card":{"name":"Stale"}}');
  assert.deepStrictEqual(again, s);
  assert.strictEqual(Store.remove(again), true);
  assert.strictEqual(Store.active(again).card.name, 'Sample');
  assert.strictEqual(Store.remove(again), false);
  assert.strictEqual(again.cards.length, 1);
});

test('copies are independent and ids stay unique', () => {
  const s = load(null, null);
  const copy = Store.add(s, s.cards[0].card, 'Copy');
  copy.card.name = 'Changed';
  assert.strictEqual(s.cards[0].card.name, 'Sample');
  const clash = load(JSON.stringify({ cards: [{ id: 1, card: sample }, { id: 1, card: sample }] }), null);
  assert.deepStrictEqual(clash.cards.map(c => c.id), [1, 2]);
});
