// Two roles: someone who opened a shared link (card only), or the owner (card, share, edit).
(function () {
  const $ = id => document.getElementById(id);
  const phone = window.AndroidApp; // present only inside the Android app
  const KEY = 'card';

  const SAMPLE = {
    name: 'Your Name', title: 'Your Job Title', company: 'Your Company',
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

  function renderCard() {
    document.documentElement.style.setProperty('--accent', card.color);
    $('name').textContent = card.name;
    $('title').textContent = card.title;
    $('company').textContent = card.company;
    $('photo').hidden = !card.photo;
    if (card.photo) $('photo').src = card.photo;
    $('links').replaceChildren(...Card.visible(card).map(({ type, value }) =>
      el('li', {}, el('a', { href: Card.TYPES[type].url(value), target: '_blank', rel: 'noopener' },
        el('small', {}, Card.TYPES[type].label), value))));
    document.title = card.name || 'Business card';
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
    show('qr-link', link);
    show('qr-contact', contact);
    $('link-note').textContent = link;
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

  function setupOwner() {
    $('tabs').hidden = false;
    const tabs = [...document.querySelectorAll('[data-tab]')];
    const open = name => tabs.forEach(b => {
      $('view-' + b.dataset.tab).hidden = b.dataset.tab !== name;
      b.toggleAttribute('aria-current', b.dataset.tab === name);
    });
    tabs.forEach(b => b.onclick = () => open(b.dataset.tab));
    open('card');

    for (const key of ['name', 'title', 'company', 'photo', 'color']) {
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

  // Draws the card as a PNG. The QR code on it saves the contact when scanned.
  $('image').onclick = () => {
    const rows = Card.visible(card);
    const qr = qrCanvas(Card.vcard(card));
    const W = 1000, head = 300, rowH = 100;
    const canvas = el('canvas', { width: W, height: head + rows.length * rowH + (qr ? 460 : 40) });
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, W, canvas.height);
    g.fillStyle = card.color;
    g.fillRect(0, 0, W, head);
    g.textAlign = 'center';
    g.fillStyle = '#fff';
    g.font = 'bold 64px system-ui, sans-serif';
    g.fillText(card.name, W / 2, 130, W - 80);
    g.font = '38px system-ui, sans-serif';
    g.fillText(card.title, W / 2, 200, W - 80);
    g.fillText(card.company, W / 2, 252, W - 80);
    rows.forEach(({ type, value }, i) => {
      const y = head + i * rowH;
      g.fillStyle = card.color;
      g.font = 'bold 26px system-ui, sans-serif';
      g.fillText(Card.TYPES[type].label, W / 2, y + 38);
      g.fillStyle = '#17202a';
      g.font = '34px system-ui, sans-serif';
      g.fillText(value, W / 2, y + 80, W - 80);
    });
    if (qr) {
      g.imageSmoothingEnabled = false;
      g.drawImage(qr, W / 2 - 200, head + rows.length * rowH + 30, 400, 400);
    }
    download(canvas.toDataURL('image/png'), fileName() + '.png');
  };

  renderCard();
  if (!shared) setupOwner();
  addEventListener('hashchange', () => location.reload());
})();
