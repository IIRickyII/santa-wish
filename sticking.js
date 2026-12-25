// Moving stickers around on the paper: one finger moves, two fingers resize and turn.
import { SHAPES, el, placeSticker, stickerFace, stickerName } from './pieces.js?v=5bc8d859e0';

const $ = (id) => document.getElementById(id);
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const SMALLEST = 0.35;
const LARGEST = 4;

let piece;
let layer;
let stickers = []; // the draft's own list, changed in place
let selected = null;
let onChange = () => {};

const unit = () => piece.clientWidth / 100; // one cqw in pixels
const paperHeight = () => layer.clientHeight / unit();

function keepInside(one) {
  one.x = clamp(one.x, 0, 100);
  one.down = clamp(one.down, 0, paperHeight());
  one.size = clamp(one.size, SMALLEST, LARGEST);
}

/* ---------- Choosing one ---------- */

// The handle sits at the corner nearest the middle of the paper, so it never hangs off the edge.
function placeHandle({ node, one }) {
  const [wide, high] = [node.offsetWidth / 2, node.offsetHeight / 2];
  const angle = (one.turn * Math.PI) / 180;
  const middle = { x: ((50 - one.x) / 100) * layer.clientWidth, y: (paperHeight() / 2 - one.down) * unit() };
  const corners = [['right', 'bottom', 1, 1], ['left', 'bottom', -1, 1], ['left', 'top', -1, -1], ['right', 'top', 1, -1]].map(([across, along, x, y]) => ({
    className: `sticker-handle ${across} ${along}`,
    far: Math.hypot(wide * x * Math.cos(angle) - high * y * Math.sin(angle) - middle.x, wide * x * Math.sin(angle) + high * y * Math.cos(angle) - middle.y),
  }));
  node.querySelector('.sticker-handle').className = corners.sort((a, b) => a.far - b.far)[0].className;
}

export function select(next) {
  selected?.node.classList.remove('selected');
  selected = next;
  $('sticker-bar').hidden = !next;
  if (!next) return;
  next.node.classList.add('selected');
  placeHandle(next);
  $('sticker-bar').querySelector('[data-do="shape"]').hidden = !next.one.art;
}
export const selectedSticker = () => selected?.one;

function redraw(changed) {
  keepInside(changed.one);
  placeSticker(changed.node, changed.one);
  if (changed === selected) placeHandle(changed);
}

export function restyle(changes) {
  Object.assign(selected.one, changes);
  selected.node.querySelector('.sticker-face').replaceWith(stickerFace(selected.one));
  redraw(selected);
}

/* ---------- Fingers ---------- */

let held = null;
const measure = ([a, b = a]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.hypot(b.x - a.x, b.y - a.y), angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI });
const points = () => [...(held.pivot ? [held.pivot] : []), ...held.fingers.values()];

// Measures afresh whenever a finger arrives or leaves, so nothing jumps.
function takeHold() {
  held.from = { ...measure(points()), one: { ...held.one } };
}

// While it is held, a sticker is only shifted, turned and scaled as a finished picture. That never makes the paper wait.
function shift() {
  const { node, one, start } = held;
  keepInside(one);
  node.style.translate = `calc(-50% + ${((one.x - start.x) / 100) * start.wide}px) calc(-50% + ${(one.down - start.down) * start.unit}px)`;
  node.style.rotate = `${one.turn}deg`;
  node.style.scale = one.size / start.size;
}

function press(event, target, pivot) {
  held = { ...target, pivot, start: { ...target.one, wide: layer.clientWidth, unit: unit() }, fingers: new Map([[event.pointerId, { x: event.clientX, y: event.clientY }]]) };
  held.node.setPointerCapture(event.pointerId);
  held.node.classList.add('held');
  piece.classList.add('pinching');
  takeHold();
}

function follow(event) {
  if (!held?.fingers.has(event.pointerId)) return;
  held.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  const { from, one } = held;
  const now = measure(points());
  if (from.far > 4) {
    one.size = from.one.size * (now.far / from.far);
    one.turn = from.one.turn + ((now.angle - from.angle + 540) % 360) - 180;
  }
  if (!held.pivot) {
    one.x = from.one.x + ((now.x - from.x) / held.start.wide) * 100;
    one.down = from.one.down + (now.y - from.y) / held.start.unit;
  }
  shift();
}

function letGo(event) {
  if (!held?.fingers.delete(event.pointerId)) return;
  if (held.fingers.size) {
    takeHold();
    return;
  }
  held.node.classList.remove('held');
  Object.assign(held.node.style, { translate: '', scale: '' });
  placeSticker(held.node, held.one);
  piece.classList.remove('pinching');
  held = null;
  if (selected) placeHandle(selected);
}

/* ---------- On the paper ---------- */

function lay(one) {
  const node = el('button', { type: 'button', className: 'sticker', ariaLabel: `${stickerName(one)} sticker. Arrow keys move it, plus and minus resize it, square brackets turn it, Delete removes it.` },
    stickerFace(one), el('span', { className: 'sticker-handle right bottom' }));
  const target = { node, one };
  placeSticker(node, one);
  layer.append(node);

  node.addEventListener('pointerdown', (event) => {
    if (event.button || held) return;
    event.preventDefault();
    event.stopPropagation();
    node.focus({ preventScroll: true });
    select(target);
    const box = node.getBoundingClientRect();
    press(event, target, event.target.closest('.sticker-handle') && { x: box.left + box.width / 2, y: box.top + box.height / 2 });
  });
  node.addEventListener('pointermove', follow);
  node.addEventListener('pointerup', letGo);
  node.addEventListener('pointercancel', letGo);
  node.addEventListener('focus', () => { if (!held && selected !== target) select(target); });
  node.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 6 : 1.5;
    const act = {
      ArrowLeft: () => { one.x -= step; }, ArrowRight: () => { one.x += step; },
      ArrowUp: () => { one.down -= step; }, ArrowDown: () => { one.down += step; },
      '+': actions.bigger, '=': actions.bigger, '-': actions.smaller, '[': actions.left, ']': actions.right,
      Delete: actions.remove, Backspace: actions.remove, Escape: () => { node.blur(); select(null); },
    }[event.key];
    if (!act) return;
    event.preventDefault();
    act();
    if (selected) redraw(selected);
  });
  return target;
}

export function layStickers(nextPiece, list) {
  select(null);
  piece = nextPiece;
  layer = piece.querySelector('.stickers');
  stickers = list;
  for (const one of stickers) {
    keepInside(one);
    lay(one);
  }
  piece.addEventListener('pointerdown', (event) => {
    if (held && !held.pivot && held.fingers.size === 1) { // the second finger may land anywhere on the paper
      event.preventDefault();
      held.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      held.node.setPointerCapture(event.pointerId);
      takeHold();
    } else if (!held) select(null);
  }, { capture: true });
}

// Where the words are, line by line. A text field doesn't tell, so a copy of it is laid out and measured.
function writing() {
  const field = $('desk').querySelector('textarea[name="text"]');
  const box = field?.getBoundingClientRect();
  if (!box?.width || !field.value.trim()) return [];
  const look = getComputedStyle(field);
  const copy = el('div', { textContent: field.value });
  for (const name of ['font', 'letterSpacing', 'padding', 'textAlign']) copy.style[name] = look[name];
  Object.assign(copy.style, { position: 'fixed', left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, boxSizing: 'border-box', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', visibility: 'hidden' });
  document.body.append(copy);
  const range = document.createRange();
  range.selectNodeContents(copy);
  const lines = [...range.getClientRects()].filter(({ width }) => width > 1);
  copy.remove();
  return lines;
}

// The emptiest spot on the part of the paper you can see. Slightly to the right, where words are rarer.
function freeSpot() {
  const tray = $('tools').getBoundingClientRect();
  const area = () => layer.getBoundingClientRect();
  const floor = getComputedStyle($('tools')).position === 'sticky' ? tray.top : innerHeight;
  if (Math.min(area().bottom, floor) - Math.max(area().top, 0) < 110) $('desk').scrollIntoView({ block: 'start' });
  const box = area();
  const top = Math.max(0, -box.top) / unit() + 9;
  const bottom = Math.max(top, (Math.min(box.bottom, floor) - box.top) / unit() - 9);
  const taken = [...layer.parentElement.querySelectorAll('.postal, .postmark, .from-line, .add-picture')].map((node) => node.getBoundingClientRect());
  const lines = [...writing(), ...taken].map((line) => ({ left: (line.left - box.left) / unit(), right: (line.right - box.left) / unit(), top: (line.top - box.top) / unit(), bottom: (line.bottom - box.top) / unit() }));
  const toWords = (x, down) => Math.min(...lines.map(({ left, right, top: high, bottom: low }) => Math.hypot(Math.max(left - x, 0, x - right), Math.max(high - down, 0, down - low))));
  let best = { room: -1 };
  for (let down = top; down <= bottom; down += 6) {
    for (let x = 16; x <= 86; x += 7) {
      const room = Math.min(34, ...stickers.map((other) => Math.hypot(other.x - x, other.down - down)), 9 + toWords(x, down) * 1.6) + x / 12;
      if (room > best.room) best = { room, x, down };
    }
  }
  return { x: best.x, down: best.down };
}

export function stick(what, { choose = true } = {}) {
  const one = { ...what, ...freeSpot(), size: 1, turn: Math.round(Math.random() * 20 - 10) };
  if (what.name?.endsWith('-tape')) one.size = 1.7;
  stickers.push(one);
  const target = lay(one);
  // Long words and tape start fully on the paper.
  const half = target.node.offsetWidth / unit() / 2 + 2;
  one.x = half > 49 ? 50 : Math.min(100 - half, Math.max(half, one.x));
  placeSticker(target.node, one);
  if (choose) select(target);
  // It is pressed on from above, like a real one.
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    target.node.animate([{ scale: 1.35, opacity: 0 }, { scale: 0.96, opacity: 1, offset: 0.7 }, { scale: 1 }], { duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
  }
  onChange();
  return target;
}

const actions = {
  smaller: () => { selected.one.size /= 1.15; },
  bigger: () => { selected.one.size *= 1.15; },
  left: () => { selected.one.turn -= 10; },
  right: () => { selected.one.turn += 10; },
  flip: () => restyle({ flip: !selected.one.flip }),
  shape: () => restyle({ shape: SHAPES[(SHAPES.indexOf(selected.one.shape) + 1) % SHAPES.length] }),
  copy: () => {
    const { x, down, ...same } = selected.one;
    const { size, turn } = same;
    const target = stick(same);
    Object.assign(target.one, { size, turn });
  },
  back: () => {
    const { one, node } = selected;
    stickers.splice(stickers.indexOf(one), 1);
    stickers.unshift(one);
    layer.prepend(node);
  },
  remove: () => {
    const { one, node } = selected;
    const next = node.nextElementSibling ?? node.previousElementSibling;
    stickers.splice(stickers.indexOf(one), 1);
    select(null);
    if (node.contains(document.activeElement)) next?.focus({ preventScroll: true });
    node.remove();
    onChange();
  },
};

export function startSticking(changed) {
  onChange = changed;
  $('sticker-bar').addEventListener('click', ({ target }) => {
    const act = target.closest('[data-do]')?.dataset.do;
    if (!act || !selected) return;
    actions[act]();
    if (selected) redraw(selected);
  });
}
