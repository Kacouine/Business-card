// Card data <-> link, contact file. No DOM here, so Node can test it.
(function (root) {
  const social = (label, prefix) => ({ label, url: v => /^https?:\/\//i.test(v) ? v : prefix + v.replace(/^@/, '') });
  const web = v => /^https?:\/\//i.test(v) ? v : 'https://' + v;
  const TYPES = {
    phone:     { label: 'Phone',    url: v => 'tel:' + v.replace(/[^\d+]/g, '') },
    whatsapp:  { label: 'WhatsApp', url: v => 'https://wa.me/' + v.replace(/\D/g, '') },
    email:     { label: 'Email',    url: v => 'mailto:' + v },
    website:   { label: 'Website',  url: web },
    linkedin:  social('LinkedIn',  'https://www.linkedin.com/in/'),
    facebook:  social('Facebook',  'https://www.facebook.com/'),
    instagram: social('Instagram', 'https://www.instagram.com/'),
    x:         social('X',         'https://x.com/'),
    tiktok:    social('TikTok',    'https://www.tiktok.com/@'),
    youtube:   social('YouTube',   'https://www.youtube.com/@'),
    github:    social('GitHub',    'https://github.com/'),
    address:   { label: 'Address',  url: v => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(v) },
  };
  // `base` is each design's fixed colour, `color` the accent the owner can change, `page` the screen behind it.
  // How they are painted is in draw.js.
  const STYLES = {
    industrial:   { label: 'Industrial',      base: '#22262b', color: '#f5a800', page: '#d9dcdf' },
    marketing:    { label: 'Marketing',       base: '#1d2440', color: '#f4612d', page: '#fdf1ec' },
    business:     { label: 'Business',        base: '#13213c', color: '#c9a45c', page: '#e8e6e1' },
    commercial:   { label: 'Commercial',      base: '#b3122e', color: '#ffc83d', page: '#f7eaec' },
    executive:    { label: 'CEO / Executive', base: '#0e0e10', color: '#d4af37', page: '#e4e2dd' },
    technology:   { label: 'Technology',      base: '#071a2f', color: '#00c2d1', page: '#e3edf3' },
    creative:     { label: 'Creative',        base: '#4b1d78', color: '#ff5c8a', page: '#f3ecf8' },
    health:       { label: 'Health',          base: '#0b6e69', color: '#2fc1a8', page: '#e6f4f2' },
    construction: { label: 'Construction',    base: '#1f3a4d', color: '#ff7a00', page: '#e9e5df' },
    minimal:      { label: 'Minimal',         base: '#111111', color: '#2f6fed', page: '#f1f2f4' },
  };
  const DEFAULT_COLOR = STYLES.industrial.color;
  // Where the card page is online. Every shared link starts with this: change it here if the page moves.
  const PAGE_URL = 'https://kacouine.github.io/Business-card/';

  const text = v => typeof v === 'string' ? v.trim() : '';
  // A logo or photo is a web picture, or a small picture carried inside the link itself.
  const PICTURE = /^(https:\/\/\S+|data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+)$/i;
  const MAX_PICTURE = 8000;
  const picture = v => PICTURE.test(text(v)) && text(v).length <= MAX_PICTURE ? text(v) : '';

  // Accepts anything (a link can be edited by anyone) and returns a safe card.
  function clean(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const style = Object.hasOwn(STYLES, r.style) ? r.style : 'industrial';
    // Cards saved before designs existed carry the old default blue: give them the design's own colour.
    const oldDefault = !r.style && r.color === '#1f4e79';
    return {
      style,
      slogan: text(r.slogan),
      name: text(r.name),
      title: text(r.title),
      company: text(r.company),
      color: /^#[0-9a-f]{6}$/i.test(r.color) && !oldDefault ? r.color : STYLES[style].color,
      photo: picture(r.photo),
      photoOn: r.photoOn !== false,
      logo: picture(r.logo),
      items: (Array.isArray(r.items) ? r.items : [])
        .filter(i => i && Object.hasOwn(TYPES, i.type))
        .map(i => ({ type: i.type, value: text(i.value), on: i.on !== false })),
    };
  }

  const visible = card => card.items.filter(i => i.on && i.value);

  function encode(card) {
    const c = clean(card);
    const small = [c.name, c.title, c.company, c.color, c.photoOn ? c.photo : '', visible(c).map(i => [i.type, i.value]), c.style, c.slogan, c.logo];
    const bytes = new TextEncoder().encode(JSON.stringify(small));
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decode(s) {
    try {
      const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
      const [name, title, company, color, photo, items, style, slogan, logo] =
        JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, ch => ch.charCodeAt(0))));
      return clean({ name, title, company, color, photo, style, slogan, logo, items: items.map(([type, value]) => ({ type, value })) });
    } catch (e) {
      return null;
    }
  }

  const esc = v => v.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');

  // picture: an optional JPEG data URL, saved as the contact's photo.
  function vcard(card, picture) {
    const c = clean(card);
    const words = c.name.split(/\s+/);
    const last = words.length > 1 ? words.pop() : '';
    const out = ['BEGIN:VCARD', 'VERSION:3.0', `N:${esc(last)};${esc(words.join(' '))};;;`, `FN:${esc(c.name)}`];
    if (c.title) out.push('TITLE:' + esc(c.title));
    if (c.company) out.push('ORG:' + esc(c.company));
    for (const { type, value } of visible(c)) {
      if (type === 'phone') out.push('TEL;TYPE=CELL:' + esc(value));
      else if (type === 'email') out.push('EMAIL;TYPE=INTERNET:' + esc(value));
      else if (type === 'address') out.push(`ADR;TYPE=WORK:;;${esc(value)};;;;`);
      else out.push('URL:' + TYPES[type].url(value).replace(/[\r\n]/g, ''));
    }
    const jpeg = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(picture || '');
    // Long lines are folded: every continuation starts with a space.
    if (jpeg) out.push(('PHOTO;ENCODING=b;TYPE=JPEG:' + jpeg[1]).match(/.{1,74}/g).join('\r\n '));
    out.push('END:VCARD');
    return out.join('\r\n') + '\r\n';
  }

  const shareLink = (base, card) => {
    const b = text(base).split('#')[0];
    return /^https?:\/\/\S+$/i.test(b) ? b + '#' + encode(card) : '';
  };

  const api = { PAGE_URL, TYPES, STYLES, DEFAULT_COLOR, clean, visible, encode, decode, vcard, shareLink };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Card = api;
})(this);
