// Making something to send: you write, stick and stamp directly on the real thing.
import { OCCASIONS, SANTA } from './occasions.js?v=8245019cf9';
import { FORMATS, LIMIT, MOST_MEDIA, breaksOf, buildPiece, dress, el, envelopeFront, fillMedia, fitAll, isTooFull, postmark, readLink, stamp, sticker } from './pieces.js?v=8245019cf9';
import { layStickers, startSticking } from './sticking.js?v=8245019cf9';
import { showTools, startTools } from './tools.js?v=8245019cf9';
import { readMediaFile } from './media.js?v=8245019cf9';
import { planParts } from './letterbox.js?v=8245019cf9';
import { GLIDE, isCalm, settled, swap } from './motion.js?v=8245019cf9';

const $ = (id) => document.getElementById(id);
const bare = () => ({ paper: 'lined', tint: '', paperArt: null, pen: 'hand', ink: '', stickers: [] });
const blank = (occasion) => ({ format: 'letter', occasion, title: '', text: '', place: '', price: '', link: '', stamp: OCCASIONS[occasion].stamp, stampArt: null,
  ...bare(), media: [], envelope: { text: '', ...bare() },
  plans: new Map(), sent: new Set(), receipts: [] });

export let draft = blank('everyday');
let piece;
let side = 'inside'; // or 'envelope': which of the two lies on the desk
// Paper, pens and stickers go on whatever lies on the desk.
export const decorated = () => (side === 'envelope' ? draft.envelope : draft);
let forWhom = () => 'them';

export const isStarted = () => Boolean(draft.text.trim() || draft.title.trim() || draft.price.trim() || draft.link.trim() || draft.stickers.length || draft.media.length || draft.envelope.text.trim() || draft.envelope.stickers.length);
// Also true when only the paper, pen or occasion was chosen.
export const isTouched = () => isStarted() || Boolean(draft.touched);

/* ---------- The desk ---------- */

const isCover = () => draft.format === 'postcard' || draft.format === 'poster';

// Remembers how large the words on the envelope are, so they look the same on the other phone.
function noteFit() {
  const line = piece?.querySelector('.envelope-for');
  if (line) draft.envelope.fit = Number(line.style.getPropertyValue('--fit')) || 11;
}

// Safari lays out a new paper flat at first, and the page would jump to the top. So the desk keeps its height meanwhile.
function putOnDesk() {
  const desk = $('desk');
  desk.style.minHeight = `${desk.offsetHeight}px`;
  desk.replaceChildren(piece);
  void desk.offsetHeight;
  desk.style.minHeight = '';
}

function drawEnvelope() {
  piece = envelopeFront({ ...draft, forWhom: forWhom(), at: new Date(), place: draft.place.trim() }, (name, value) => { draft.envelope[name] = value.replace(/\s+/g, ' '); });
  putOnDesk();
  fitAll(piece);
  layStickers(piece, draft.envelope.stickers);
  $('count-left').textContent = '';
}

export function drawPiece() {
  $('compose-error').textContent = '';
  for (const button of $('sides').children) button.ariaPressed = String(button.dataset.side === side);
  $('sides').firstElementChild.textContent = FORMATS[draft.format].name;
  if (side === 'envelope') return drawEnvelope();
  piece = buildPiece({ ...draft, stamped: true, mine: true, at: new Date() }, (name, value) => {
    if (name === 'media') return takeOff(value);
    draft[name] = name === 'place' ? value.replace(/\s+/g, ' ') : value;
    if (name === 'place') piece.querySelector('.postmark').replaceWith(postmark(new Date(), draft.place.trim()));
    if (name === 'text') drawCount();
    piece.querySelector(`[name="${name}"]`)?.removeAttribute('aria-invalid');
  });
  putOnDesk();
  piece.querySelectorAll('.media').forEach((box, i) => fillMedia(box, draft.media[i].url, draft.media[i].video, isCover()));
  fitAll(piece);
  layStickers(piece, draft.stickers);
  drawCount();
}

// Another paper, pen or stamp changes what lies on the desk, without laying it out from scratch.
export function redress(otherStamp) {
  dress(piece, decorated());
  fitAll(piece);
  if (!otherStamp) return;
  const fresh = stamp(draft.stamp, draft.stampArt);
  piece.querySelector('.stamp').replaceWith(fresh);
  if (!isCalm()) fresh.animate([{ scale: 1.25, opacity: 0.4 }, { scale: 1, opacity: 1 }], { duration: 200, easing: GLIDE });
}

function drawCount() {
  const { max } = FORMATS[draft.format];
  const left = max - draft.text.length;
  $('count-left').textContent = left < max * 0.15 ? (left >= 0 ? `${left} characters left` : `${-left} characters too many`) : '';
}

function drawChoices(behavior = 'auto') {
  for (const input of document.querySelectorAll('#composer input[type="radio"]')) input.checked = draft[input.name] === input.value;
  // The chosen occasion may be far along the row.
  const row = $('occasions');
  const [box, chosen] = [row, row.querySelector('.choice:has(:checked)')].map((node) => node.getBoundingClientRect());
  row.scrollBy({
    left: chosen.left < box.left || chosen.right > box.right ? chosen.left - box.left - (box.width - chosen.width) / 2 : 0,
    top: chosen.top < box.top || chosen.bottom > box.bottom - 24 ? chosen.top - box.top - 4 : 0,
    behavior,
  });
  $('media-label').textContent = draft.media.length ? 'Add more photos, GIFs or videos' : 'Add photos, GIFs or videos';
  $('media-hint').hidden = !(isCover() && draft.media.some(({ video }) => video));
}

let onLook = () => {};
function redrawAll(behavior) {
  drawChoices(behavior);
  drawPiece();
  showTools();
  onLook(draft.occasion, draft.format === 'wish' && draft.occasion === 'christmas' ? SANTA : OCCASIONS[draft.occasion].lettering);
}

const choice = (name, value, label, picture) => el('label', { className: `choice choice-${name}` },
  el('input', { type: 'radio', name, value }), picture, el('span', { className: 'choice-name', textContent: label }));

export function startDraft({ occasion, format, stamp: chosen }) {
  draft = { ...blank(occasion), ...(format && { format }), ...(chosen && { stamp: chosen }), place: draft.place };
  side = 'inside';
  redrawAll();
}

export function rememberPlace(place) {
  if (!draft.place && place && $('write').hidden) draft.place = place; // never behind somebody's back
}

export function showComposer() {
  redrawAll();
}

function turnOver(next) {
  noteFit();
  side = next;
  drawPiece();
  showTools();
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
    if (!draft.title.trim() && !media.length) return ['title', 'Give your poster a headline or a picture first.'];
  } else if (!text && !media.length && !draft.stickers.length) {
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
  noteFit();
  if (side === 'envelope') turnOver('inside'); // the letter is what goes into the envelope
  const problem = findProblem();
  $('compose-error').textContent = problem ? problem[1] : '';
  if (problem) {
    const field = piece.querySelector(`[name="${problem[0]}"]`);
    field.setAttribute('aria-invalid', 'true');
    field.focus();
    return null;
  }
  const { format, occasion, media } = draft;
  const text = draft.text.trim() && draft.text; // empty lines above the words keep their place
  const lines = piece.querySelector('.ruled');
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
  const packPaper = ({ paper, tint, pen, ink, paperArt, stickers }) => ({ paper, tint, pen, ink, ...(paperArt && { paperArt: packArt(paperArt) }), stickers: stickers.map(packSticker) });
  const { envelope } = draft;
  const written = envelope.text.trim();
  const dressedUp = written || envelope.stickers.length || envelope.paperArt || envelope.tint || envelope.ink || envelope.paper !== 'lined' || envelope.pen !== 'hand';
  const [first, ...more] = media.map(({ type, width, height, blob, preview }) => ({ type, width, height, file: plan(blob), ...(preview && { preview: plan(preview) }) }));
  return {
    occasion,
    stamped: true,
    stamp: draft.stamp,
    ...(draft.stampArt && { stampArt: packArt(draft.stampArt) }),
    ...packPaper(draft),
    ...(dressedUp && { envelope: { ...packPaper(envelope), ...(written && { text: written, fit: envelope.fit }) } }),
    ...(lines && text && { breaks: breaksOf(lines) }),
    ...(first && { media: first }),
    ...(more.length && { more }),
    ...(format === 'wish' && { type: 'wish', wish: text, price: readPrice(draft.price).value, link: readLink(draft.link).value }),
    ...(format !== 'wish' && { type: 'post', format, text }),
    ...(format === 'poster' && { title: draft.title.trim() }),
    ...(format !== 'poster' && { place: draft.place.trim() }),
  };
}

/* ---------- Start ---------- */

// Takes photos, GIFs and videos from the device or from a website.
export async function takeMedia(...files) {
  const { media } = draft;
  let problem = '';
  for (const [i, file] of files.entries()) {
    if (media.length >= MOST_MEDIA) {
      problem = `One ${FORMATS[draft.format].name.toLowerCase()} holds ${MOST_MEDIA} photos and videos. Send the others in a second one.`;
      break;
    }
    $('media-label').textContent = files.length > 1 ? `Getting ${i + 1} of ${files.length} ready…` : 'Getting it ready…';
    try {
      media.push(await readMediaFile(file));
    } catch (error) {
      problem = error.friendly ? error.message : 'That file could not be read. Try another one.';
    }
  }
  side = 'inside'; // photos go in the letter
  drawPiece();
  drawChoices();
  showTools();
  $('compose-error').textContent = problem;
}

function takeOff(i) {
  const [{ url }] = draft.media.splice(i, 1);
  URL.revokeObjectURL(url);
  drawPiece();
  drawChoices();
}

export function startComposer({ look, nameThem }) {
  onLook = look;
  forWhom = nameThem;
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
    if (target.name === 'format') side = 'inside';
    if (target.name === 'occasion' && !ownStamp) draft.stamp = OCCASIONS[target.value].stamp;
    swap(() => {
      redrawAll(isCalm() ? 'auto' : 'smooth');
      return target.name === 'occasion' && settled($('desk'));
    });
  });
  $('sides').addEventListener('click', ({ target }) => {
    const next = target.dataset.side;
    if (next && next !== side) swap(() => { turnOver(next); return settled($('desk')); });
  });
  $('media-file').addEventListener('change', ({ target }) => {
    const files = [...target.files];
    target.value = '';
    if (files.length) takeMedia(...files);
  });
}

