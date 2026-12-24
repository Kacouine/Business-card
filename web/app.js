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
  const state = shared ? null : Store.load(localStorage.getItem(KEY), localStorage.getItem(LEGACY_KEY), SAMPLE);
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
      .then(() => shared ? null : CardArt.draw(card, null, $('style-preview')))
      .catch(e => console.error(e));
    return drawing;
  }

  function renderCard() {
    document.documentElement.style.setProperty('--accent', card.color);
    document.documentElement.style.setProperty('--ink', inkOn(card.color));
    document.documentElement.style.setProperty('--page', Card.STYLES[card.style].page);
    $('links').replaceChildren(...Card.visible(card).map(({ type, value }) =>
      el('li', {}, el('a', { href: Card.TYPES[type].url(value), target: '_blank', rel: 'noopener' },
        icon(type), el('span', {}, el('small', {}, Card.TYPES[type].label), value)))));
    document.title = card.name || 'Business card';
    drawFaces();
  }

  // Returns a canvas with the QR code, or null if the text does not fit.
  function qrCanvas(value, level = 'M') {
    if (!window.qrcode || !value) return null;
    try {
      qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
      const qr = qrcode(0, level);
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

  const QR_PICTURES = 'qrPictures'; // '0' when the owner turned pictures off for QR codes

  const showQr = (id, value, level) => $(id).replaceChildren(
    qrCanvas(value, level) || el('p', { className: 'note' }, 'QR code not available.'));

  let shareTurn = 0; // lets a slow picture job notice that the card has changed since

  // The online QR code carries small copies of pictures picked from the phone.
  async function renderLinkQr(turn) {
    const source = card, photo = source.photoOn ? source.photo : '';
    const local = [source.logo, photo].some(v => v.startsWith('data:'));
    const wanted = localStorage.getItem(QR_PICTURES) !== '0';
    $('qr-pictures-row').hidden = $('logo-note').hidden = !local;
    $('qr-pictures').checked = wanted;
    const pick = async v => wanted ? CardArt.thumbnail(v, 750) : v.startsWith('data:') ? '' : v;
    const [logo, small] = await Promise.all([pick(source.logo), pick(photo)]);
    if (turn !== shareTurn) return;
    const link = Card.shareLink(Card.PAGE_URL, { ...source, logo, photo: small });
    // Less error correction keeps a long code coarse enough to scan from a screen.
    showQr('qr-link', link, link.length > 600 ? 'L' : 'M');
  }

  function renderShare() {
    const link = Card.shareLink(Card.PAGE_URL, card);
    $('sharing').textContent = 'Sharing: ' + Store.title(Store.active(state), state.cards.indexOf(Store.active(state)));
    $('copy').textContent = 'Copy link';
    renderLinkQr(++shareTurn).catch(e => console.error(e));
    showQr('qr-contact', Card.vcard(card));
    $('link-note').textContent = link.length > 90 ? link.slice(0, 90) + '…' : link;
    if (phone) {
      $('tap').hidden = false;
      $('tap-status').textContent = phone.nfcStatus();
      document.querySelector(`[name=mode][value=${state.mode}]`).checked = true;
    }
  }

  let tapTurn = 0;

  function persist() {
    localStorage.setItem(KEY, JSON.stringify(state));
    const turn = ++tapTurn;
    // A tap always sends the selected card.
    if (!phone) return;
    if (state.mode !== 'contact') return phone.setShare('link', Card.shareLink(Card.PAGE_URL, card));
    const source = card;
    phone.setShare('contact', Card.vcard(source));
    // The picture follows a moment later. It is kept small: a tap transfers slowly.
    CardArt.contactPicture(source, 160, 9000).then(picture => {
      if (turn === tapTurn && picture) phone.setShare('contact', Card.vcard(source, picture));
    });
  }

  function renderPicker() {
    $('cards').replaceChildren(...state.cards.map((entry, i) => {
      const chip = el('button', { type: 'button', textContent: Store.title(entry, i),
        onclick: () => { state.activeId = entry.id; selected(); } });
      chip.setAttribute('aria-pressed', String(entry.id === state.activeId));
      return chip;
    }));
    // Keeps the chosen card's name in view without moving the page.
    const bar = $('cards'), chosen = bar.querySelector('[aria-pressed=true]');
    bar.scrollLeft = chosen.offsetLeft - bar.offsetLeft - (bar.clientWidth - chosen.offsetWidth) / 2;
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

  // key is 'logo' or 'photo'.
  function showPicture(key) {
    const preview = $(key + '-preview');
    preview.hidden = $(key + '-remove').hidden = !card[key];
    if (card[key]) preview.src = card[key];
    else preview.removeAttribute('src');
  }

  const webAddress = key => card[key].startsWith('data:') ? '' : card[key];

  let deleteArmed;
  function disarmDelete() {
    clearTimeout(deleteArmed);
    deleteArmed = 0;
    $('card-delete').textContent = 'Delete card';
  }

  function fillForm() {
    for (const key of ['name', 'title', 'company', 'slogan', 'color']) $('f-' + key).value = card[key];
    $('f-label').value = Store.active(state).label;
    for (const key of ['logo', 'photo']) {
      $('f-' + key).value = webAddress(key);
      showPicture(key);
    }
    $('f-photo-on').checked = card.photoOn;
    $('f-style').value = card.style;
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

  // Makes a picked picture small enough to travel inside the link. A photo is cut square.
  function shrink(img, square, limit) {
    const cut = Math.min(img.width, img.height);
    const sw = square ? cut : img.width, sh = square ? cut : img.height;
    for (let side = 200; side >= 64; side -= 24) {
      const scale = Math.min(1, side / Math.max(sw, sh));
      const canvas = el('canvas', { width: Math.max(1, Math.round(sw * scale)), height: Math.max(1, Math.round(sh * scale)) });
      const g = canvas.getContext('2d');
      g.fillStyle = '#fff'; // transparent parts turn white, like the plate the logo sits on
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.85, 0.65]) {
        let data = canvas.toDataURL('image/webp', quality);
        if (!data.startsWith('data:image/webp')) data = canvas.toDataURL('image/jpeg', quality);
        if (data.length <= limit) return data;
      }
    }
    return '';
  }

  // Swipe left for the next card, right for the one before.
  function setupSwipe() {
    let start = null;
    document.addEventListener('touchstart', e => {
      const ignored = e.touches.length > 1 || !$('view-edit').hidden
        || e.target.closest('#cards, #tabs, input, select, textarea');
      start = ignored ? null : e.touches[0];
    }, { passive: true });
    document.addEventListener('touchend', e => {
      if (!start) return;
      const dx = e.changedTouches[0].clientX - start.clientX, dy = e.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
      const next = state.cards[state.cards.findIndex(c => c.id === state.activeId) + (dx < 0 ? 1 : -1)];
      if (!next) return;
      state.activeId = next.id;
      selected();
      const view = $($('view-share').hidden ? 'view-card' : 'view-share');
      view.animate([{ transform: `translateX(${dx < 0 ? 40 : -40}px)`, opacity: 0.3 }, { transform: 'none', opacity: 1 }], 180);
    }, { passive: true });
  }

  function setupOwner() {
    document.body.classList.add('owner');
    setupSwipe();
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

    $('f-style').replaceChildren(...Object.entries(Card.STYLES).map(([key, s]) => el('option', { value: key }, s.label)));
    $('f-style').onchange = e => {
      card.style = e.target.value;
      card.color = $('f-color').value = Card.STYLES[card.style].color;
      changed();
    };

    for (const [key, square, limit] of [['logo', false, 4000], ['photo', true, 6000]]) {
      $('f-' + key).oninput = e => {
        card[key] = Card.clean({ [key]: e.target.value })[key];
        showPicture(key); changed();
      };
      $('f-' + key + '-file').onchange = async e => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        const target = card; // the choice of card may change while the picture loads
        const url = URL.createObjectURL(file);
        const img = await CardArt.load(url);
        URL.revokeObjectURL(url);
        const small = img && shrink(img, square, limit);
        if (!small) return alert('This picture could not be used. Try a PNG or JPG file.');
        target[key] = small;
        if (key === 'photo') target.photoOn = true;
        if (target === card) fillForm();
        changed();
      };
      $(key + '-remove').onclick = () => { card[key] = $('f-' + key).value = ''; showPicture(key); changed(); };
    }
    $('f-photo-on').onchange = e => { card.photoOn = e.target.checked; changed(); };

    for (const key of ['name', 'title', 'company', 'slogan', 'color'])
      $('f-' + key).oninput = e => { card[key] = e.target.value; changed(); };
    $('f-label').oninput = e => { Store.active(state).label = e.target.value; changed(); };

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
    $('qr-pictures').onchange = e => { localStorage.setItem(QR_PICTURES, e.target.checked ? '1' : '0'); renderShare(); };
    document.querySelectorAll('[name=mode]').forEach(r => r.onchange = () => { state.mode = r.value; changed(); });
    $('copy').onclick = async () => {
      const link = Card.shareLink(Card.PAGE_URL, card);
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

  // Made ahead of the tap on "Save contact", so that the download starts at once.
  const savedPicture = shared ? CardArt.contactPicture(shared, 400, 60000).catch(() => '') : null;

  $('save').onclick = async () => {
    const picture = await (savedPicture || CardArt.contactPicture(card, 400, 60000));
    const url = URL.createObjectURL(new Blob([Card.vcard(card, picture)], { type: 'text/vcard;charset=utf-8' }));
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
