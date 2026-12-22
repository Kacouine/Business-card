// The owner's saved cards. No DOM and no storage access here, so Node can test it.
// Saved shape: { version: 2, cards: [{ id, label, card }], activeId, base, mode }
// `base` (where the card page is online) and `mode` (what a tap sends) apply to every card.
(function (root) {
  const Card = typeof module !== 'undefined' ? require('./core.js') : root.Card;

  const parse = s => { try { return JSON.parse(s) || {}; } catch (e) { return {}; } };
  const newId = cards => 1 + cards.reduce((max, c) => Math.max(max, c.id), 0);
  const entry = (id, label, card) => ({ id, label: typeof label === 'string' ? label : '', card: Card.clean(card) });

  // saved: the current format. legacy: the single card kept by earlier versions.
  function load(saved, legacy, sample, defaultBase) {
    let data = parse(saved);
    if (!Array.isArray(data.cards) || !data.cards.length) {
      const old = parse(legacy);
      data = { cards: [{ id: 1, card: old.card || sample }], activeId: 1, base: old.base, mode: old.mode };
    }
    const cards = [];
    for (const c of data.cards) {
      if (!c || !c.card) continue;
      const id = Number.isInteger(c.id) && !cards.some(x => x.id === c.id) ? c.id : newId(cards);
      cards.push(entry(id, c.label, c.card));
    }
    if (!cards.length) cards.push(entry(1, '', sample));
    return {
      version: 2,
      cards,
      activeId: cards.some(c => c.id === data.activeId) ? data.activeId : cards[0].id,
      base: typeof data.base === 'string' ? data.base : defaultBase,
      mode: data.mode === 'contact' ? 'contact' : 'link',
    };
  }

  const active = state => state.cards.find(c => c.id === state.activeId);

  // Adds a card and selects it.
  function add(state, card, label = '') {
    const added = entry(newId(state.cards), label, card);
    state.cards.push(added);
    state.activeId = added.id;
    return added;
  }

  // Removes the selected card and selects its neighbour. The last card stays.
  function remove(state) {
    if (state.cards.length < 2) return false;
    const i = state.cards.findIndex(c => c.id === state.activeId);
    state.cards.splice(i, 1);
    state.activeId = state.cards[Math.min(i, state.cards.length - 1)].id;
    return true;
  }

  const title = (e, index) => e.label.trim() || e.card.company || e.card.name || 'Card ' + (index + 1);

  const api = { load, active, add, remove, title };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Store = api;
})(this);
