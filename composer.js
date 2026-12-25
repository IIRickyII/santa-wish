// Making something to send: you write, stick and stamp directly on the real thing.
import { OCCASIONS, SANTA, STICKERS, STAMPS } from './occasions.js';
import { FORMATS, LIMIT, buildPiece, el, fillMedia, fitAll, placeSticker, readLink, stamp, sticker } from './pieces.js';
import { readMediaFile } from './media.js';

const $ = (id) => document.getElementById(id);
const MOST_STICKERS = 20;
const blank = (occasion) => ({ format: 'letter', occasion, title: '', text: '', place: '', price: '', link: '', stamp: OCCASIONS[occasion].stamp, stickers: [], media: null });

export let draft = blank('everyday');
let piece;

export const isStarted = () => Boolean(draft.text.trim() || draft.title.trim() || draft.stickers.length || draft.media);

/* ---------- Stickers ---------- */

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

function addSticker(one) {
  const node = el('button', { type: 'button', className: 'sticker', ariaLabel: `${one.name} sticker. Arrow keys move it, plus and minus resize it, square brackets turn it, Delete removes it.` }, sticker(one.name));
  const handle = el('span', { className: 'sticker-handle' });
  const remove = el('span', { className: 'sticker-remove' });
  node.append(remove, handle);
  placeSticker(node, one);
  const layer = piece.querySelector('.stickers');
  layer.append(node);

  const discard = () => {
    draft.stickers = draft.stickers.filter((other) => other !== one);
    node.remove();
  };
  let grip = null;

  node.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button || grip) return;
    event.preventDefault();
    node.focus({ preventScroll: true });
    if (event.target === remove) return discard();
    const area = layer.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    const middle = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    const reach = (at) => ({ far: Math.hypot(at.clientX - middle.x, at.clientY - middle.y), angle: (Math.atan2(at.clientY - middle.y, at.clientX - middle.x) * 180) / Math.PI });
    grip = event.target === handle
      ? { turning: true, reach, start: reach(event), size: one.size, turn: one.turn }
      : { area, dx: event.clientX - middle.x, dy: event.clientY - middle.y };
    node.setPointerCapture(event.pointerId);
    node.classList.add('held');
  });
  node.addEventListener('pointermove', (event) => {
    if (!grip || !event.isPrimary) return;
    if (grip.turning) {
      const now = grip.reach(event);
      one.size = clamp((grip.size * now.far) / grip.start.far, 0.4, 3);
      one.turn = grip.turn + now.angle - grip.start.angle;
    } else {
      one.x = clamp(((event.clientX - grip.dx - grip.area.left) / grip.area.width) * 100, 0, 100);
      one.y = clamp(((event.clientY - grip.dy - grip.area.top) / grip.area.height) * 100, 0, 100);
    }
    placeSticker(node, one);
  });
  const drop = () => {
    grip = null;
    node.classList.remove('held');
  };
  node.addEventListener('pointerup', drop);
  node.addEventListener('pointercancel', drop);
  node.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 6 : 1.5;
    const moves = {
      ArrowLeft: () => { one.x -= step; }, ArrowRight: () => { one.x += step; },
      ArrowUp: () => { one.y -= step; }, ArrowDown: () => { one.y += step; },
      '+': () => { one.size *= 1.1; }, '=': () => { one.size *= 1.1; }, '-': () => { one.size /= 1.1; },
      '[': () => { one.turn -= 8; }, ']': () => { one.turn += 8; },
    };
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      discard();
    } else if (moves[event.key]) {
      event.preventDefault();
      moves[event.key]();
      Object.assign(one, { x: clamp(one.x, 0, 100), y: clamp(one.y, 0, 100), size: clamp(one.size, 0.4, 3) });
      placeSticker(node, one);
    }
  });
  return node;
}

/* ---------- The desk ---------- */

function drawPiece() {
  $('compose-error').textContent = '';
  piece = buildPiece({ ...draft, mine: true, at: new Date() }, (name, value) => {
    draft[name] = value;
    if (name === 'text') drawCount();
    piece.querySelector(`[name="${name}"]`)?.removeAttribute('aria-invalid');
  });
  $('desk').replaceChildren(piece);
  if (draft.media) fillMedia(piece.querySelector('.media'), draft.media.url, draft.media.video, draft.format === 'postcard' || draft.format === 'poster');
  draft.stickers.forEach(addSticker);
  fitAll(piece);
  drawCount();
}

function drawCount() {
  const { max } = FORMATS[draft.format];
  const left = max - draft.text.length;
  $('count-left').textContent = left < max * 0.15 ? (left >= 0 ? `${left} characters left` : `${-left} characters too many`) : '';
}

function drawChoices() {
  for (const input of document.querySelectorAll('#composer input[type="radio"]')) input.checked = draft[input.name] === input.value;
  $('media-remove').hidden = !draft.media;
  $('media-label').textContent = draft.media ? 'Change picture or video' : 'Add a photo, GIF or video';
  $('media-hint').hidden = !(draft.media?.video && (draft.format === 'postcard' || draft.format === 'poster'));
}

let onLook = () => {};
function redrawAll() {
  drawChoices();
  drawPiece();
  onLook(draft.occasion, draft.format === 'wish' && draft.occasion === 'christmas' ? SANTA : OCCASIONS[draft.occasion].lettering);
}

const choice = (name, value, label, picture) => el('label', { className: `choice choice-${name}` },
  el('input', { type: 'radio', name, value }), picture, el('span', { className: 'choice-name', textContent: label }));

export function startDraft({ occasion, format, stamp: chosen }) {
  draft = { ...blank(occasion), ...(format && { format }), ...(chosen && { stamp: chosen }), place: draft.place };
  redrawAll();
}

export function rememberPlace(place) {
  if (!draft.place && place) draft.place = place;
}

export function showComposer() {
  redrawAll();
}

/* ---------- Checking and packing ---------- */

function readPrice(text) {
  const clean = text.replace(/[£\s]/g, '').replace(',', '.');
  if (!clean) return { error: 'Add a rough price.' };
  if (!/^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(clean)) return { error: 'Use numbers for the price, like 12 or 12.50.' };
  const value = Number(clean);
  if (value === 0) return { error: 'The price has to be more than £0.' };
  if (value > LIMIT) return { error: `That is over £${LIMIT}. Pick something a little smaller.` };
  return { value };
}

function findProblem() {
  const { format, media } = draft;
  const text = draft.text.trim();
  const over = text.length - FORMATS[format].max;
  if (over > 0) return ['text', `A ${FORMATS[format].name.toLowerCase()} holds ${FORMATS[format].max} characters. Take out ${over}.`];
  if (format === 'wish') {
    if (!text) return ['text', 'Write your wish first.'];
    const price = readPrice(draft.price);
    if (price.error) return ['price', price.error];
    const link = readLink(draft.link);
    if (link.error) return ['link', link.error];
  } else if (format === 'poster') {
    if (!draft.title.trim() && !media) return ['title', 'Give your poster a headline or a picture first.'];
  } else if (!text && !media && !draft.stickers.length) {
    return ['text', `Your ${format} is still empty. Write something, or add a picture or sticker.`];
  }
  return null;
}

// Returns what will be locked and sent, or null after pointing at what is missing.
export function packDraft() {
  const problem = findProblem();
  $('compose-error').textContent = problem ? problem[1] : '';
  if (problem) {
    const field = piece.querySelector(`[name="${problem[0]}"]`);
    field.setAttribute('aria-invalid', 'true');
    field.focus();
    return null;
  }
  const { format, occasion, media } = draft;
  const text = draft.text.trim();
  return {
    occasion,
    stamp: draft.stamp,
    stickers: draft.stickers.map(({ name, x, y, size, turn }) => ({ name, x: +x.toFixed(2), y: +y.toFixed(2), size: +size.toFixed(3), turn: +turn.toFixed(1) })),
    ...(media && { media: { type: media.type, width: media.width, height: media.height, parts: media.parts, preview: media.preview } }),
    ...(format === 'wish' && { type: 'wish', wish: text, price: readPrice(draft.price).value, link: readLink(draft.link).value }),
    ...(format !== 'wish' && { type: 'post', format, text }),
    ...(format === 'poster' && { title: draft.title.trim() }),
    ...(format === 'postcard' && { place: draft.place.trim() }),
  };
}

/* ---------- Start ---------- */

async function chooseMedia(event) {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  $('compose-error').textContent = '';
  $('media-label').textContent = 'Getting it ready…';
  try {
    const media = await readMediaFile(file);
    if (draft.media) URL.revokeObjectURL(draft.media.url);
    draft.media = media;
    drawPiece();
  } catch (error) {
    $('compose-error').textContent = error.friendly ? error.message : 'That file could not be read. Try another one.';
  }
  drawChoices();
}

export function startComposer({ look }) {
  onLook = look;
  const shape = (name) => el('span', { className: `shape shape-${name}`, ariaHidden: 'true' });
  $('formats').append(...Object.entries(FORMATS).map(([id, { name }]) => choice('format', id, name, shape(id))));
  $('occasions').append(...Object.entries(OCCASIONS).map(([id, { name }]) => {
    const swatch = el('span', { className: 'swatch', ariaHidden: 'true' }, sticker(OCCASIONS[id].stamp));
    swatch.dataset.occasion = id;
    return choice('occasion', id, name, swatch);
  }));
  $('stamps').append(...STAMPS.map((name) => choice('stamp', name, name, stamp(name))));
  $('sticker-tray').append(...STICKERS.map((name) => {
    const button = el('button', { type: 'button', className: 'tray-sticker', ariaLabel: `Add ${name} sticker` }, sticker(name));
    button.addEventListener('click', () => {
      if (draft.stickers.length >= MOST_STICKERS) {
        $('compose-error').textContent = `That is ${MOST_STICKERS} stickers, which is as many as one piece can hold.`;
        return;
      }
      const spot = (draft.stickers.length * 37) % 100; // spreads new stickers out instead of stacking them
      const one = { name, x: 88 - spot * 0.24, y: 10 + ((spot * 7) % 74), size: 1, turn: (spot % 5) * 5 - 10 };
      draft.stickers.push(one);
      const node = addSticker(one);
      node.animate([{ scale: 1.25, opacity: 0 }, { scale: 1, opacity: 1 }], { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    });
    return button;
  }));

  $('composer').addEventListener('change', ({ target }) => {
    if (target.type !== 'radio') return;
    const ownStamp = draft.stamp !== OCCASIONS[draft.occasion].stamp;
    draft[target.name] = target.value;
    if (target.name === 'occasion' && !ownStamp) draft.stamp = OCCASIONS[target.value].stamp;
    redrawAll();
  });
  $('media-file').addEventListener('change', chooseMedia);
  $('media-remove').addEventListener('click', () => {
    URL.revokeObjectURL(draft.media.url);
    draft.media = null;
    drawChoices();
    drawPiece();
  });
}

