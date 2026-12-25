// Draws what the two of you send: letters, postcards, posters, wishes, stamps and envelopes.
// Sizes are in cqw (hundredths of the piece's own width), so a sticker sits in the same spot on every screen.
import { OCCASIONS, STICKERS, STAMPS } from './occasions.js';

export const LIMIT = 20;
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

const oneOf = (value, list, other) => (list.includes(value) ? value : other);
const within = (value, low, high, other) => (Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : other);
const string = (value) => (typeof value === 'string' ? value : '');
const ids = (value) => (Array.isArray(value) ? value.filter((id) => /^[0-9a-f-]{36}$/.test(id)) : []);

function readMedia(media) {
  if (!media || !ids(media.parts).length) return null;
  const video = /^video\/[\w.+-]+$/.test(media.type);
  return {
    video,
    type: video ? media.type : oneOf(media.type, ['image/jpeg', 'image/gif'], 'image/jpeg'),
    parts: ids(media.parts),
    preview: ids(media.preview),
    width: within(media.width, 1, 20000, 4),
    height: within(media.height, 1, 20000, 3),
  };
}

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
    place: string(raw.place),
    price: within(raw.price, 0, 1e6, 0),
    link: string(raw.link),
    stamp: oneOf(raw.stamp, STAMPS, OCCASIONS[occasion].stamp),
    stickers: (Array.isArray(raw.stickers) ? raw.stickers : []).slice(0, 30).filter((s) => STICKERS.includes(s?.name)).map((s) => ({
      name: s.name, x: within(s.x, 0, 100, 50), y: within(s.y, 0, 100, 50), size: within(s.size, 0.4, 3, 1), turn: within(s.turn, -3600, 3600, 0),
    })),
    media: readMedia(raw.media),
  };
}

/* ---------- Parts ---------- */

export function lettering([file, width, height, alt]) {
  return el('img', { className: 'lettering', src: `assets/lettering/${file}.webp`, width, height, alt });
}

export const sticker = (name) => el('img', { src: `assets/stickers/${name}.svg`, alt: '', draggable: false });

export const stamp = (name) => el('span', { className: 'stamp' }, el('span', { className: `stamp-art stamp-${name}` }, sticker(name)));

export function placeSticker(node, { x, y, size, turn }) {
  node.style.left = `${x}%`;
  node.style.top = `${y}%`;
  node.style.setProperty('--size', size);
  node.style.rotate = `${turn}deg`;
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

export const envelopeFront = (post) => el('span', { className: 'envelope-front' },
  el('span', { className: 'envelope-face' },
    el('span', { className: 'envelope-for', textContent: `For ${post.forWhom}` }),
    stamp(post.stamp),
    postmark(post.at ?? new Date(), post.place)));

// Shrinks text until it fits its box. The same text gives the same size on every screen.
export function fit(node) {
  if (!node.isConnected) return;
  const [most, least] = node.dataset.fit.split(' ').map(Number);
  let size = most;
  do node.style.setProperty('--fit', size);
  while ((node.scrollHeight > node.clientHeight + 1 || node.scrollWidth > node.clientWidth + 1) && (size -= 0.5) >= least);
}

/* ---------- The piece itself ---------- */

// With `edit`, words become fields that report through edit(name, value). Otherwise they are plain text.
function words(name, post, edit, { label, max, hint = '', className = '', fitTo }) {
  const node = edit
    ? el('textarea', { value: post[name], maxLength: max, rows: 1, placeholder: hint, ariaLabel: label, autocomplete: 'off', name })
    : el('p', { textContent: post[name] });
  node.className = `words ${className}`;
  if (fitTo) node.dataset.fit = fitTo;
  if (edit) node.addEventListener('input', () => { edit(name, node.value); if (fitTo) fit(node); else if (node.matches('.ruled')) grow(node); });
  return node;
}

function mediaBox(post, className) {
  if (!post.media) return [];
  const box = el('div', { className: `media ${className}` });
  box.style.setProperty('--shape', `${post.media.width} / ${post.media.height}`);
  return [box];
}

// `quiet` videos (postcards and posters) play like moving pictures, without sound or controls.
export function fillMedia(box, url, video, quiet) {
  const node = video
    ? el('video', { src: url, playsInline: true, loop: quiet, muted: quiet, autoplay: quiet, controls: !quiet })
    : el('img', { src: url, alt: 'Attached picture', draggable: false });
  node.addEventListener('error', () => box.replaceChildren(el('p', { className: 'media-note', textContent: `This device can’t show this ${video ? 'video' : 'picture'}.` })));
  box.replaceChildren(node);
}

const builders = {
  letter: (post, edit) => [
    el('div', { className: 'paper surface' },
      words('text', post, edit, { label: 'Your letter', max: FORMATS.letter.max, hint: 'Write to them here', className: 'hand ruled' }),
      ...mediaBox(post, 'print')),
  ],

  wish: (post, edit) => {
    const { value: href } = readLink(post.link);
    const row = (name, label, input) => el('label', { className: 'row' }, el('span', { textContent: label }), input);
    const field = (name, value, props) => {
      const input = el('input', { type: 'text', name, value, autocomplete: 'off', className: 'hand', ...props });
      input.addEventListener('input', () => edit(name, input.value));
      return input;
    };
    return [
      el('div', { className: 'paper surface' },
        el('p', { className: 'printed', textContent: 'I would love' }),
        words('text', post, edit, { label: 'I would love', max: FORMATS.wish.max, className: 'hand ruled short' }),
        ...(edit
          ? [
            row('price', `It costs about (£${LIMIT} at most)`, field('price', post.price, { inputMode: 'decimal', maxLength: 8, placeholder: '£' })),
            row('link', 'Link to it, if you have one', field('link', post.link, { inputMode: 'url', maxLength: 490, autocapitalize: 'none', spellcheck: false })),
          ]
          : [el('p', { className: 'printed', textContent: `It costs about ${pounds(post.price)}` })]),
        ...(!edit && href
          ? [el('a', { href, target: '_blank', rel: 'noopener noreferrer', textContent: `Open on ${new URL(href).hostname.replace(/^www\./, '')}` })]
          : []),
        ...mediaBox(post, 'print')),
    ];
  },

  postcard: (post, edit) => {
    const front = el('div', { className: 'face front surface' }, ...mediaBox(post, 'cover'));
    if (!post.media) front.append(lettering(OCCASIONS[post.occasion].lettering));
    const place = words('place', post, edit, { label: 'Posted from', max: 24, hint: 'Your town', className: 'place-line' });
    const back = el('div', { className: 'face back' },
      words('text', post, edit, { label: 'Your message', max: FORMATS.postcard.max, hint: 'Write your message here', className: 'hand message', fitTo: '6.4 3.6' }),
      el('div', { className: 'address' },
        stamp(post.stamp), postmark(post.at ?? new Date(), post.place),
        ...(edit || post.place ? [el('div', { className: 'from-line' }, el('span', { textContent: 'Posted from' }), place)] : [])));
    return [el('div', { className: 'card' }, front, back)];
  },

  poster: (post, edit) => [
    el('div', { className: 'sheet surface' },
      ...(post.media ? mediaBox(post, 'cover') : [el('div', { className: 'motif' }, sticker(post.stamp))]),
      el('div', { className: 'poster-words' },
        words('title', post, edit, { label: 'Headline', max: 60, hint: 'Your headline', className: 'headline', fitTo: '17 6' }),
        ...(edit || post.text ? [words('text', post, edit, { label: 'Small print', max: FORMATS.poster.max, hint: 'A line underneath', className: 'small-print', fitTo: '5 2' })] : []))),
  ],
};

export function buildPiece(post, edit) {
  const piece = el('div', { className: `piece${edit ? ' editing' : ''}` }, ...builders[post.format](post, edit));
  piece.dataset.format = post.format;
  piece.dataset.occasion = post.occasion;
  const layer = el('div', { className: 'stickers' });
  piece.querySelector('.surface').append(layer);
  if (!edit) {
    for (const one of post.stickers) {
      const node = el('span', { className: 'sticker' }, sticker(one.name));
      placeSticker(node, one);
      layer.append(node);
    }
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

export function fitAll(piece) {
  piece.querySelectorAll('[data-fit]').forEach(fit);
  piece.querySelectorAll('textarea.ruled').forEach(grow);
}

// The small version pinned to the letterbox wall.
export function buildTile(post) {
  const tile = el('span', { className: 'tile' });
  tile.dataset.format = post.format;
  tile.dataset.occasion = post.occasion;
  const line = post.format === 'poster' ? post.title || post.text : post.text;
  if (post.media && (post.format === 'postcard' || post.format === 'poster' || !line)) {
    tile.append(el('span', { className: 'tile-picture' }));
    if (post.media.video) tile.append(el('span', { className: 'tile-video', textContent: 'Video' }));
  } else if (post.format === 'postcard') {
    tile.append(lettering(OCCASIONS[post.occasion].lettering));
  } else {
    tile.append(el('span', { className: 'tile-words', textContent: line }));
  }
  if (post.media && !tile.querySelector('.tile-picture')) tile.append(el('span', { className: 'tile-picture tile-print' }));
  for (const one of post.stickers.slice(0, 2)) tile.append(el('span', { className: 'tile-sticker' }, sticker(one.name)));
  return tile;
}
