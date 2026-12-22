// Draws the two sides of a printed-style business card (3.5 x 2 inches at 300 dpi).
(function (root) {
  const W = 1050, H = 600;

  // Line icons on a 24x24 grid. Social networks use their initials.
  const ICONS = {
    phone: 'M6 3h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z',
    whatsapp: 'M4 20l1.3-4A8.5 8.5 0 1 1 8 18.700z M9 9c0 3 3 6 6 6',
    email: 'M3 6h18v12H3z M3 7l9 7 9-7',
    website: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M3 12h18 M12 3c-6 5-6 13 0 18 M12 3c6 5 6 13 0 18',
    address: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z M12 8a2 2 0 1 0 0 4a2 2 0 1 0 0-4z',
  };
  const INITIALS = { linkedin: 'in', facebook: 'f', instagram: 'ig', x: 'X', tiktok: 'tt', youtube: 'yt', github: 'gh' };

  // Black or white, whichever reads better on the accent colour.
  function inkOn(hex) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#111111' : '#ffffff';
  }

  const family = style => style === 'business' ? 'Georgia, "Noto Serif", serif'
    : style === 'industrial' ? '"Roboto Condensed", sans-serif-condensed, "Arial Narrow", sans-serif'
    : 'system-ui, sans-serif';

  // Resolves to null when there is no picture or it cannot be loaded.
  const load = src => new Promise(done => {
    if (!src) return done(null);
    const img = new Image();
    // Without this a web picture would block saving the card as an image.
    if (src.startsWith('https:')) img.crossOrigin = 'anonymous';
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });

  function tools(g, card) {
    const shape = (color, ...points) => {
      g.fillStyle = color;
      g.beginPath();
      points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
      g.fill();
    };
    const box = (color, x, y, w, h, r) => {
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(x + r, y);
      g.arcTo(x + w, y, x + w, y + h, r);
      g.arcTo(x + w, y + h, x, y + h, r);
      g.arcTo(x, y + h, x, y, r);
      g.arcTo(x, y, x + w, y, r);
      g.fill();
    };
    // Shrinks long text until it fits.
    const text = (value, x, y, size, color, width, weight = '', align = 'left') => {
      g.fillStyle = color;
      g.textAlign = align;
      do g.font = `${weight} ${size}px ${family(card.style)}`;
      while (g.measureText(value).width > width && --size > 16);
      g.fillText(value, x, y, width);
    };
    // The logo sits on a white plate so that it reads on any design.
    const logo = (img, cx, cy, w, h) => {
      if (img) {
        const scale = Math.min((w - 20) / img.width, (h - 20) / img.height);
        const iw = img.width * scale, ih = img.height * scale;
        box('#ffffff', cx - iw / 2 - 10, cy - ih / 2 - 10, iw + 20, ih + 20, 14);
        g.drawImage(img, cx - iw / 2, cy - ih / 2, iw, ih);
        return;
      }
      const initials = (card.company || card.name).split(/\s+/).filter(Boolean).slice(0, 2)
        .map(word => [...word][0]).join('').toUpperCase();
      if (!initials) return;
      const side = Math.min(w, h);
      box(card.color, cx - side / 2, cy - side / 2, side, side, card.style === 'business' ? side / 2 : 14);
      g.textBaseline = 'middle';
      text(initials, cx, cy + 2, Math.round(side * 0.42), inkOn(card.color), side - 12, 'bold', 'center');
      g.textBaseline = 'alphabetic';
    };
    const rings = (cx, cy, sizes) => {
      g.strokeStyle = card.color;
      for (const [radius, width, from, to] of sizes) {
        g.lineWidth = width;
        g.beginPath();
        g.arc(cx, cy, radius, from * Math.PI, to * Math.PI);
        g.stroke();
      }
    };
    const stripes = () => {
      for (let x = -40; x < W; x += 60) shape(card.color, [x, H], [x + 30, H], [x + 60, H - 30], [x + 30, H - 30]);
    };
    return { shape, box, text, logo, rings, stripes };
  }

  function front(g, card, logo) {
    const t = tools(g, card);
    const base = Card.STYLES[card.style].base;
    const light = card.style === 'marketing';
    g.fillStyle = light ? '#ffffff' : base;
    g.fillRect(0, 0, W, H);
    if (card.style === 'industrial') {
      t.shape('#111111', [0, H - 30], [W, H - 30], [W, H], [0, H]);
      t.rings(W - 40, 40, [[150, 14, 0.4, 1.4], [200, 5, 0.6, 1.2], [250, 24, 0.55, 0.95]]);
      t.stripes();
    } else if (light) {
      t.shape(card.color, [800, 0], [W, 0], [W, H], [920, H]);
      t.shape(base, [920, 0], [W, 0], [W, 440]);
      t.shape(card.color, [0, H - 20], [W, H - 20], [W, H], [0, H]);
    } else {
      g.strokeStyle = card.color;
      g.lineWidth = 1.5;
      g.globalAlpha = 0.22;
      g.beginPath();
      for (let x = -H; x < W; x += 56) {
        g.moveTo(x, 0); g.lineTo(x + H, H);
        g.moveTo(x + H, 0); g.lineTo(x, H);
      }
      g.stroke();
      g.globalAlpha = 1;
      g.lineWidth = 3;
      g.strokeRect(30, 30, W - 60, H - 60);
    }
    const cx = light ? 420 : W / 2;
    t.logo(logo, cx, 215, 340, 200);
    t.text(card.company.toUpperCase(), cx, 410, 62, light ? base : '#ffffff', 700, 'bold', 'center');
    t.text(card.slogan, cx, 470, 34, light ? '#56636f' : card.color, 700, '', 'center');
  }

  function back(g, card, logo, photo, qr) {
    const t = tools(g, card);
    const base = Card.STYLES[card.style].base;
    g.fillStyle = card.style === 'business' ? '#fbfaf6' : '#ffffff';
    g.fillRect(0, 0, W, H);
    if (card.style === 'marketing') {
      t.shape(card.color, [790, 0], [W, 0], [W, H], [710, H]);
      t.shape(base, [930, 0], [W, 0], [W, 330]);
    } else {
      t.shape(base, [730, 0], [W, 0], [W, H], [730, H]);
      t.shape(card.color, [722, 0], [730, 0], [730, H], [722, H]);
      if (card.style === 'industrial') {
        t.rings(890, 130, [[92, 6, 0.1, 1.6], [108, 3, 1.2, 2.5]]);
        t.stripes();
      }
    }
    t.logo(logo, 890, 130, 150, 130);
    if (qr) {
      t.box('#ffffff', 770, 290, 240, 240, 12);
      g.imageSmoothingEnabled = false;
      g.drawImage(qr, 773, 293, 234, 234);
      g.imageSmoothingEnabled = true;
    }

    let left = 56;
    if (photo) {
      const side = Math.min(photo.width, photo.height);
      g.save();
      g.beginPath();
      g.arc(left + 62, 112, 62, 0, 2 * Math.PI);
      g.clip();
      g.drawImage(photo, (photo.width - side) / 2, (photo.height - side) / 2, side, side, left, 50, 124, 124);
      g.restore();
      left += 148;
    }
    t.text(card.name, left, 110, 58, '#17202a', 690 - left, 'bold');
    t.text(card.title, left, 156, 31, '#56636f', 690 - left);
    t.shape(card.color, [56, 194], [176, 194], [176, 201], [56, 201]);

    const rows = Card.visible(card).slice(0, 8);
    const step = Math.min(78, 332 / (rows.length || 1));
    const badge = Math.min(50, step - 6);
    rows.forEach(({ type, value }, i) => {
      const y = 222 + i * step;
      t.box(card.color, 56, y, badge, badge, card.style === 'industrial' ? 6 : badge / 2);
      if (ICONS[type]) {
        g.save();
        g.translate(56 + badge * 0.2, y + badge * 0.2);
        g.scale(badge * 0.6 / 24, badge * 0.6 / 24);
        g.strokeStyle = inkOn(card.color);
        g.lineWidth = 2;
        g.lineCap = g.lineJoin = 'round';
        g.stroke(new Path2D(ICONS[type]));
        g.restore();
      } else {
        t.text(INITIALS[type], 56 + badge / 2, y + badge * 0.68, Math.round(badge * 0.48), inkOn(card.color), badge, 'bold', 'center');
      }
      const shown = value.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
      t.text(shown, 56 + badge + 18, y + badge * 0.72, Math.min(36, Math.round(badge * 0.75)), '#17202a', 610 - badge);
    });
  }

  // Draws both sides onto two canvases. qr is a canvas or null.
  async function draw(card, qr, frontCanvas, backCanvas) {
    const [logo, photo] = await Promise.all([load(card.logo), load(card.photo)]);
    for (const canvas of [frontCanvas, backCanvas]) Object.assign(canvas, { width: W, height: H });
    front(frontCanvas.getContext('2d'), card, logo);
    back(backCanvas.getContext('2d'), card, logo, photo, qr);
  }

  root.CardArt = { W, H, ICONS, INITIALS, inkOn, load, draw };
})(this);
