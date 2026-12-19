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

  // Line icons on a 24x24 grid. Social networks use their initials.
  const ICONS = {
    phone: 'M6 3h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z',
    whatsapp: 'M4 20l1.3-4A8.5 8.5 0 1 1 8 18.700z M9 9c0 3 3 6 6 6',
    email: 'M3 6h18v12H3z M3 7l9 7 9-7',
    website: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M3 12h18 M12 3c-6 5-6 13 0 18 M12 3c6 5 6 13 0 18',
    address: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z M12 8a2 2 0 1 0 0 4a2 2 0 1 0 0-4z',
  };
  const INITIALS = { linkedin: 'in', facebook: 'f', instagram: 'ig', x: 'X', tiktok: 'tt', youtube: 'yt', github: 'gh' };

  function icon(type) {
    const badge = el('span', { className: 'icon' });
    badge.setAttribute('aria-hidden', 'true');
    if (ICONS[type]) badge.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ICONS[type]}"/></svg>`;
    else badge.textContent = INITIALS[type];
    return badge;
  }

  // Black or white, whichever reads better on the accent colour.
  function inkOn(hex) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#111111' : '#ffffff';
  }

  const initials = () => (card.company || card.name).split(/\s+/).filter(Boolean).slice(0, 2)
    .map(w => [...w][0]).join('').toUpperCase();

  function renderCard() {
    document.documentElement.style.setProperty('--accent', card.color);
    document.documentElement.style.setProperty('--ink', inkOn(card.color));
    document.body.dataset.style = card.style;
    $('mark').textContent = initials();
    $('slogan').textContent = card.slogan;
    $('name').textContent = card.name;
    $('title').textContent = card.title;
    $('company').textContent = card.company;
    $('photo').hidden = !card.photo;
    if (card.photo) $('photo').src = card.photo;
    $('links').replaceChildren(...Card.visible(card).map(({ type, value }) =>
      el('li', {}, el('a', { href: Card.TYPES[type].url(value), target: '_blank', rel: 'noopener' },
        icon(type), el('span', {}, el('small', {}, Card.TYPES[type].label), value)))));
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

  // The top of the PNG, drawn to match the chosen design.
  function drawHeader(g, W, H) {
    const base = Card.STYLES[card.style].base;
    const shape = (color, ...points) => {
      g.fillStyle = color;
      g.beginPath();
      points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
      g.fill();
    };
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    g.clip();
    g.fillStyle = card.style === 'marketing' ? '#ffffff' : base;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = card.color;
    if (card.style === 'industrial') {
      for (const [radius, width, from, to] of [[130, 14, 0.2, 1.5], [175, 5, 0.9, 2.2], [215, 22, 1.6, 2.4]]) {
        g.lineWidth = width;
        g.beginPath();
        g.arc(W - 90, 90, radius, from * Math.PI, to * Math.PI);
        g.stroke();
      }
      for (let x = -40; x < W; x += 60) shape(card.color, [x, H], [x + 30, H], [x + 60, H - 30], [x + 30, H - 30]);
    } else if (card.style === 'marketing') {
      shape(card.color, [W - 330, 0], [W, 0], [W, H], [W - 130, H]);
      shape(base, [W - 150, 0], [W, 0], [W, H - 90]);
      shape(card.color, [0, H - 18], [W, H - 18], [W, H], [0, H]);
    } else {
      g.lineWidth = 1.5;
      g.globalAlpha = 0.25;
      for (let x = -H; x < W; x += 48) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x + H, H);
        g.moveTo(x + H, 0);
        g.lineTo(x, H);
        g.stroke();
      }
      g.globalAlpha = 1;
      shape(card.color, [0, H - 8], [W, H - 8], [W, H], [0, H]);
    }
    g.restore();
  }

  // Draws the card as a PNG. The QR code on it saves the contact when scanned.
  $('image').onclick = () => {
    const rows = Card.visible(card);
    const qr = qrCanvas(Card.vcard(card));
    const W = 1000, head = 440, rowH = 100;
    const canvas = el('canvas', { width: W, height: head + 20 + rows.length * rowH + (qr ? 460 : 40) });
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, W, canvas.height);
    drawHeader(g, W, head);
    const onWhite = card.style === 'marketing';
    const strong = onWhite ? '#17202a' : '#ffffff';
    const family = card.style === 'business' ? 'Georgia, serif'
      : card.style === 'industrial' ? 'sans-serif-condensed, "Arial Narrow", sans-serif' : 'system-ui, sans-serif';
    const line = (value, y, size, color, weight = '') => {
      g.fillStyle = color;
      g.font = `${weight} ${size}px ${family}`;
      g.fillText(value, 60, y, W - 340);
    };
    line(card.company.toUpperCase(), 95, 40, strong, 'bold');
    line(card.slogan, 140, 28, onWhite ? '#56636f' : card.color);
    line(card.name, 310, 68, strong, 'bold');
    line(card.title, 368, 36, onWhite ? '#56636f' : card.color);
    g.textAlign = 'center';
    rows.forEach(({ type, value }, i) => {
      const y = head + 20 + i * rowH;
      g.fillStyle = '#56636f';
      g.font = `bold 26px ${family}`;
      g.fillText(Card.TYPES[type].label.toUpperCase(), W / 2, y + 36);
      g.fillStyle = '#17202a';
      g.font = `34px ${family}`;
      g.fillText(value, W / 2, y + 78, W - 80);
    });
    if (qr) {
      g.imageSmoothingEnabled = false;
      g.drawImage(qr, W / 2 - 200, head + 50 + rows.length * rowH, 400, 400);
    }
    download(canvas.toDataURL('image/png'), fileName() + '.png');
  };

  renderCard();
  if (!shared) setupOwner();
  addEventListener('hashchange', () => location.reload());
})();
