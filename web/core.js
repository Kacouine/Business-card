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
  // Each design has a fixed dark base (see style.css) and an accent the owner can change.
  const STYLES = {
    industrial: { label: 'Industrial', base: '#22262b', color: '#f5a800' },
    marketing:  { label: 'Marketing',  base: '#1d2440', color: '#f4612d' },
    business:   { label: 'Business',   base: '#13213c', color: '#c9a45c' },
  };
  const DEFAULT_COLOR = STYLES.industrial.color;
  // Where the card page is online. Every shared link starts with this: change it here if the page moves.
  const PAGE_URL = 'https://kacouine.github.io/Business-card/';

  const text = v => typeof v === 'string' ? v.trim() : '';
  // A logo is a web picture, or a small picture carried inside the link itself.
  const LOGO = /^(https:\/\/\S+|data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+)$/i;
  const MAX_LOGO = 6000;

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
      photo: /^https:\/\//i.test(text(r.photo)) ? text(r.photo) : '',
      logo: LOGO.test(text(r.logo)) && text(r.logo).length <= MAX_LOGO ? text(r.logo) : '',
      items: (Array.isArray(r.items) ? r.items : [])
        .filter(i => i && Object.hasOwn(TYPES, i.type))
        .map(i => ({ type: i.type, value: text(i.value), on: i.on !== false })),
    };
  }

  const visible = card => card.items.filter(i => i.on && i.value);

  function encode(card) {
    const c = clean(card);
    const small = [c.name, c.title, c.company, c.color, c.photo, visible(c).map(i => [i.type, i.value]), c.style, c.slogan, c.logo];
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

  function vcard(card) {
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
