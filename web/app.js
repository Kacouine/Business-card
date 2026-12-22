// Two roles: someone who opened a shared link (card only), or the owner (card, share, edit).
(function () {
  const $ = id => document.getElementById(id);
  const phone = window.AndroidApp; // present only inside the Android app
  const KEY = 'cards';
  const LEGACY_KEY = 'card'; // the single card of earlier versions, left in place as a backup
  const SAMPLE = {
    name: 'Your Name', title: 'Your Job Title', company: 'Your Company', slogan: 'Your slogan here',
    items: [
      { type: 'phone', value: '+225 00 00 00 00 00' },
      { type: 'whatsapp', value: '+225 00 00 00 00 00' },
      { type: 'email', value: 'you@example.com' },
      { type: 'linkedin', value: 'your-name' },
    ],
  };

  const shared = !phone && location.hash.length > 1 ? Card.decode(location.hash.slice(1)) : null;
  if (!phone && location.hash.length > 1 && !shared) {
    $('view-card').hidden = true;
    $('error').hidden = false;
    return;
  }

  // Someone opening a shared link never touches the saved cards.
  const state = shared ? null : Store.load(localStorage.getItem(KEY), localStorage.getItem(LEGACY_KEY), SAMPLE,
    location.protocol.startsWith('http') ? location.origin + location.pathname : '');
  let card = shared || Store.active(state).card; // the selected card

  function el(tag, props, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  const { ICONS, INITIALS, inkOn } = CardArt;

  function icon(type) {
    const badge = el('span', { className: 'icon' });
    badge.setAttribute('aria-hidden', 'true');
    if (ICONS[type]) badge.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ICONS[type]}"/></svg>`;
    else badge.textContent = INITIALS[type];
    return badge;
  }

  let drawing = Promise.resolve();

  // Queued, so that fast typing never leaves an older card on screen.
  function drawFaces() {
    drawing = drawing.then(() => CardArt.draw(card, qrCanvas(Card.vcard(card)), $('front'), $('back')))
      .catch(e => console.error(e));
    return drawing;
  }

  function renderCard() {
    document.documentElement.style.setProperty('--accent', card.color);
    document.documentElement.style.setProperty('--ink', inkOn(card.color));
    document.body.dataset.style = card.style;
    $('links').replaceChildren(...Card.visible(card).map(({ type, value }) =>
      el('li', {}, el('a', { href: Card.TYPES[type].url(value), target: '_blank', rel: 'noopener' },
        icon(type), el('span', {}, el('small', {}, Card.TYPES[type].label), value)))));
    document.title = card.name || 'Business card';
    drawFaces();
  }

  // Returns a canvas with the QR code, or null if the text does not fit.
  function qrCanvas(value) {
    if (!window.qrcode || !value) return null;
    try {
      qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
      const qr = qrcode(0, 'M');
      qr.addData(value);
      qr.make();
      const n = qr.getModuleCount(), cell = 6, quiet = 4;
      const canvas = el('canvas', { width: (n + quiet * 2) * cell, height: (n + quiet * 2) * cell });
      const g = canvas.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.fillStyle = '#000';
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++)
          if (qr.isDark(r, c)) g.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
      return canvas;
    } catch (e) {
      return null;
    }
  }

  function renderShare() {
    const link = Card.shareLink(state.base, card);
    const contact = Card.vcard(card);
    $('sharing').textContent = 'Sharing: ' + Store.title(Store.active(state), state.cards.indexOf(Store.active(state)));
    $('copy').textContent = 'Copy link';
    const show = (id, value) => $(id).replaceChildren(qrCanvas(value) || el('p', { className: 'note' },
      value ? 'QR code not available.' : 'Add your card web address in Edit first.'));
    // A logo picked from the phone can make the link too long for a readable QR code.
    const long = link.length > 1200 && card.logo.startsWith('data:');
    show('qr-link', long ? Card.shareLink(state.base, { ...card, logo: '' }) : link);
    show('qr-contact', contact);
    $('logo-note').hidden = !long;
    $('link-note').textContent = link.length > 90 ? link.slice(0, 90) + '…' : link;
    $('copy').hidden = !link;
    if (phone) {
      $('tap').hidden = false;
      $('tap-status').textContent = state.mode === 'link' && !link
        ? 'Not ready: add your card web address in Edit, or choose the offline contact below.'
        : phone.nfcStatus();
      document.querySelector(`[name=mode][value=${state.mode}]`).checked = true;
    }
  }

  function persist() {
    localStorage.setItem(KEY, JSON.stringify(state));
    // A tap always sends the selected card.
    if (phone) phone.setShare(state.mode,
      state.mode === 'contact' ? Card.vcard(card) : Card.shareLink(state.base, card));
  }

  function renderPicker() {
    $('cards').replaceChildren(...state.cards.map((entry, i) => {
      const chip = el('button', { type: 'button', textContent: Store.title(entry, i),
        onclick: () => { state.activeId = entry.id; selected(); } });
      chip.setAttribute('aria-pressed', String(entry.id === state.activeId));
      return chip;
    }));
  }

  function changed() {
    persist();
    renderPicker();
    renderCard();
    renderShare();
  }

  // Another card was chosen, added or removed: refill everything.
  function selected() {
    card = Store.active(state).card;
    fillForm();
    changed();
  }

  function showLogo() {
    $('logo-preview').hidden = $('logo-remove').hidden = !card.logo;
    if (card.logo) $('logo-preview').src = card.logo;
    else $('logo-preview').removeAttribute('src');
  }

  let deleteArmed;
  function disarmDelete() {
    clearTimeout(deleteArmed);
    deleteArmed = 0;
    $('card-delete').textContent = 'Delete card';
  }

  function fillForm() {
    for (const key of ['name', 'title', 'company', 'slogan', 'photo', 'color']) $('f-' + key).value = card[key];
    $('f-label').value = Store.active(state).label;
    $('f-logo').value = card.logo.startsWith('data:') ? '' : card.logo;
    showLogo();
    for (const b of $('f-style').children) b.setAttribute('aria-pressed', String(b.dataset.pick === card.style));
    $('card-delete').hidden = state.cards.length < 2;
    disarmDelete();
    renderItems();
  }

  function renderItems() {
    $('f-items').replaceChildren(...card.items.map((item, i) => {
      const move = step => () => {
        const j = i + step;
        if (j < 0 || j >= card.items.length) return;
        [card.items[i], card.items[j]] = [card.items[j], card.items[i]];
        renderItems(); changed();
      };
      const name = Card.TYPES[item.type].label;
      return el('li', {},
        el('input', { type: 'checkbox', checked: item.on, ariaLabel: 'Show ' + name,
          onchange: e => { item.on = e.target.checked; changed(); } }),
        el('label', {}, name, el('input', { value: item.value,
          oninput: e => { item.value = e.target.value; changed(); } })),
        el('button', { textContent: '↑', ariaLabel: 'Move up', onclick: move(-1) }),
        el('button', { textContent: '↓', ariaLabel: 'Move down', onclick: move(1) }),
        el('button', { textContent: '✕', ariaLabel: 'Remove ' + name,
          onclick: () => { card.items.splice(i, 1); renderItems(); changed(); } }));
    }));
  }

  // Makes a picked picture small enough to travel inside the link.
  function shrink(img) {
    for (let side = 200; side >= 64; side -= 24) {
      const scale = Math.min(1, side / Math.max(img.width, img.height));
      const canvas = el('canvas', {
        width: Math.max(1, Math.round(img.width * scale)), height: Math.max(1, Math.round(img.height * scale)) });
      const g = canvas.getContext('2d');
      g.fillStyle = '#fff'; // transparent parts turn white, like the plate the logo sits on
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.85, 0.65]) {
        let data = canvas.toDataURL('image/webp', quality);
        if (!data.startsWith('data:image/webp')) data = canvas.toDataURL('image/jpeg', quality);
        if (data.length <= 4000) return data;
      }
    }
    return '';
  }

  function setupOwner() {
    $('tabs').hidden = false;
    $('update').hidden = !phone;
    if (phone) $('version').textContent = phone.version();
    const tabs = [...document.querySelectorAll('[data-tab]')];
    const open = name => tabs.forEach(b => {
      $('view-' + b.dataset.tab).hidden = b.dataset.tab !== name;
      b.toggleAttribute('aria-current', b.dataset.tab === name);
    });
    tabs.forEach(b => b.onclick = () => open(b.dataset.tab));
    open('card');

    $('f-style').replaceChildren(...Object.entries(Card.STYLES).map(([key, s]) => {
      const choice = el('button', { type: 'button', className: 'choice ' + key }, el('i', {}), s.label);
      choice.dataset.pick = key;
      choice.onclick = () => {
        card.style = key;
        card.color = $('f-color').value = s.color;
        for (const b of $('f-style').children) b.setAttribute('aria-pressed', String(b === choice));
        changed();
      };
      return choice;
    }));
    $('f-logo').oninput = e => {
      card.logo = Card.clean({ logo: e.target.value }).logo;
      showLogo(); changed();
    };
    $('f-logo-file').onchange = async e => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const target = card; // the choice of card may change while the picture loads
      const url = URL.createObjectURL(file);
      const img = await CardArt.load(url);
      URL.revokeObjectURL(url);
      const small = img && shrink(img);
      if (!small) return alert('This picture could not be used. Try a PNG or JPG file.');
      target.logo = small;
      if (target === card) { $('f-logo').value = ''; showLogo(); }
      changed();
    };
    $('logo-remove').onclick = () => { card.logo = $('f-logo').value = ''; showLogo(); changed(); };

    for (const key of ['name', 'title', 'company', 'slogan', 'photo', 'color'])
      $('f-' + key).oninput = e => { card[key] = e.target.value; changed(); };
    $('f-label').oninput = e => { Store.active(state).label = e.target.value; changed(); };
    $('f-base').value = state.base;
    $('f-base').oninput = e => { state.base = e.target.value; changed(); };

    // A new card starts with your name and empty contacts; a copy starts with everything.
    $('card-new').onclick = () => {
      Store.add(state, { name: card.name, style: card.style, color: card.color,
        items: ['phone', 'whatsapp', 'email'].map(type => ({ type, value: '' })) }, 'New card');
      selected();
    };
    $('card-copy').onclick = () => {
      const source = Store.active(state);
      Store.add(state, source.card, Store.title(source, state.cards.indexOf(source)) + ' (copy)');
      selected();
    };
    // Two taps, so that a card is not lost by accident.
    $('card-delete').onclick = () => {
      if (!deleteArmed) {
        $('card-delete').textContent = 'Tap again to delete';
        deleteArmed = setTimeout(disarmDelete, 4000);
        return;
      }
      if (Store.remove(state)) selected();
    };
    $('f-type').replaceChildren(...Object.entries(Card.TYPES).map(([k, t]) => el('option', { value: k }, t.label)));
    $('f-add').onclick = () => {
      card.items.push({ type: $('f-type').value, value: '', on: true });
      renderItems(); changed();
    };
    document.querySelectorAll('[name=mode]').forEach(r => r.onchange = () => { state.mode = r.value; changed(); });
    $('copy').onclick = async () => {
      const link = Card.shareLink(state.base, card);
      if (phone) phone.copy(link);
      else await navigator.clipboard.writeText(link);
      $('copy').textContent = 'Copied';
    };
    // Inside the app these two are for the receiver's browser, not for the owner.
    if (phone) document.querySelector('.actions').hidden = true;
    $('picker').hidden = false;
    fillForm();
    renderPicker();
    renderShare();
    persist();
  }

  function download(href, filename) {
    const a = el('a', { href, download: filename });
    document.body.append(a);
    a.click();
    a.remove();
  }

  const fileName = () => card.name.replace(/[\\/:*?"<>|]+/g, '').trim() || 'contact';

  $('save').onclick = () => {
    const url = URL.createObjectURL(new Blob([Card.vcard(card)], { type: 'text/vcard;charset=utf-8' }));
    download(url, fileName() + '.vcf');
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  // Saves both sides of the card as one picture, front above back.
  $('image').onclick = async () => {
    await drawFaces();
    const { W, H } = CardArt;
    const canvas = el('canvas', { width: W, height: H * 2 + 30 });
    const g = canvas.getContext('2d');
    g.fillStyle = '#d5d8dc';
    g.fillRect(0, 0, W, canvas.height);
    g.drawImage($('front'), 0, 0);
    g.drawImage($('back'), 0, H + 30);
    download(canvas.toDataURL('image/png'), fileName() + '.png');
  };

  renderCard();
  if (!shared) setupOwner();
  addEventListener('hashchange', () => location.reload());
})();
