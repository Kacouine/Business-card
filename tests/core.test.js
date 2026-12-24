const test = require('node:test');
const assert = require('node:assert');
const Card = require('../web/core.js');

const card = {
  name: 'Aïcha Koné', title: 'Engineer; Lead', company: 'A, B', color: '#112233',
  items: [
    { type: 'phone', value: '+225 07 00 00 00 00' },
    { type: 'instagram', value: '@aicha' },
    { type: 'email', value: 'hidden@example.com', on: false },
  ],
};

test('link keeps visible details only, accents included', () => {
  const back = Card.decode(Card.encode(card));
  assert.strictEqual(back.name, 'Aïcha Koné');
  assert.strictEqual(back.color, '#112233');
  assert.deepStrictEqual(back.items.map(i => i.type), ['phone', 'instagram']);
});

test('contact file is escaped and skips hidden items', () => {
  const v = Card.vcard(card);
  assert.match(v, /N:Koné;Aïcha;;;\r\n/);
  assert.match(v, /TITLE:Engineer\\; Lead\r\n/);
  assert.match(v, /ORG:A\\, B\r\n/);
  assert.match(v, /URL:https:\/\/www\.instagram\.com\/aicha\r\n/);
  assert.doesNotMatch(v, /hidden@/);
});

test('hostile or broken links are neutralised', () => {
  assert.strictEqual(Card.decode('not-a-card'), null);
  const c = Card.clean({ color: 'red;}', photo: 'javascript:alert(1)', items: [{ type: '__proto__', value: 'x' }] });
  assert.strictEqual(c.color, Card.DEFAULT_COLOR);
  assert.strictEqual(c.photo, '');
  assert.strictEqual(c.items.length, 0);
  assert.strictEqual(Card.TYPES.website.url('javascript:alert(1)'), 'https://javascript:alert(1)');
});

test('share link needs a web address', () => {
  assert.strictEqual(Card.shareLink('', card), '');
  assert.ok(Card.shareLink('https://example.com/c/#old', card).startsWith('https://example.com/c/#W'));
});

test('design and slogan travel in the link; old cards still open', () => {
  const back = Card.decode(Card.encode({ ...card, style: 'business', slogan: 'Bâtir' }));
  assert.strictEqual(back.style, 'business');
  assert.strictEqual(back.slogan, 'Bâtir');
  assert.strictEqual(Card.clean({ style: 'nope' }).style, 'industrial');
  assert.strictEqual(Card.clean({ color: '#1f4e79' }).color, Card.STYLES.industrial.color);
  const old = btoa(JSON.stringify(['A', '', '', '#112233', '', []]));
  assert.strictEqual(Card.decode(old).style, 'industrial');
});

test('logo travels in the link; anything else is refused', () => {
  const logo = 'data:image/webp;base64,UklGRg==';
  assert.strictEqual(Card.decode(Card.encode({ ...card, logo })).logo, logo);
  assert.strictEqual(Card.clean({ logo: 'https://example.com/l.png' }).logo, 'https://example.com/l.png');
  for (const bad of ['javascript:alert(1)', 'data:text/html;base64,AAAA', 'data:image/png;base64,' + 'A'.repeat(9000)])
    assert.strictEqual(Card.clean({ logo: bad }).logo, '');
});

test('photo can be hidden; every design keeps its own colour', () => {
  const photo = 'data:image/jpeg;base64,AAAA';
  assert.strictEqual(Card.decode(Card.encode({ ...card, photo })).photo, photo);
  assert.strictEqual(Card.decode(Card.encode({ ...card, photo, photoOn: false })).photo, '');
  assert.strictEqual(Card.clean({ photo, photoOn: false }).photo, photo); // kept for later
  for (const [style, s] of Object.entries(Card.STYLES))
    assert.strictEqual(Card.decode(Card.encode({ name: 'A', style, color: s.color })).style, style);
});

test('contact picture is folded into the contact file', () => {
  const data = 'QUJD'.repeat(100);
  const v = Card.vcard(card, 'data:image/jpeg;base64,' + data);
  assert.ok(v.split('\r\n').every(line => line.length <= 75));
  assert.ok(v.replace(/\r\n /g, '').includes('PHOTO;ENCODING=b;TYPE=JPEG:' + data + '\r\n'));
  assert.doesNotMatch(Card.vcard(card, 'data:image/webp;base64,AAAA'), /PHOTO/);
  assert.doesNotMatch(Card.vcard(card), /PHOTO/);
});
