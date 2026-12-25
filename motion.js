// The post in motion. Opening and sending each read as one gesture, and a tap skips to the end.
import { dress, el, envelopeFront, sticker } from './pieces.js?v=8245019cf9';
import { OCCASIONS } from './occasions.js?v=8245019cf9';

const OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)';
export const GLIDE = 'cubic-bezier(0.32, 0.72, 0, 1)';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const isCalm = () => calm.matches;

// Pictures are unpacked before something moves, or the movement would wait for them halfway.
export const settled = (node) => Promise.race([
  Promise.all([...node.querySelectorAll('img')].map((image) => image.decode().catch(() => {}))),
  new Promise((resolve) => { setTimeout(resolve, 100); }),
]);

// Crossfades from the page as it is to the page after `change`. Browsers that can't do this simply show the new page.
export function swap(change) {
  if (isCalm() || document.hidden || !document.startViewTransition) return void change();
  document.startViewTransition(change).ready.catch(() => {}); // a newer change may overtake this one
}

// Where `node` would have to be to lie on top of `spot`, with their top edges together.
function over(node, spot) {
  const box = node.getBoundingClientRect();
  const scale = spot.width / box.width;
  const x = spot.left + spot.width / 2 - box.left - box.width / 2;
  const y = spot.top + (box.height * scale) / 2 - box.top - box.height / 2;
  return `translate(${x}px, ${y}px) scale(${scale})`;
}

export const layOver = (node, spot) => { if (!isCalm()) node.style.transform = over(node, spot); };

const done = (animation) => animation.finished.catch(() => {});
export const appear = (dialog) => done(dialog.animate([{ opacity: 0 }, { opacity: 1 }], { duration: isCalm() ? 0 : 160, easing: 'ease-out' }));

// A letter grows out of the small one that was tapped, and goes back to it.
export const rise = (piece, spot) => (isCalm() ? undefined : done(piece.animate([{ transform: over(piece, spot) }, { transform: 'none' }], { duration: 380, easing: GLIDE })));
export function sink(dialog, piece, spot) {
  if (isCalm()) return undefined;
  if (piece && spot) piece.animate([{ transform: 'none' }, { transform: over(piece, spot) }], { duration: 260, easing: GLIDE, fill: 'forwards' });
  return done(dialog.animate([{ opacity: 1 }, { opacity: spot ? 1 : 0, offset: 0.35 }, { opacity: 0 }], { duration: spot ? 240 : 160, easing: 'ease-out', fill: 'forwards' }));
}

function envelope(post) {
  const parts = { front: envelopeFront(post), lining: el('span'), pocket: el('span'), flap: el('span') };
  for (const [name, node] of Object.entries(parts)) {
    node.classList.add('envelope', `envelope-${name}`);
    node.dataset.occasion = post.occasion;
    dress(node, post.envelope);
    node.ariaHidden = 'true';
  }
  return parts;
}

// Runs steps on a stage. A tap on the stage finishes the current step and rushes the rest.
function director(stage) {
  let rushed = false;
  const running = new Set();
  const rush = () => {
    rushed = true;
    running.forEach((animation) => animation.finish());
  };
  stage.addEventListener('pointerdown', rush);
  return {
    async play(nodes, frames, duration, easing = OUT, delay = 0) {
      const animations = [nodes].flat().map((node) => node.animate(frames, {
        duration: rushed ? 0 : duration, delay: rushed ? 0 : delay, easing, fill: 'both',
      }));
      animations.forEach((animation) => running.add(animation));
      // The timer covers background tabs, where browsers pause animations.
      await Promise.race([
        Promise.all(animations.map((animation) => animation.finished)).catch(() => {}),
        new Promise((resolve) => { setTimeout(resolve, duration + delay + 250); }),
      ]);
      animations.forEach((animation) => running.delete(animation));
    },
    pause: (time) => (rushed ? undefined : new Promise((resolve) => { setTimeout(resolve, time); })),
    end: () => stage.removeEventListener('pointerdown', rush),
  };
}

// `shown` is how much of the piece can be seen: posters travel rolled up.
const ROLLED = 0.3;
function places(piece, front, shown = 1) {
  const paper = piece.getBoundingClientRect();
  const cover = front.getBoundingClientRect();
  const scale = Math.min((cover.width * 0.88) / paper.width, (cover.height * 0.86) / (paper.height * shown));
  const x = cover.left + cover.width / 2 - paper.left - paper.width / 2;
  const y = cover.top + cover.height / 2 - paper.top - paper.height / 2 + (paper.height * scale * (1 - shown)) / 2;
  return {
    inside: `translate(${x}px, ${y}px) scale(${scale})`,
    risen: `translate(${x}px, ${y - cover.height * 0.7}px) scale(${scale})`,
    full: 'translate(0px, 0px) scale(1)',
  };
}

const TURN = 'perspective(1100px)';
const turnAway = [{ transform: `${TURN} rotateY(0deg)` }, { transform: `${TURN} rotateY(90deg)` }];
const turnIn = [{ transform: `${TURN} rotateY(-90deg)` }, { transform: `${TURN} rotateY(0deg)` }];
const flapOpen = [
  { transform: `${TURN} rotateX(0deg)` },
  { transform: `${TURN} rotateX(90deg)`, offset: 0.5, easing: OUT },
  { transform: `${TURN} rotateX(180deg)` },
];

const clear = (piece, parts) => {
  Object.values(parts).forEach((node) => node.remove());
  piece.getAnimations().forEach((animation) => animation.cancel());
  piece.classList.remove('travelling');
};

export async function openEnvelope(stage, piece, post, spot) {
  if (isCalm()) {
    await piece.animate([{ opacity: 0 }, { opacity: 1 }], 200).finished.catch(() => {});
    return;
  }
  const parts = envelope(post);
  const { front, lining, pocket, flap } = parts;
  const back = [lining, pocket, flap];
  stage.append(...back, front);
  const poster = piece.querySelector('.sheet');
  const at = places(piece, front, poster ? ROLLED : 1);
  piece.classList.add('travelling');
  piece.style.visibility = 'hidden';
  back.forEach((node) => { node.style.visibility = 'hidden'; });
  const { play, pause, end } = director(stage);
  const roll = el('span', { className: 'roll' });
  const [rolled, unrolled] = [ROLLED, 1].map((part) => ({
    paper: { clipPath: `inset(0 0 ${100 - part * 100}% 0)` },
    roll: { transform: `translateY(${(poster?.offsetHeight ?? 0) * part}px)`, opacity: 1 },
  }));
  if (poster) {
    poster.style.clipPath = rolled.paper.clipPath;
    roll.style.transform = rolled.roll.transform;
    piece.append(roll);
  }

  await play(front, [{ transform: over(front, spot) }, { transform: 'none' }], 380, GLIDE);
  await pause(100);
  await play(front, turnAway, 170, 'cubic-bezier(0.5, 0, 0.9, 0.7)');
  front.style.visibility = 'hidden';
  back.forEach((node) => { node.style.visibility = ''; });
  await play(back, turnIn, 240);
  piece.style.visibility = '';
  play(piece, [{ transform: at.inside }, { transform: at.inside }], 1);
  const lifted = play(flap, flapOpen, 380, 'linear');
  setTimeout(() => flap.classList.add('open'), 200);
  await play(piece, [{ transform: at.inside }, { transform: at.risen }], 460, OUT, 210);
  await lifted;
  flap.classList.add('open');
  piece.classList.add('out');
  await Promise.all([
    play(piece, [{ transform: at.risen }, { transform: at.full }], 560, IN_OUT),
    play(back, [{ translate: '0 0', opacity: 1 }, { translate: '0 60vh', opacity: 0 }], 460, IN_OUT),
  ]);
  piece.classList.remove('out');
  clear(piece, parts);
  if (poster) {
    await Promise.all([
      play(poster, [rolled.paper, unrolled.paper], 700, IN_OUT),
      play(roll, [rolled.roll, unrolled.roll], 700, IN_OUT),
    ]);
    play(roll, [{ opacity: 1 }, { opacity: 0 }], 160).then(() => roll.remove());
    roll.style.transform = unrolled.roll.transform;
    poster.style.clipPath = '';
    poster.getAnimations().forEach((animation) => animation.cancel());
  }
  end();
}

// `spot` is where the letter lay while it was written.
export async function sendEnvelope(stage, piece, post, spot) {
  if (isCalm()) {
    await piece.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' }).finished.catch(() => {});
    return;
  }
  const parts = envelope(post);
  const { front, lining, pocket, flap } = parts;
  const back = [lining, pocket, flap];
  stage.append(...back, front);
  piece.style.transform = '';
  const at = places(piece, front);
  const from = over(piece, spot);
  piece.classList.add('travelling', 'out');
  front.style.visibility = 'hidden';
  flap.classList.add('open');
  const { play, pause, end } = director(stage);

  play(flap, [flapOpen.at(-1), flapOpen.at(-1)], 1);
  await Promise.all([
    play(back, [{ translate: '0 60vh', opacity: 0 }, { translate: '0 0', opacity: 1 }], 520),
    play(piece, [{ transform: from }, { transform: at.risen }], 520, IN_OUT),
  ]);
  piece.classList.remove('out');
  await play(piece, [{ transform: at.risen }, { transform: at.inside }], 340, IN_OUT);
  const closing = play(flap, [...flapOpen].reverse().map(({ offset, easing, ...frame }) => ({ ...frame, ...(offset && { offset: 1 - offset }) })), 300, 'linear');
  setTimeout(() => flap.classList.remove('open'), 150);
  await closing;
  flap.classList.remove('open');
  piece.style.visibility = 'hidden';
  await play(back, turnAway, 170, 'cubic-bezier(0.5, 0, 0.9, 0.7)');
  back.forEach((node) => { node.style.visibility = 'hidden'; });
  const inked = front.querySelector('.postmark');
  const stuck = front.querySelector('.stamp');
  inked.style.opacity = 0;
  stuck.style.opacity = 0;
  front.style.visibility = '';
  await play(front, turnIn, 240);
  await play(stuck, [{ scale: 1.35, opacity: 0 }, { scale: 1, opacity: 1 }], 200);
  await play(inked, [{ scale: 1.2, opacity: 0 }, { scale: 1, opacity: 0.75 }], 160);
  await pause(180);
  // At Christmas letters go up the chimney. The rest of the year they go by air.
  const away = post.occasion === 'christmas' ? '0 -110vh' : '90vw -80vh';
  await play(front, [{ translate: '0 0', rotate: '0deg', scale: 1 }, { translate: away, rotate: '-8deg', scale: 0.7 }], 640, IN_OUT);
  clear(piece, parts);
  end();
}

// A few of the occasion's stickers drift past once. Never a loop.
export function shower(host, occasion) {
  if (isCalm()) return;
  const kinds = OCCASIONS[occasion].shower;
  for (let i = 0; i < 9; i += 1) {
    const bit = el('span', { className: 'drift', ariaHidden: 'true' }, sticker(kinds[i % kinds.length]));
    bit.style.left = `${6 + i * 10.5 + Math.random() * 5}%`;
    bit.style.width = `${1.5 + Math.random() * 1.25}rem`;
    host.append(bit);
    const sway = (Math.random() - 0.5) * 90;
    bit.animate([
      { transform: 'translate(0, -12vh) rotate(0deg)', opacity: 0 },
      { opacity: 0.9, offset: 0.12 },
      { opacity: 0.9, offset: 0.7 },
      { transform: `translate(${sway}px, 105vh) rotate(${sway * 1.5}deg)`, opacity: 0 },
    ], { duration: 3600 + Math.random() * 1800, delay: Math.random() * 700, easing: 'cubic-bezier(0.3, 0.2, 0.6, 1)', fill: 'both' })
      .onfinish = () => bit.remove();
  }
}

// Turning a postcard: the card follows the finger, then settles on the side the movement was heading for.
export function makeFlippable(card, onTurn) {
  let angle = 0;
  let drag = null;
  let settling = null;
  const draw = () => {
    card.style.transform = `rotateY(${angle}deg)`;
    card.classList.toggle('turned', Math.cos((angle * Math.PI) / 180) < 0);
  };

  function settle(target, velocity = 0) {
    cancelAnimationFrame(settling);
    onTurn(Math.abs(Math.round(target / 180)) % 2 === 1);
    if (isCalm()) {
      angle = target;
      return draw();
    }
    let speed = velocity;
    let last = performance.now();
    const step = (now) => {
      const time = Math.min(0.032, (now - last) / 1000);
      last = now;
      speed += (-170 * (angle - target) - 24 * speed) * time; // a spring with almost no bounce
      angle += speed * time;
      if (Math.abs(angle - target) < 0.2 && Math.abs(speed) < 2) angle = target;
      draw();
      if (angle !== target) settling = requestAnimationFrame(step);
    };
    settling = requestAnimationFrame(step);
  }

  card.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button) return;
    cancelAnimationFrame(settling);
    drag = { x: event.clientX, from: angle, moved: false, trail: [[event.timeStamp, event.clientX]] };
    card.setPointerCapture(event.pointerId);
  });
  card.addEventListener('pointermove', (event) => {
    if (!drag || !event.isPrimary) return;
    const distance = event.clientX - drag.x;
    if (!drag.moved && Math.abs(distance) < 8) return;
    drag.moved = true;
    drag.trail = [...drag.trail.slice(-4), [event.timeStamp, event.clientX]];
    angle = drag.from + (distance / card.clientWidth) * 180;
    draw();
  });
  const release = (event) => {
    if (!drag || !event.isPrimary) return;
    const { moved, from, trail } = drag;
    drag = null;
    if (!moved) return settle(Math.round(angle / 180) * 180 + (event.type === 'pointerup' ? 180 : 0));
    const [start, end] = [trail[0], trail.at(-1)];
    const speed = (((end[1] - start[1]) / Math.max(1, end[0] - start[0])) * 1000 * 180) / card.clientWidth;
    const heading = Math.round((angle + speed * 0.2) / 180) * 180;
    settle(Math.max(from - 180, Math.min(from + 180, heading)), speed);
  };
  card.addEventListener('pointerup', release);
  card.addEventListener('pointercancel', release);
  return () => settle(Math.round(angle / 180) * 180 + 180);
}
