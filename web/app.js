// Two roles: someone who opened a shared link (card only), or the owner (card, share, edit).
(function () {
  const $ = id => document.getElementById(id);
  const phone = window.AndroidApp; // present only inside the Android app
  const KEY = 'card';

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

  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* start fresh */ }
  let card = shared || Card.clean(stored.card || SAMPLE);
  let base = stored.base ?? (location.protocol.startsWith('http') ? location.origin + location.pathname : '');
  let mode = stored.mode === 'contact' ? 'contact' : 'link';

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
    const link = Card.shareLink(base, card);
    const contact = Card.vcard(card);
    const show = (id, value) => $(id).replaceChildren(qrCanvas(value) || el('p', { className: 'note' },
      value ? 'QR code not available.' : 'Add your card web address in Edit first.'));
    // A logo picked from the phone can make the link too long for a readable QR code.
    const long = link.length > 1200 && card.logo.startsWith('data:');
    show('qr-link', long ? Card.shareLink(base, { ...card, logo: '' }) : link);
    show('qr-contact', contact);
    $('logo-note').hidden = !long;
    $('link-note').textContent = link.length > 90 ? link.slice(0, 90) + '…' : link;
    $('copy').hidden = !link;
    if (phone) {
      $('tap').hidden = false;
      $('tap-status').textContent = mode === 'link' && !link
        ? 'Not ready: add your card web address in Edit, or choose the offline contact below.'
        : phone.nfcStatus();
      document.querySelector(`[name=mode][value=${mode}]`).checked = true;
    }
  }

  function persist() {
    localStorage.setItem(KEY, JSON.stringify({ card, base, mode }));
    if (phone) phone.setShare(mode === 'contact' ? 'contact' : 'link',
      mode === 'contact' ? Card.vcard(card) : Card.shareLink(base, card));
  }

  function changed() {
    persist();
    renderCard();
    renderShare();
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
      choice.setAttribute('aria-pressed', String(card.style === key));
      choice.onclick = () => {
        card.style = key;
        card.color = $('f-color').value = s.color;
        for (const b of $('f-style').children) b.setAttribute('aria-pressed', String(b.dataset.pick === key));
        changed();
      };
      return choice;
    }));
    const showLogo = () => {
      $('logo-preview').hidden = $('logo-remove').hidden = !card.logo;
      if (card.logo) $('logo-preview').src = card.logo;
      $('f-logo').value = card.logo.startsWith('data:') ? '' : card.logo;
    };
    showLogo();
    $('f-logo').oninput = e => {
      card.logo = Card.clean({ logo: e.target.value }).logo;
      $('logo-preview').hidden = $('logo-remove').hidden = !card.logo;
      if (card.logo) $('logo-preview').src = card.logo;
      changed();
    };
    $('f-logo-file').onchange = async e => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const url = URL.createObjectURL(file);
      const img = await CardArt.load(url);
      URL.revokeObjectURL(url);
      const small = img && shrink(img);
      if (!small) return alert('This picture could not be used. Try a PNG or JPG file.');
      card.logo = small;
      showLogo(); changed();
    };
    $('logo-remove').onclick = () => { card.logo = ''; showLogo(); changed(); };

    for (const key of ['name', 'title', 'company', 'slogan', 'photo', 'color']) {
      $('f-' + key).value = card[key];
      $('f-' + key).oninput = e => { card[key] = e.target.value; changed(); };
    }
    $('f-base').value = base;
    $('f-base').oninput = e => { base = e.target.value; changed(); };
    $('f-type').replaceChildren(...Object.entries(Card.TYPES).map(([k, t]) => el('option', { value: k }, t.label)));
    $('f-add').onclick = () => {
      card.items.push({ type: $('f-type').value, value: '', on: true });
      renderItems(); changed();
    };
    document.querySelectorAll('[name=mode]').forEach(r => r.onchange = () => { mode = r.value; changed(); });
    $('copy').onclick = async () => {
      const link = Card.shareLink(base, card);
      if (phone) phone.copy(link);
      else await navigator.clipboard.writeText(link);
      $('copy').textContent = 'Copied';
    };
    // Inside the app these two are for the receiver's browser, not for the owner.
    if (phone) document.querySelector('.actions').hidden = true;
    renderItems();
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
