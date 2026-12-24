// Draws the two sides of a printed-style business card (3.5 x 2 inches at 300 dpi).
(function (root) {
  const W = 1050, H = 600;
  const DARK = '#17202a', GREY = '#56636f';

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

  const SANS = 'system-ui, sans-serif';
  const SERIF = 'Georgia, "Noto Serif", serif';
  const NARROW = '"Roboto Condensed", sans-serif-condensed, "Arial Narrow", sans-serif';

  function tools(g, card) {
    const shape = (color, ...points) => {
      g.fillStyle = color;
      g.beginPath();
      points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
      g.fill();
    };
    const rect = (color, x, y, w, h) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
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
    const circle = (color, x, y, r, alpha = 1) => {
      g.globalAlpha = alpha;
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, r, 0, 2 * Math.PI);
      g.fill();
      g.globalAlpha = 1;
    };
    // Strokes whatever `path` draws.
    const line = (color, width, alpha, path) => {
      g.strokeStyle = color;
      g.lineWidth = width;
      g.globalAlpha = alpha;
      g.beginPath();
      path();
      g.stroke();
      g.globalAlpha = 1;
    };
    // A filled shape with curved edges, drawn by `path`.
    const curve = (color, path) => {
      g.fillStyle = color;
      g.beginPath();
      path(g);
      g.fill();
    };
    // Shrinks long text until it fits.
    const text = (value, x, y, size, color, width, weight = '', align = 'left', font = SANS) => {
      g.fillStyle = color;
      g.textAlign = align;
      do g.font = `${weight} ${size}px ${font}`;
      while (g.measureText(value).width > width && --size > 16);
      g.fillText(value, x, y, width);
    };
    const rings = (cx, cy, sizes) => {
      for (const [radius, width, from, to] of sizes)
        line(card.color, width, 1, () => g.arc(cx, cy, radius, from * Math.PI, to * Math.PI));
    };
    const stripes = () => {
      for (let x = -40; x < W; x += 60) shape(card.color, [x, H], [x + 30, H], [x + 60, H - 30], [x + 30, H - 30]);
    };
    const grid = (color, alpha, step, x0 = 0, x1 = W) => line(color, 1.5, alpha, () => {
      for (let x = x0; x <= x1; x += step) { g.moveTo(x, 0); g.lineTo(x, H); }
      for (let y = 0; y <= H; y += step) { g.moveTo(x0, y); g.lineTo(x1, y); }
    });
    // Circuit tracks ending in small dots.
    const circuit = (color, tracks) => {
      for (const points of tracks) {
        line(color, 4, 1, () => points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)));
        const [x, y] = points[points.length - 1];
        circle(color, x, y, 9);
      }
    };
    const lattice = (color, alpha) => line(color, 1.5, alpha, () => {
      for (let x = -H; x < W; x += 56) {
        g.moveTo(x, 0); g.lineTo(x + H, H);
        g.moveTo(x + H, 0); g.lineTo(x, H);
      }
    });
    const frame = (color, inset, width) => line(color, width, 1, () => g.rect(inset, inset, W - 2 * inset, H - 2 * inset));
    return { g, shape, rect, box, circle, line, curve, text, rings, stripes, grid, circuit, lattice, frame };
  }

  // Each design: `front` and `back` paint the backgrounds (a = accent, b = the design's dark colour),
  // the rest are text colours. On the back, keep x < 690 clear for text; logo and QR sit at x > 760.
  const panel = (t, color, x = 730) => t.rect(color, x, 0, W - x, H);

  const DESIGNS = {
    industrial: {
      font: NARROW,
      front: (t, a, b) => {
        t.rect(b, 0, 0, W, H);
        t.rect('#111111', 0, H - 30, W, 30);
        t.rings(W - 40, 40, [[150, 14, 0.4, 1.4], [200, 5, 0.6, 1.2], [250, 24, 0.55, 0.95]]);
        t.stripes();
      },
      back: (t, a, b) => {
        panel(t, b);
        t.rect(a, 722, 0, 8, H);
        t.rings(890, 130, [[92, 6, 0.1, 1.6], [108, 3, 1.2, 2.5]]);
        t.stripes();
      },
    },
    marketing: {
      font: SANS, light: true, cx: 420,
      front: (t, a, b) => {
        t.shape(a, [800, 0], [W, 0], [W, H], [920, H]);
        t.shape(b, [920, 0], [W, 0], [W, 440]);
        t.rect(a, 0, H - 20, W, 20);
      },
      back: (t, a, b) => {
        t.shape(a, [790, 0], [W, 0], [W, H], [710, H]);
        t.shape(b, [930, 0], [W, 0], [W, 330]);
      },
    },
    business: {
      font: SERIF, paper: '#fbfaf6',
      front: (t, a, b) => {
        t.rect(b, 0, 0, W, H);
        t.lattice(a, 0.22);
        t.frame(a, 30, 3);
      },
      back: (t, a, b) => { panel(t, b); t.rect(a, 722, 0, 8, H); },
    },
    commercial: {
      font: SANS,
      front: (t, a, b) => {
        t.rect(b, 0, 0, W, H);
        t.shape(a, [0, 0], [250, 0], [0, 250]);
        t.shape('#ffffff', [0, 250], [250, 0], [290, 0], [0, 290]);
        t.curve(a, g => { g.moveTo(0, H); g.lineTo(0, 540); g.quadraticCurveTo(W / 2, 470, W, 540); g.lineTo(W, H); });
      },
      back: (t, a, b) => {
        t.curve(a, g => { g.moveTo(742, 0); g.quadraticCurveTo(672, H / 2, 742, H); g.lineTo(W, H); g.lineTo(W, 0); });
        t.curve(b, g => { g.moveTo(760, 0); g.quadraticCurveTo(690, H / 2, 760, H); g.lineTo(W, H); g.lineTo(W, 0); });
      },
    },
    executive: {
      font: SERIF, paper: '#121214', ink: '#ffffff', soft: '#c9c9cf',
      front: (t, a, b) => {
        t.rect(b, 0, 0, W, H);
        for (const y of [44, 58, H - 62, H - 48]) t.rect(a, 120, y, W - 240, y === 44 || y === H - 48 ? 2 : 5);
      },
      back: (t, a) => { t.frame(a, 20, 2); t.rect(a, 722, 60, 3, H - 120); },
    },
    technology: {
      font: SANS,
      front: (t, a, b) => {
        t.rect(b, 0, 0, W, H);
        for (let x = 30; x < W; x += 45) for (let y = 30; y < H; y += 45) t.circle(a, x, y, 2, 0.3);
        t.circuit(a, [[[0, 80], [110, 80], [170, 140]], [[0, 130], [70, 130], [100, 160], [100, 230]],
          [[W, 520], [940, 520], [880, 460]], [[W, 470], [980, 470], [950, 440], [950, 370]]]);
      },
      back: (t, a, b) => {
        panel(t, b);
        t.circuit(a, [[[730, 40], [790, 40], [815, 65]], [[730, 565], [800, 565], [830, 540], [900, 540]],
          [[W, 250], [1020, 250], [995, 270], [900, 270]]]);
      },
    },
    creative: {
      font: SANS,
      front: (t, a, b) => {
        t.rect(b, 0, 0, W, H);
        t.circle(a, 40, 30, 190);
        t.circle('#ffc857', 200, 0, 90, 0.9);
        t.circle(a, W - 40, H - 10, 160, 0.85);
        t.circle('#4ecdc4', W - 190, H + 10, 100, 0.9);
      },
      back: (t, a, b) => {
        t.circle(b, 1050, 300, 330);
        t.circle(a, 760, 40, 60, 0.9);
        t.circle('#ffc857', 735, 560, 40);
      },
    },
    health: {
      font: SANS, light: true,
      front: (t, a, b) => {
        t.curve(a, g => { g.moveTo(0, 500); g.bezierCurveTo(300, 430, 650, 610, W, 490); g.lineTo(W, H); g.lineTo(0, H); });
        t.curve(b, g => { g.moveTo(0, 540); g.bezierCurveTo(350, 480, 700, 640, W, 530); g.lineTo(W, H); g.lineTo(0, H); });
        for (const [x, y, s] of [[90, 90, 34], [960, 130, 22], [890, 60, 14]]) {
          t.box(a, x - s / 3, y - s, s * 2 / 3, s * 2, 6);
          t.box(a, x - s, y - s / 3, s * 2, s * 2 / 3, 6);
        }
      },
      back: (t, a, b) => {
        panel(t, b);
        for (const [x, y] of [[760, 30], [1020, 250], [760, 565]]) {
          t.box(a, x - 8, y - 24, 16, 48, 4);
          t.box(a, x - 24, y - 8, 48, 16, 4);
        }
      },
    },
    construction: {
      font: NARROW,
      front: (t, a, b) => {
        t.rect(b, 0, 0, W, H);
        t.grid('#ffffff', 0.08, 50);
        [60, 110, 80, 140, 70, 100].forEach((h, i) => t.rect(a, 40 + i * 52, H - h, 40, h));
        t.shape(a, [W, H - 200], [W, H], [W - 260, H]);
      },
      back: (t, a, b) => {
        panel(t, b);
        t.grid('#ffffff', 0.1, 40, 730, W);
        t.rect(a, 0, H - 18, W, 18);
      },
    },
    minimal: {
      font: SANS, light: true,
      front: (t, a) => { t.rect(a, W / 2 - 60, 510, 120, 8); },
      back: (t, a) => { t.rect(a, 0, 0, 14, H); t.rect('#d5d9de', 722, 60, 2, H - 120); },
    },
  };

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

  // Browsers add a colour profile to WebP pictures, often bigger than a thumbnail itself.
  // Keeps only the picture data; pictures with transparency are left as they are.
  function slim(data) {
    if (!data.startsWith('data:image/webp;base64,')) return data;
    const bin = atob(data.slice(data.indexOf(',') + 1));
    const u32 = n => String.fromCharCode(n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255);
    for (let p = 12; p + 8 <= bin.length;) {
      const size = [3, 2, 1, 0].reduce((n, i) => n * 256 + bin.charCodeAt(p + 4 + i), 0);
      const end = p + 8 + size + (size % 2);
      if (bin.slice(p, p + 4) === 'ALPH') return data;
      if (bin.slice(p, p + 4) === 'VP8 ') {
        const chunk = bin.slice(p, end);
        return 'data:image/webp;base64,' + btoa('RIFF' + u32(chunk.length + 4) + 'WEBP' + chunk);
      }
      p = end;
    }
    return data;
  }

  // A small copy of a picked picture, short enough for a QR code. Web addresses are returned as they are.
  async function thumbnail(src, limit) {
    if (!src.startsWith('data:')) return src;
    const img = await load(src);
    for (const side of img ? [56, 48, 40, 32] : []) {
      const scale = side / Math.max(img.width, img.height);
      const canvas = Object.assign(document.createElement('canvas'),
        { width: Math.max(1, Math.round(img.width * scale)), height: Math.max(1, Math.round(img.height * scale)) });
      const g = canvas.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.6, 0.4]) {
        let data = canvas.toDataURL('image/webp', quality);
        data = data.startsWith('data:image/webp') ? slim(data) : canvas.toDataURL('image/jpeg', quality);
        if (data.length <= limit) return data;
      }
    }
    return '';
  }

  // A phone contact holds one picture, so it combines both: the photo with the logo in a corner.
  // Contacts are shown in a circle, so everything important stays inside it.
  async function contactPicture(card, side, limit) {
    const [logo, photo] = await Promise.all([load(card.logo), load(card.photoOn ? card.photo : '')]);
    if (!logo && !photo) return '';
    const canvas = Object.assign(document.createElement('canvas'), { width: side, height: side });
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, side, side);
    const fit = (img, cx, cy, w) => {
      const scale = w / Math.max(img.width, img.height);
      g.drawImage(img, cx - img.width * scale / 2, cy - img.height * scale / 2, img.width * scale, img.height * scale);
    };
    if (photo) {
      const cut = Math.min(photo.width, photo.height);
      g.drawImage(photo, (photo.width - cut) / 2, (photo.height - cut) / 2, cut, cut, 0, 0, side, side);
      if (logo) {
        const at = side * 0.73;
        g.beginPath();
        g.arc(at, at, side * 0.19, 0, 2 * Math.PI);
        g.fill();
        fit(logo, at, at, side * 0.27);
      }
    } else fit(logo, side / 2, side / 2, side * 0.7);
    for (let quality = 0.85; quality > 0.3; quality -= 0.15) {
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length <= limit) return data;
    }
    return side > 96 ? contactPicture(card, Math.round(side * 0.7), limit) : '';
  }

  // The logo sits on a white plate so that it reads on any design.
  function drawLogo(t, card, design, img, cx, cy, w, h) {
    const g = t.g;
    if (img) {
      const scale = Math.min((w - 20) / img.width, (h - 20) / img.height);
      const iw = img.width * scale, ih = img.height * scale;
      t.box('#ffffff', cx - iw / 2 - 10, cy - ih / 2 - 10, iw + 20, ih + 20, 14);
      g.drawImage(img, cx - iw / 2, cy - ih / 2, iw, ih);
      return;
    }
    const initials = (card.company || card.name).split(/\s+/).filter(Boolean).slice(0, 2)
      .map(word => [...word][0]).join('').toUpperCase();
    if (!initials) return;
    const side = Math.min(w, h);
    t.box(card.color, cx - side / 2, cy - side / 2, side, side, design.font === SERIF ? side / 2 : 14);
    g.textBaseline = 'middle';
    t.text(initials, cx, cy + 2, Math.round(side * 0.42), inkOn(card.color), side - 12, 'bold', 'center', design.font);
    g.textBaseline = 'alphabetic';
  }

  function front(t, card, design, logo) {
    const base = Card.STYLES[card.style].base;
    t.rect('#ffffff', 0, 0, W, H);
    design.front(t, card.color, base);
    const cx = design.cx || W / 2;
    drawLogo(t, card, design, logo, cx, 215, 340, 200);
    t.text(card.company.toUpperCase(), cx, 410, 62, design.light ? base : '#ffffff', 700, 'bold', 'center', design.font);
    t.text(card.slogan, cx, 470, 34, design.light ? GREY : card.color, 700, '', 'center', design.font);
  }

  function back(t, card, design, logo, photo, qr) {
    const g = t.g, ink = design.ink || DARK, soft = design.soft || GREY, font = design.font;
    t.rect(design.paper || '#ffffff', 0, 0, W, H);
    design.back(t, card.color, Card.STYLES[card.style].base);
    drawLogo(t, card, design, logo, 890, 130, 150, 130);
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
      g.arc(left + 75, 118, 75, 0, 2 * Math.PI);
      g.clip();
      g.drawImage(photo, (photo.width - side) / 2, (photo.height - side) / 2, side, side, left, 43, 150, 150);
      g.restore();
      t.line(card.color, 6, 1, () => g.arc(left + 75, 118, 75, 0, 2 * Math.PI));
      left += 174;
    }
    t.text(card.name, left, 110, 58, ink, 690 - left, 'bold', 'left', font);
    t.text(card.title, left, 156, 31, soft, 690 - left, '', 'left', font);
    const ruleY = photo ? 208 : 194;
    t.rect(card.color, photo ? left : 56, photo ? 178 : ruleY, 120, 7);

    const rows = Card.visible(card).slice(0, 8);
    const step = Math.min(78, 332 / (rows.length || 1));
    const badge = Math.min(50, step - 6);
    rows.forEach(({ type, value }, i) => {
      const y = 222 + i * step;
      t.box(card.color, 56, y, badge, badge, font === NARROW ? 6 : badge / 2);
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
        t.text(INITIALS[type], 56 + badge / 2, y + badge * 0.68, Math.round(badge * 0.48), inkOn(card.color), badge, 'bold', 'center', font);
      }
      const shown = value.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
      t.text(shown, 56 + badge + 18, y + badge * 0.72, Math.min(36, Math.round(badge * 0.75)), ink, 610 - badge, '', 'left', font);
    });
  }

  // Draws both sides onto two canvases. qr is a canvas or null.
  async function draw(card, qr, frontCanvas, backCanvas) {
    const design = DESIGNS[card.style];
    const [logo, photo] = await Promise.all([load(card.logo), load(card.photoOn ? card.photo : '')]);
    for (const [canvas, paint] of [
      [frontCanvas, t => front(t, card, design, logo)],
      [backCanvas, t => back(t, card, design, logo, photo, qr)],
    ]) {
      if (!canvas) continue;
      Object.assign(canvas, { width: W, height: H });
      paint(tools(canvas.getContext('2d'), card));
    }
  }

  root.CardArt = { W, H, ICONS, INITIALS, DESIGNS, inkOn, load, draw, thumbnail, contactPicture };
})(this);
