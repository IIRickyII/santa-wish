import { openPair } from './pair.js';

const LIMIT = 20;
const $ = (id) => document.getElementById(id);

// A private link ends in #database.secret.person. Browsers never send that part to a server, and
// it is not stored on the device either: other pages on the same github.io address could read it.
const [, project, secret, me] = location.hash.match(/^#([a-z][a-z\d-]{4,28}[a-z\d])\.([\w-]{43})\.([ab])$/) ?? [];
addEventListener('hashchange', () => location.reload());

/* ---------- Reading what was typed ---------- */

const readWish = (text) =>
  text.trim() ? { value: text.trim() } : { error: 'Write your wish here first.' };

function readPrice(text) {
  const clean = text.replace(/[£\s]/g, '').replace(',', '.');
  if (!clean) return { error: 'Add a rough price.' };
  if (!/^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(clean)) return { error: 'Use numbers, like 12 or 12.50.' };
  const value = Number(clean);
  if (value === 0) return { error: 'The price has to be more than £0.' };
  if (value > LIMIT) return { error: `That is over £${LIMIT}. Pick something a little smaller.` };
  return { value };
}

function readLink(text) {
  const typed = text.trim();
  if (!typed) return { value: '' };
  const full = /^[a-z][a-z\d+.-]*:/i.test(typed) ? typed : `https://${typed}`;
  const url = !/\s/.test(typed) && URL.canParse(full) ? new URL(full) : null;
  const ok = url && /^https?:$/.test(url.protocol) && url.hostname.includes('.');
  return ok ? { value: url.href } : { error: 'That link looks incomplete. Copy it again, or leave this empty.' };
}

const fields = { wish: readWish, price: readPrice, link: readLink };

function check(name) {
  const { value, error = '' } = fields[name]($(name).value);
  $(name).setAttribute('aria-invalid', String(Boolean(error)));
  $(`${name}-error`).textContent = error;
  return value;
}

/* ---------- The shared letterbox ---------- */

let pair;
let letters = [];

async function request(query, options) {
  const url = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/letterboxes/${pair.letterbox}/letters?${query}`;
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(15000) });
  if (response.ok) return response.json();
  throw Object.assign(new Error(`Letterbox answered ${response.status}`), { status: response.status });
}

async function post(id, content) {
  const { iv, data } = await pair.seal(id, { ...content, from: me });
  try {
    await request(`documentId=${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { iv: { stringValue: iv }, data: { stringValue: data } } }),
    });
  } catch (error) {
    if (error.status !== 409) throw error; // 409: an earlier try already delivered this one
  }
}

async function fetchLetters() {
  const { documents = [] } = await request('pageSize=300');
  return Promise.all(documents.map(async ({ name, createTime, fields: sealed }) => {
    const id = name.split('/').pop();
    try {
      return { id, at: new Date(createTime), ...await pair.open(id, { iv: sealed.iv.stringValue, data: sealed.data.stringValue }) };
    } catch {
      return { id, at: new Date(createTime), damaged: true };
    }
  }));
}

const wishesFrom = (mine) => letters.filter((l) => l.type === 'wish' && (l.from === me) === mine).sort((a, b) => b.at - a.at);
const askedBy = (mine) => letters.some((l) => l.type === 'ask' && (l.from === me) === mine);

/* ---------- Showing it ---------- */

const pounds = (price) => `£${Number.isInteger(price) ? price : price.toFixed(2)}`;
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long' });

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function letterItem({ wish, price, link, at }) {
  const item = element('li', 'paper', '');
  item.append(element('p', 'hand', wish), element('p', '', `About ${pounds(price)}, sent ${day.format(at)}`));
  const { value: href } = readLink(link);
  if (href) {
    const anchor = element('a', '', `Open on ${new URL(href).hostname.replace(/^www\./, '')}`);
    Object.assign(anchor, { href, target: '_blank', rel: 'noopener noreferrer' });
    item.append(anchor);
  }
  return item;
}

function render() {
  const theirs = wishesFrom(false);
  const mine = wishesFrom(true);
  const damaged = letters.filter((l) => l.damaged).length;

  $('count').textContent = theirs.length ? ` (${theirs.length})` : '';
  $('inbox-list').replaceChildren(...theirs.map(letterItem));
  $('inbox-status').textContent = [
    theirs.length ? '' : 'No letters yet.',
    damaged ? `${damaged === 1 ? '1 letter' : `${damaged} letters`} could not be opened.` : '',
  ].join(' ').trim();
  $('mine-list').replaceChildren(...mine.map(letterItem));
  $('mine').hidden = !mine.length;
  $('asked').hidden = !askedBy(false) || mine.length > 0;

  for (const button of document.querySelectorAll('.ask')) button.hidden = theirs.length > 0 || askedBy(true);
  for (const note of document.querySelectorAll('.ask-note')) {
    note.textContent = askedBy(true) && !theirs.length ? 'You have asked. They will see it when they open their link.' : '';
  }
}

let shown = '';
async function refresh() {
  try {
    letters = await fetchLetters();
    const now = letters.map((l) => l.id).sort().join();
    if (now !== shown || !now) render(); // leave the page alone when nothing arrived
    shown = now;
  } catch (error) {
    $('inbox-status').textContent = error.status === 403
      ? 'This link does not open any letters. Ask for a new one.'
      : 'Your letters could not be fetched. Trying again shortly.';
    shown = '';
  }
}

function show(view) {
  for (const name of ['write', 'inbox']) {
    $(name).hidden = name !== view;
    $(`show-${name}`).setAttribute('aria-pressed', String(name === view));
  }
}

/* ---------- Sending ---------- */

// One id per letter, so sending it again after a dropped connection can't deliver it twice.
let attempt = {};
function idFor(wish) {
  const content = JSON.stringify(wish);
  if (attempt.content !== content) attempt = { content, id: crypto.randomUUID() };
  return attempt.id;
}

const letter = $('letter');
const send = $('send');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const upTheChimney = () =>
  calm.matches
    ? { opacity: 0 }
    : { transform: `translateY(${-letter.getBoundingClientRect().bottom - 60}px) rotate(-5deg) scale(.86)` };

function putBack() {
  letter.getAnimations().forEach((animation) => animation.cancel());
  letter.classList.remove('leaving');
  letter.style.height = '';
}

function letterLeaves() {
  const height = letter.offsetHeight;
  $('sent').hidden = false;
  letter.inert = true;
  letter.classList.add('leaving'); // out of the layout, so the page below settles while the letter still covers it
  letter.style.height = `${height}px`;
  const flight = letter.animate([{}, upTheChimney()], {
    duration: calm.matches ? 200 : 800, easing: 'cubic-bezier(0.77, 0, 0.175, 1)', fill: 'forwards',
  });
  flight.onfinish = () => {
    letter.hidden = true;
    putBack();
  };
  $('sent-title').focus({ preventScroll: true });
  scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
}

function letterReturns() {
  putBack();
  $('sent').hidden = true;
  letter.hidden = false;
  letter.inert = false;
  letter.animate([upTheChimney(), {}], { duration: calm.matches ? 200 : 500, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
  $('wish').focus({ preventScroll: true });
}

letter.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (send.getAttribute('aria-disabled') === 'true') return;

  const wish = { type: 'wish' };
  for (const name in fields) wish[name] = check(name);
  const firstWrong = letter.querySelector('[aria-invalid="true"]');
  if (firstWrong) return firstWrong.focus();

  $('send-error').textContent = '';
  send.setAttribute('aria-disabled', 'true');
  send.textContent = 'Sending…';
  try {
    await post(idFor(wish), wish);
    attempt = {};
    letter.reset();
    letterLeaves();
    refresh();
  } catch (error) {
    $('send-error').textContent = error.status === 403
      ? 'Santa could not accept this letter. Open the page again from the link you were sent.'
      : 'Your letter has not reached Santa yet. Check your connection and send it again.';
  } finally {
    send.removeAttribute('aria-disabled');
    send.textContent = 'Send to Santa';
  }
});

async function ask(event) {
  const note = event.currentTarget.parentElement.querySelector('.ask-note');
  const buttons = document.querySelectorAll('.ask');
  buttons.forEach((button) => { button.disabled = true; });
  try {
    await post(crypto.randomUUID(), { type: 'ask' });
    await refresh();
  } catch {
    note.textContent = 'That did not go through. Check your connection and ask again.';
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
  }
}

/* ---------- Start ---------- */

if (secret) {
  pair = await openPair(secret);
  for (const name in fields) {
    $(name).addEventListener('input', () => {
      if ($(name).getAttribute('aria-invalid') === 'true') check(name);
    });
  }
  for (const button of document.querySelectorAll('.ask')) button.addEventListener('click', ask);
  $('again').addEventListener('click', letterReturns);
  $('show-write').addEventListener('click', () => show('write'));
  $('show-inbox').addEventListener('click', () => show('inbox'));
  $('nav').hidden = false;
  show(me === 'a' ? 'inbox' : 'write');
  refresh();
  const refreshIfVisible = () => { if (!document.hidden) refresh(); };
  document.addEventListener('visibilitychange', refreshIfVisible);
  setInterval(refreshIfVisible, 30000);
} else {
  $('no-link').hidden = false;
}
