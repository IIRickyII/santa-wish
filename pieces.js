// Draws what the two of you send: letters, postcards, posters, wishes, stamps and envelopes.
// Sizes are in cqw (hundredths of the piece's own width), so a sticker sits in the same spot on every screen.
import { OCCASIONS } from './occasions.js?v=8245019cf9';
import { PAPERS, PENS, STAMPS, STICKERS } from './stickers.js?v=8245019cf9';
import { partIds } from './letterbox.js?v=8245019cf9';

export const LIMIT = 20;
export const MOST_STICKERS = 150; // one locked letter has room for about this many
export const MOST_MEDIA = 9;
const ON_ENVELOPE = 40; // characters
export const FORMATS = {
  letter: { name: 'Letter', max: 3000 },
  postcard: { name: 'Postcard', max: 220 },
  poster: { name: 'Poster', max: 120 },
  wish: { name: 'Wish', max: 500 },
};

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name in node && name !== 'list' && name !== 'width' && name !== 'height') node[name] = value;
    else node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

export const pounds = (price) => `£${Number.isInteger(price) ? price : price.toFixed(2)}`;
export const longDay = (date) => date.toLocaleDateString('en-GB', {
  day: 'numeric', month: 'long', ...(date.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }),
});

export function readLink(text) {
  const typed = text.trim();
  if (!typed) return { value: '' };
  const full = /^[a-z][a-z\d+.-]*:/i.test(typed) ? typed : `https://${typed}`;
  const url = !/\s/.test(typed) && URL.canParse(full) ? new URL(full) : null;
  const ok = url && /^https?:$/.test(url.protocol) && url.hostname.includes('.');
  return ok ? { value: url.href } : { error: 'That link looks incomplete. Copy it again, or leave it empty.' };
}

/* ---------- Reading what arrived ---------- */

export const SHAPES = ['print', 'round', 'heart', 'plain'];
const oneOf = (value, list, other) => (list.includes(value) ? value : other);
const within = (value, low, high, other) => (Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : other);
const string = (value) => (typeof value === 'string' ? value : '');
const ids = (value) => (Array.isArray(value) ? value.filter((id) => /^[0-9a-f-]{36}$/.test(id)) : []);

const parts = (plan) => (plan && ids([plan.id]).length && Number.isInteger(plan.count) && plan.count > 0 && plan.count < 1e6 ? partIds(plan) : []);

// Media sent by the first version of this app lists its parts one by one.
function readMedia(media) {
  const file = media?.file ? parts(media.file) : ids(media?.parts);
  if (!file.length) return null;
  const video = /^video\/[\w.+-]+$/.test(media.type);
  return {
    video,
    type: video ? media.type : oneOf(media.type, ['image/jpeg', 'image/gif'], 'image/jpeg'),
    parts: file,
    preview: media.file ? parts(media.preview) : ids(media.preview),
    width: within(media.width, 1, 100000, 4),
    height: within(media.height, 1, 100000, 3),
  };
}

const colour = (value) => (/^#[0-9a-f]{6}$/i.test(value) ? value : '');

// Art is a small picture one of them brought along: a sticker, a stamp or a background.
function readArt(art) {
  return art && parts(art.file).length ? { file: { id: art.file.id, count: art.file.count }, type: oneOf(art.type, ['image/webp', 'image/png', 'image/gif', 'image/jpeg'], 'image/png'), fill: art.fill === true } : null;
}

// A sticker is one of ours, a few words, or a picture somebody brought along.
function readSticker(raw) {
  const art = readArt(raw?.art);
  const what = STICKERS.includes(raw?.name) ? { name: raw.name }
    : string(raw?.words).trim() ? { words: raw.words.slice(0, 40), pen: oneOf(raw.pen, Object.keys(PENS), 'bubble'), ink: colour(raw.ink) }
      : art ? { art, ratio: within(raw.ratio, 0.1, 10, 1), shape: oneOf(raw.shape, SHAPES, 'plain') } : null;
  if (!what) return [];
  return [{
    ...what,
    x: within(raw.x, 0, 100, 50),
    ...(Number.isFinite(raw.down) ? { down: within(raw.down, 0, 5000, 0) } : { y: within(raw.y, 0, 100, 50) }),
    size: within(raw.size, 0.35, 4, 1),
    turn: within(raw.turn, -36000, 36000, 0),
    flip: raw.flip === true,
  }];
}

const readStickers = (raw) => (Array.isArray(raw) ? raw : []).slice(0, MOST_STICKERS).flatMap(readSticker);

const readPaper = (raw) => ({
  paper: oneOf(raw.paper, Object.keys(PAPERS), 'lined'),
  tint: colour(raw.tint),
  paperArt: readArt(raw.paperArt),
  pen: oneOf(raw.pen, Object.keys(PENS), 'hand'),
  ink: colour(raw.ink),
  stickers: readStickers(raw.stickers),
});

// Every stored file that belongs to something that was sent.
const stickerFiles = (raw) => (Array.isArray(raw?.stickers) ? raw.stickers : []).map((one) => one?.art?.file);
const mediaIn = (raw) => [raw.media, ...(Array.isArray(raw.more) ? raw.more : [])]; // the first photo or video, then the others
export const filesOf = (raw) => [...mediaIn(raw).flatMap((one) => [one?.file, one?.preview]), raw.stampArt?.file, raw.paperArt?.file, raw.envelope?.paperArt?.file, ...stickerFiles(raw), ...stickerFiles(raw.envelope), ...(Array.isArray(raw.files) ? raw.files : [])]
  .filter((plan) => parts(plan).length);

// Letters from the first, Christmas-only version have type "wish" and none of the newer details.
export function readPost(raw, me) {
  const occasion = oneOf(raw.occasion, Object.keys(OCCASIONS), 'christmas');
  return {
    id: raw.id,
    at: raw.at,
    mine: raw.from === me,
    format: raw.type === 'wish' ? 'wish' : oneOf(raw.format, Object.keys(FORMATS), 'letter'),
    occasion,
    title: string(raw.title),
    text: string(raw.type === 'wish' ? raw.wish : raw.text),
    breaks: Array.isArray(raw.breaks) ? raw.breaks.filter(Number.isInteger) : null, // where its lines ended while it was written
    place: string(raw.place).replace(/\s+/g, ' ').trim(),
    price: within(raw.price, 0, 1e6, 0),
    link: string(raw.link),
    stamp: oneOf(raw.stamp, STAMPS, OCCASIONS[occasion].stamp),
    stampArt: readArt(raw.stampArt),
    stamped: raw.stamped === true, // earlier letters had their stamp on the envelope only
    ...readPaper(raw),
    decorated: Boolean(raw.envelope),
    envelope: { ...readPaper(raw.envelope ?? {}), text: string(raw.envelope?.text).slice(0, ON_ENVELOPE), fit: within(raw.envelope?.fit, 3, 11, 11) },
    files: [...filesOf(raw).flatMap(partIds), ...ids(raw.media?.parts), ...(Array.isArray(raw.media?.preview) ? ids(raw.media.preview) : [])],
    media: mediaIn(raw).map(readMedia).filter(Boolean).slice(0, MOST_MEDIA),
  };
}

/* ---------- Parts ---------- */

export function lettering([file, width, height, alt]) {
  return el('img', { className: 'lettering', src: `assets/lettering/${file}.webp`, width, height, alt });
}

export const sticker = (name) => el('img', { src: `assets/stickers/${name}.svg`, alt: '', draggable: false });

// Pictures that arrived are fetched and unlocked by the app. A draft's own pictures are already here.
let fetchArt = () => Promise.reject(new Error('Nothing fetches pictures yet'));
export const fetchArtWith = (fetcher) => { fetchArt = fetcher; };
const arriving = new Set();
export const artReady = () => Promise.all(arriving);
function artImage(art, className = '') {
  const image = el('img', { className, alt: '', draggable: false });
  if (art.url) image.src = art.url;
  else {
    const arrival = fetchArt(art).then((url) => { image.src = url; return image.decode(); }).catch(() => {}).finally(() => arriving.delete(arrival));
    arriving.add(arrival);
  }
  return image;
}

const STAMP_COLOURS = 6;
export const stamp = (name, art) => el('span', { className: 'stamp' },
  el('span', { className: art ? `stamp-art${art.fill ? ' filled' : ''}` : `stamp-art tint-${STAMPS.indexOf(name) % STAMP_COLOURS} stamp-${name}` }, art ? artImage(art) : sticker(name)));

export const stickerName = (one) => one.words ?? one.name?.replaceAll('-', ' ') ?? 'Picture';

export function stickerFace(one) {
  const face = el('span', { className: `sticker-face${one.flip ? ' flipped' : ''}` });
  if (one.name) face.append(sticker(one.name));
  else if (one.words) {
    face.classList.add('worded');
    face.dataset.pen = one.pen;
    if (one.ink) face.style.setProperty('--pen-ink', one.ink);
    face.textContent = one.words;
  } else {
    face.classList.add(`shape-of-${one.shape}`);
    face.style.setProperty('--ratio', one.shape === 'round' || one.shape === 'heart' ? 1 : one.ratio);
    face.append(el('span', {}, artImage(one.art)));
  }
  return face;
}

// `down` is measured in widths of the paper. All that lies on the paper is too, so a sticker stays beside the same words on every screen.
export function placeSticker(node, { x, y, down, size, turn }) {
  node.style.left = `${x}%`;
  node.style.top = down === undefined ? `${y}%` : `${down}cqw`;
  node.style.setProperty('--size', size);
  node.style.rotate = `${turn}deg`;
}

// Stickers that arrived stay where they were put.
function layStill(layer, stickers) {
  for (const one of stickers) {
    const node = el('span', { className: 'sticker' }, stickerFace(one));
    placeSticker(node, one);
    layer.append(node);
  }
}

const SVG = 'http://www.w3.org/2000/svg';
function svg(tag, attributes, text = '') {
  const node = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.textContent = text;
  return node;
}

export function postmark(date, place) {
  const mark = svg('svg', { viewBox: '0 0 150 80', class: 'postmark', 'aria-hidden': 'true' });
  for (const y of [22, 34, 46, 58]) mark.append(svg('path', { d: `M2 ${y}q9-7 18 0t18 0 18 0 18 0`, class: 'wave' }));
  mark.append(svg('circle', { cx: 110, cy: 40, r: 36 }), svg('circle', { cx: 110, cy: 40, r: 30 }));
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  mark.append(svg('text', { x: 110, y: place ? 36 : 40, class: 'day' }, day));
  mark.append(svg('text', { x: 110, y: place ? 48 : 54, class: 'year' }, date.getFullYear()));
  if (place) mark.append(svg('text', { x: 110, y: 60, class: 'place', ...(place.length > 9 && { textLength: 46, lengthAdjust: 'spacingAndGlyphs' }) }, place));
  return mark;
}

// The closed envelope. It has paper, a pen and stickers of its own, and while you make it, its words are a field.
export function envelopeFront(post, edit) {
  const { envelope } = post;
  const plain = `For ${post.forWhom}`;
  const line = edit
    ? words('text', envelope, edit, { label: 'What it says on the envelope', max: ON_ENVELOPE, hint: plain, className: 'envelope-for', fitTo: '11 3' })
    : el('span', { className: 'envelope-for', textContent: envelope.text.trim() || plain });
  if (edit) line.addEventListener('keydown', (event) => { if (event.key === 'Enter') event.preventDefault(); });
  else if (envelope.text.trim()) line.style.setProperty('--fit', envelope.fit);
  else {
    // A long name is only measured once the envelope is on the page, and again when the handwriting has arrived.
    line.dataset.fit = '11 3';
    requestAnimationFrame(() => { fit(line); document.fonts.ready.then(() => fit(line)); });
  }
  const layer = el('span', { className: 'stickers' });
  const front = el('span', { className: `envelope-front${edit ? ' editing' : ''}${envelope.paperArt ? ' pictured' : ''}` },
    el('span', { className: 'envelope-face' },
      ...(envelope.paperArt ? [artImage(envelope.paperArt, 'paper-art')] : []),
      line,
      el(edit ? 'button' : 'span', { className: 'envelope-stamp', ...(edit && { type: 'button', ariaLabel: 'Change the stamp' }) }, stamp(post.stamp, post.stampArt)),
      postmark(post.at ?? new Date(), post.place),
      layer));
  dress(front, envelope);
  if (!edit) layStill(layer, envelope.stickers);
  return front;
}

export const isTooFull = (node) => node.scrollHeight > node.clientHeight + 1 || node.scrollWidth > node.clientWidth + 1;

// Shrinks text until it fits its box. The same text gives the same size on every screen.
export function fit(node) {
  if (!node.isConnected) return;
  const [most, least] = node.dataset.fit.split(' ').map(Number);
  const tooBig = (step) => {
    node.style.setProperty('--fit', most - step * 0.4);
    return isTooFull(node);
  };
  if (!tooBig(0)) return;
  let [low, high] = [1, Math.floor((most - least) / 0.4 + 1e-6)];
  while (low < high) { // halves the choice each time, so typing never waits for a long search
    const middle = (low + high) >> 1;
    if (tooBig(middle)) low = middle + 1;
    else high = middle;
  }
  tooBig(low);
}

// A text field doesn't tell where its lines are, so a copy of it is laid out and measured. Take the copy away afterwards.
export function copyOf(field) {
  const [box, look] = [field.getBoundingClientRect(), getComputedStyle(field)];
  const copy = el('div', { textContent: field.value });
  for (const name of ['font', 'letterSpacing', 'padding', 'textAlign']) copy.style[name] = look[name];
  Object.assign(copy.style, { position: 'fixed', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, boxSizing: 'border-box', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', visibility: 'hidden' });
  document.body.append(copy);
  return copy;
}

// The places where a line was full. The other phone breaks its lines there too, so everything stays beside the same words.
export function breaksOf(field) {
  const copy = copyOf(field);
  const line = parseFloat(getComputedStyle(copy).lineHeight);
  const range = document.createRange();
  const breaks = [];
  let last = null; // the height of the line so far, or null after a line that was ended by hand
  for (const { segment, index } of new Intl.Segmenter().segment(field.value)) {
    if (segment.includes('\n')) {
      last = null;
      continue;
    }
    range.setStart(copy.firstChild, index);
    range.setEnd(copy.firstChild, index + segment.length);
    const { top, height } = range.getBoundingClientRect();
    if (!height) continue;
    if (last !== null && top > last + line / 2) breaks.push(index);
    if (last === null || top > last + line / 2) last = top;
  }
  copy.remove();
  return breaks;
}

/* ---------- The piece itself ---------- */

// With `edit`, words become fields that report through edit(name, value). Otherwise they are plain text.
function words(name, post, edit, { label, max, hint = '', className = '', fitTo }) {
  const node = edit
    ? el('textarea', { value: post[name], maxLength: max, rows: 1, placeholder: hint, ariaLabel: label, autocomplete: 'off', name })
    : el('p', { textContent: post[name].replace(/\n$/, '\n\n') }); // a last empty line would not be shown
  node.className = `words ${className}`;
  if (fitTo) node.dataset.fit = fitTo;
  else if (!edit && post.breaks) {
    node.classList.add('broken');
    node.textContent = [0, ...post.breaks].map((from, i) => post[name].slice(from, post.breaks[i]).replace(/ +$/, i < post.breaks.length ? '' : '$&')).join('\n').replace(/\n$/, '\n\n');
  }
  if (edit) node.addEventListener('input', () => { edit(name, node.value); if (fitTo) fit(node); else if (node.matches('.ruled')) grow(node); });
  return node;
}

// Photos and videos. In a letter they follow the words, on a postcard or poster they form a collage.
function pictures(post, edit, className) {
  const count = post.media.length;
  const boxes = post.media.map(({ width, height, video }, i) => {
    const box = el('div', { className: `media ${className}` });
    box.style.setProperty('--shape', `${width} / ${height}`);
    if (edit) {
      const off = el('button', { type: 'button', className: 'take-off', ariaLabel: `Take off ${video ? 'video' : 'picture'} ${i + 1}`, textContent: '×' });
      off.addEventListener('click', () => edit('media', i));
      box.append(off);
    }
    return box;
  });
  const group = el('div', { className: `pictures ${className}s` }, ...boxes);
  const columns = Math.ceil(Math.sqrt(count));
  group.style.setProperty('--columns', columns);
  group.style.setProperty('--first', columns * Math.ceil(count / columns) - count + 1); // the first one fills what the last row leaves open
  return count ? [group] : [];
}
const adding = (post, edit) => (edit && post.media.length < MOST_MEDIA
  ? [el('label', { className: 'add-picture', htmlFor: 'media-file', textContent: post.media.length ? 'Add more' : 'Add photos, GIFs or videos' })] : []);

// The stamp with its postmark. While you write, tapping it lets you pick another one.
const postal = (post, edit) => el('div', { className: 'postal' },
  edit ? el('button', { type: 'button', ariaLabel: 'Change the stamp' }, stamp(post.stamp, post.stampArt)) : el('span', {}, stamp(post.stamp, post.stampArt)),
  postmark(post.at ?? new Date(), post.place));
const postedFrom = (post, edit) => (edit || post.place
  ? [el('div', { className: 'from-line' }, el('span', { textContent: 'Posted from' }), words('place', post, edit, { label: 'Posted from', max: 24, hint: 'Your town', className: 'place-line', fitTo: '6.4 2.4' }))] : []);
const letterhead = (post, edit) => (post.stamped ? [el('div', { className: 'letterhead' }, ...postedFrom(post, edit), postal(post, edit))] : []);

// `quiet` videos (postcards and posters) play like moving pictures, without sound or controls.
export function fillMedia(box, url, video, quiet) {
  const node = video
    ? el('video', { src: url, playsInline: true, loop: quiet, muted: quiet, autoplay: quiet, controls: !quiet })
    : el('img', { src: url, alt: 'Attached picture', draggable: false });
  if (video && quiet) node.addEventListener('loadeddata', () => node.play().catch(() => { node.controls = true; }), { once: true }); // phones saving power don't start by themselves
  const show = (content) => {
    box.querySelectorAll(':scope > :not(button)').forEach((old) => old.remove());
    box.prepend(content);
  };
  node.addEventListener('error', () => show(el('p', { className: 'media-note', textContent: `This device can’t show this ${video ? 'video' : 'picture'}.` })));
  show(node);
}

const builders = {
  letter: (post, edit) => [
    el('div', { className: 'paper surface' },
      ...letterhead(post, edit),
      words('text', post, edit, { label: 'Your letter', max: FORMATS.letter.max, hint: 'Write to them here', className: 'hand ruled' }),
      ...pictures(post, edit, 'print')), ...adding(post, edit),
  ],

  wish: (post, edit) => {
    const { value: href } = readLink(post.link);
    const row = (label, input) => el('label', { className: 'row' }, el('span', { textContent: label }), input);
    const field = (name, value, props) => {
      const input = el('input', { type: 'text', name, value, autocomplete: 'off', className: 'hand', ...props });
      input.addEventListener('input', () => edit(name, input.value));
      return input;
    };
    return [
      el('div', { className: 'paper surface' },
        ...letterhead(post, edit),
        el('p', { className: 'printed', textContent: 'I would love' }),
        words('text', post, edit, { label: 'I would love', max: FORMATS.wish.max, className: 'hand ruled short' }),
        edit
          ? row(`It costs about (£${LIMIT} at most)`, field('price', post.price, { inputMode: 'decimal', maxLength: 8, placeholder: '£' }))
          : el('div', { className: 'row' }, el('span', { textContent: 'It costs about' }), el('p', { className: 'hand line', textContent: pounds(post.price) })),
        ...pictures(post, edit, 'print'),
        ...(!edit && href
          ? [el('a', { href, target: '_blank', rel: 'noopener noreferrer', textContent: `Open on ${new URL(href).hostname.replace(/^www\./, '')}` })]
          : [])),
      ...(edit ? [row('Link to it, if you have one', field('link', post.link, { inputMode: 'url', maxLength: 490, autocapitalize: 'none', spellcheck: false }))] : []),
      ...adding(post, edit),
    ];
  },

  postcard: (post, edit) => {
    const front = el('div', { className: 'face front surface' }, ...pictures(post, edit, 'cover'), ...adding(post, edit));
    if (!post.media.length) front.prepend(lettering(OCCASIONS[post.occasion].lettering));
    const back = el('div', { className: 'face back' },
      words('text', post, edit, { label: 'Your message', max: FORMATS.postcard.max, hint: 'Write your message here', className: 'hand message', fitTo: '6.4 1.6' }),
      el('div', { className: 'address' },
        postal(post, edit), ...postedFrom(post, edit)));
    return [el('div', { className: 'card' }, front, back)];
  },

  poster: (post, edit) => [
    el('div', { className: 'sheet surface' },
      ...(post.media.length ? [] : [el('div', { className: 'motif' }, post.stamped ? sticker(OCCASIONS[post.occasion].stamp) : post.stampArt ? artImage(post.stampArt) : sticker(post.stamp))]),
      ...pictures(post, edit, 'cover'),
      el('div', { className: 'poster-words' },
        words('title', post, edit, { label: 'Headline', max: 60, hint: 'Your headline', className: 'headline', fitTo: '17 2.4' }),
        ...(edit || post.text ? [words('text', post, edit, { label: 'Small print', max: FORMATS.poster.max, hint: 'A line underneath', className: 'small-print', fitTo: '5 2' })] : [])),
      ...(post.stamped ? [postal(post, edit)] : [])), ...adding(post, edit),
  ],
};

// Dark paper gets light words and the other way round.
export function dress(node, { paper = 'lined', tint, pen = 'hand', ink, paperArt }) {
  node.dataset.paper = paper;
  node.dataset.pen = pen;
  node.classList.toggle('papered', Boolean(tint || paperArt || paper !== 'lined'));
  const [r, g, b] = [1, 3, 5].map((at) => (parseInt(tint?.slice(at, at + 2), 16) / 255) ** 2.2);
  const dark = 0.2126 * r + 0.7152 * g + 0.0722 * b <= 0.24;
  node.style.setProperty('--paper', tint || null); // null takes an earlier colour off again
  node.style.setProperty('--ink', tint ? (dark ? '#fff6e4' : '#1f2a44') : null);
  node.style.setProperty('--pen-ink', ink || null);
}

export function buildPiece(post, edit) {
  const piece = el('div', { className: `piece${edit ? ' editing' : ''}` }, ...builders[post.format](post, edit));
  piece.dataset.format = post.format;
  piece.dataset.occasion = post.occasion;
  dress(piece, post);
  if (post.paperArt) {
    piece.classList.add('pictured');
    const sheets = post.format === 'postcard' ? (post.media.length ? [] : ['.front']) : post.format === 'poster' ? (post.media.length ? [] : ['.sheet']) : ['.paper'];
    for (const sheet of sheets) piece.querySelector(sheet).prepend(artImage(post.paperArt, 'paper-art'));
  }
  const layer = el('div', { className: 'stickers' });
  piece.querySelector('.surface').append(layer);
  if (!edit) {
    layStill(layer, post.stickers);
    // Paper reaches at least as far down as its stickers do.
    if (piece.querySelector('.paper')) piece.querySelector('.paper').style.minHeight = `${Math.max(0, ...post.stickers.map(({ down }) => down ?? 0))}cqw`;
  }
  return piece;
}

// Browsers without field-sizing need help to let the paper grow while you write.
const growsAlone = CSS.supports('field-sizing', 'content');
function grow(node) {
  if (growsAlone) return;
  node.style.height = 'auto';
  node.style.height = `${node.scrollHeight}px`;
}

// Another device may draw letters a touch wider. Lines that were full there still have to fit here.
function squeeze(node) {
  node.style.setProperty('--squeeze', 1);
  if (node.scrollWidth > node.clientWidth + 1) node.style.setProperty('--squeeze', Math.max(0.5, node.clientWidth / node.scrollWidth));
}

export function fitAll(piece) {
  piece.querySelectorAll('.broken').forEach(squeeze);
  piece.querySelectorAll('[data-fit]').forEach(fit);
  piece.querySelectorAll('textarea.ruled').forEach(grow);
}

// The small version pinned to the letterbox wall.
export function buildTile(post) {
  const tile = el('span', { className: 'tile' });
  tile.dataset.format = post.format;
  tile.dataset.occasion = post.occasion;
  dress(tile, post);
  const line = (post.format === 'poster' ? post.title || post.text : post.text).trim();
  const count = post.media.length;
  if (count && (post.format === 'postcard' || post.format === 'poster' || !line)) {
    tile.append(el('span', { className: 'tile-picture' }));
    if (count > 1 || post.media[0].video) tile.append(el('span', { className: 'tile-video', textContent: count > 1 ? `+${count - 1}` : 'Video' }));
  } else if (post.format === 'postcard') {
    tile.append(lettering(OCCASIONS[post.occasion].lettering));
  } else {
    tile.append(el('span', { className: 'tile-words', textContent: line }));
  }
  if (count && !tile.querySelector('.tile-picture')) tile.append(el('span', { className: 'tile-picture tile-print' }));
  for (const one of post.stickers.filter(({ name }) => name && !name.endsWith('-tape')).slice(-2)) tile.append(el('span', { className: 'tile-sticker' }, sticker(one.name)));
  return tile;
}
