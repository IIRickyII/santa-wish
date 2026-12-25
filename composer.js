// Making something to send: you write, stick and stamp directly on the real thing.
import { OCCASIONS, SANTA } from './occasions.js';
import { FORMATS, LIMIT, buildPiece, el, fillMedia, fitAll, isTooFull, postmark, readLink, sticker } from './pieces.js';
import { layStickers, startSticking } from './sticking.js';
import { showTools, startTools } from './tools.js';
import { readMediaFile } from './media.js';
import { planParts } from './letterbox.js';

const $ = (id) => document.getElementById(id);
const blank = (occasion) => ({ format: 'letter', occasion, title: '', text: '', place: '', price: '', link: '', stamp: OCCASIONS[occasion].stamp, stampArt: null,
  paper: 'lined', tint: '', paperArt: null, pen: 'hand', ink: '', stickers: [], media: null,
  plans: new Map(), sent: new Set(), receipts: [] });

export let draft = blank('everyday');
let piece;

export const isStarted = () => Boolean(draft.text.trim() || draft.title.trim() || draft.price.trim() || draft.link.trim() || draft.stickers.length || draft.media);
// Also true when only the paper, pen or occasion was chosen.
export const isTouched = () => isStarted() || Boolean(draft.touched);

/* ---------- The desk ---------- */

export function drawPiece() {
  $('compose-error').textContent = '';
  piece = buildPiece({ ...draft, mine: true, at: new Date() }, (name, value) => {
    draft[name] = name === 'place' ? value.replace(/\s+/g, ' ') : value;
    if (name === 'place') piece.querySelector('.postmark').replaceWith(postmark(new Date(), draft.place.trim()));
    if (name === 'text') drawCount();
    piece.querySelector(`[name="${name}"]`)?.removeAttribute('aria-invalid');
  });
  $('desk').replaceChildren(piece);
  if (draft.media) fillMedia(piece.querySelector('.media'), draft.media.url, draft.media.video, draft.format === 'postcard' || draft.format === 'poster');
  fitAll(piece);
  layStickers(piece, draft.stickers);
  drawCount();
}

function drawCount() {
  const { max } = FORMATS[draft.format];
  const left = max - draft.text.length;
  $('count-left').textContent = left < max * 0.15 ? (left >= 0 ? `${left} characters left` : `${-left} characters too many`) : '';
}

function drawChoices() {
  for (const input of document.querySelectorAll('#composer input[type="radio"]')) input.checked = draft[input.name] === input.value;
  // The chosen occasion may be far along the row.
  const row = $('occasions');
  const [box, chosen] = [row, row.querySelector('.choice:has(:checked)')].map((node) => node.getBoundingClientRect());
  if (chosen.left < box.left || chosen.right > box.right) row.scrollLeft += chosen.left - box.left - (box.width - chosen.width) / 2;
  if (chosen.top < box.top || chosen.bottom > box.bottom - 24) row.scrollTop += chosen.top - box.top - 4;
  $('media-remove').hidden = !draft.media;
  $('media-label').textContent = draft.media ? 'Change picture or video' : 'Add a photo, GIF or video';
  $('media-hint').hidden = !(draft.media?.video && (draft.format === 'postcard' || draft.format === 'poster'));
}

let onLook = () => {};
function redrawAll() {
  drawChoices();
  drawPiece();
  showTools();
  onLook(draft.occasion, draft.format === 'wish' && draft.occasion === 'christmas' ? SANTA : OCCASIONS[draft.occasion].lettering);
}

const choice = (name, value, label, picture) => el('label', { className: `choice choice-${name}` },
  el('input', { type: 'radio', name, value }), picture, el('span', { className: 'choice-name', textContent: label }));

export function startDraft({ occasion, format, stamp: chosen }) {
  draft = { ...blank(occasion), ...(format && { format }), ...(chosen && { stamp: chosen }), place: draft.place };
  redrawAll();
}

export function rememberPlace(place) {
  if (!draft.place && place && $('write').hidden) draft.place = place; // never behind somebody's back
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
  const full = [...piece.querySelectorAll('[data-fit]')].find(isTooFull);
  if (full) return [full.name, 'That is too many lines to fit. Put a few of them together.'];
  return null;
}

let toSend = new Map();
export const filesToSend = () => toSend;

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
  // Each file keeps its place in the letterbox between tries, so sending again carries on where it stopped.
  toSend = new Map();
  const plan = (blob) => {
    if (!draft.plans.has(blob)) draft.plans.set(blob, planParts(blob));
    toSend.set(blob, draft.plans.get(blob));
    return draft.plans.get(blob);
  };
  const packArt = ({ blob, type, fill }) => ({ file: plan(blob), type, ...(fill && { fill }) });
  const packSticker = ({ name, words, pen, ink, art, ratio, shape, x, down, size, turn, flip }) => ({
    ...(name && { name }), ...(words && { words, pen, ink }), ...(art && { art: packArt(art), ratio: +ratio.toFixed(3), shape }),
    x: +x.toFixed(2), down: +down.toFixed(2), size: +size.toFixed(3), turn: +(turn % 360).toFixed(1), ...(flip && { flip }),
  });
  return {
    occasion,
    stamp: draft.stamp,
    ...(draft.stampArt && { stampArt: packArt(draft.stampArt) }),
    paper: draft.paper, tint: draft.tint, pen: draft.pen, ink: draft.ink,
    ...(draft.paperArt && { paperArt: packArt(draft.paperArt) }),
    stickers: draft.stickers.map(packSticker),
    ...(media && { media: { type: media.type, width: media.width, height: media.height, file: plan(media.blob), ...(media.preview && { preview: plan(media.preview) }) } }),
    ...(format === 'wish' && { type: 'wish', wish: text, price: readPrice(draft.price).value, link: readLink(draft.link).value }),
    ...(format !== 'wish' && { type: 'post', format, text }),
    ...(format === 'poster' && { title: draft.title.trim() }),
    ...(format === 'postcard' && { place: draft.place.trim() }),
  };
}

/* ---------- Start ---------- */

// Takes a photo, GIF or video from the device or from a website.
export async function takeMedia(file) {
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
  startSticking(() => { $('compose-error').textContent = ''; });
  startTools();

  $('composer').addEventListener('change', ({ target }) => {
    if (target.type !== 'radio') return;
    const ownStamp = draft.stampArt || draft.stamp !== OCCASIONS[draft.occasion].stamp;
    draft[target.name] = target.value;
    draft.touched = true;
    if (target.name === 'occasion' && !ownStamp) draft.stamp = OCCASIONS[target.value].stamp;
    redrawAll();
  });
  $('media-file').addEventListener('change', ({ target }) => {
    const [file] = target.files;
    target.value = '';
    if (file) takeMedia(file);
  });
  $('media-remove').addEventListener('click', () => {
    URL.revokeObjectURL(draft.media.url);
    draft.media = null;
    drawChoices();
    drawPiece();
  });
}

