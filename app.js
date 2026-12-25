import { openLetterbox, newId } from './letterbox.js';
import { OCCASIONS, comingUp, occasionOn } from './occasions.js';
import { FORMATS, buildPiece, buildTile, el, envelopeFront, fillMedia, fitAll, lettering, longDay, readPost } from './pieces.js';
import { makeFlippable, openEnvelope, sendEnvelope, shower } from './motion.js';
import { draft, isStarted, packDraft, rememberPlace, showComposer, startComposer, startDraft } from './composer.js';

const $ = (id) => document.getElementById(id);

// A private link ends in #database.secret.person. Browsers never send that part to a server, and
// it is not stored on the device either: other pages on the same github.io address could read it.
const [, project, secret, me] = location.hash.match(/^#([a-z][a-z\d-]{4,28}[a-z\d])\.([\w-]{43})\.([ab])$/) ?? [];
addEventListener('hashchange', () => location.reload());

/* ---------- What the letterbox holds ---------- */

let box;
const letters = new Map();
const byAge = (x, y) => y.at - x.at;
const every = (type) => [...letters.values()].filter((letter) => letter.type === type).sort(byAge);
const us = () => every('us')[0] ?? {};
const them = me === 'a' ? 'b' : 'a';
const nameOf = (person) => (us().names?.[person] ?? '').trim();
const describe = (post) => `${FORMATS[post.format].name} ${post.mine ? 'to' : 'from'} ${nameOf(them) || 'them'}`;
const readOne = (raw) => {
  const post = readPost(raw, me);
  return { ...post, forWhom: post.mine ? nameOf(them) || 'them' : nameOf(me) || 'you' };
};
const posts = () => [...every('post'), ...every('wish')].sort(byAge).map(readOne);
const openings = () => new Map(every('opened').map((raw) => [raw.post, raw]));
const isSealed = (post, opened) => !post.mine && !opened.has(post.id);
const today = () => occasionOn(new Date(), us());

const send = (id, content) => box.post(id, { ...content, from: me });

/* ---------- The look of the page ---------- */

let view = 'letterbox';
let lookingAt = '';
function look(occasion, title = OCCASIONS[occasion].lettering) {
  if (lookingAt === `${occasion} ${title[0]}`) return;
  lookingAt = `${occasion} ${title[0]}`;
  document.body.dataset.occasion = occasion;
  $('title').replaceChildren(lettering(title));
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(document.body).getPropertyValue('--page');
}

function show(next) {
  view = next;
  for (const name of ['letterbox', 'write', 'us']) {
    $(name).hidden = name !== view;
    $(`show-${name}`).setAttribute('aria-pressed', String(name === view));
  }
  if (view === 'write') showComposer();
  else look(today());
}

function write(occasion, format, stamp) {
  if (!isStarted()) startDraft({ occasion, format, stamp });
  show('write');
  scrollTo(0, 0);
}

/* ---------- The wall ---------- */

const previews = new Map();
const watcher = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    watcher.unobserve(target);
    const { preview } = target.post.media;
    if (!preview.length) continue;
    if (!previews.has(preview[0])) previews.set(preview[0], box.media(preview, 'image/jpeg').then((blob) => URL.createObjectURL(blob)));
    previews.get(preview[0]).then(
      (url) => target.append(el('img', { src: url, alt: '' })),
      () => previews.delete(preview[0]),
    );
  }
}, { rootMargin: '300px' });

function wallItem(post) {
  const button = el('button', { type: 'button', className: 'pin' }, buildTile(post));
  button.append(el('span', { className: 'pin-name', textContent: describe(post) }), el('span', { className: 'pin-day', textContent: longDay(post.at) }));
  button.addEventListener('click', () => read(post));
  const picture = button.querySelector('.tile-picture');
  if (picture) {
    picture.post = post;
    watcher.observe(picture);
  }
  return el('li', {}, button);
}

function sealedItem(post) {
  const button = el('button', { type: 'button', className: 'sealed', ariaLabel: `Open your new post from ${longDay(post.at)}` }, envelopeFront(post));
  button.firstChild.dataset.occasion = post.occasion;
  button.addEventListener('click', () => read(post, true));
  return el('li', {}, button);
}

function render() {
  const opened = openings();
  const all = posts();
  const sealed = all.filter((post) => isSealed(post, opened));
  const rest = all.filter((post) => !isSealed(post, opened));
  const damaged = [...letters.values()].filter((letter) => letter.damaged).length;

  $('count').textContent = sealed.length ? ` (${sealed.length})` : '';
  $('sealed').hidden = !sealed.length;
  $('sealed-title').textContent = sealed.length === 1 ? 'Something came for you' : `${sealed.length} things came for you`;
  $('sealed-list').replaceChildren(...sealed.map(sealedItem));
  $('wall').hidden = !rest.length;
  $('wall-list').replaceChildren(...rest.map(wallItem));
  $('empty').hidden = all.length > 0;
  $('status').textContent = damaged ? `${damaged === 1 ? '1 letter' : `${damaged} letters`} could not be opened.` : '';

  const newest = (list) => list[0]?.at ?? 0;
  const wishes = all.filter((post) => post.format === 'wish');
  const asks = every('ask');
  const theyAsked = newest(asks.filter((ask) => ask.from !== me)) > newest(wishes.filter((wish) => wish.mine));
  const iAsked = newest(asks.filter((ask) => ask.from === me)) > newest(wishes.filter((wish) => !wish.mine));
  $('asked').hidden = !theyAsked;
  $('asked-text').textContent = `${nameOf(them) || 'Someone special'} would love to know what you are wishing for.`;
  $('ask').textContent = nameOf(them) ? `Ask what ${nameOf(them)} is wishing for` : 'Ask for their wish';
  $('ask').hidden = iAsked;
  $('ask-note').textContent = iAsked ? `You have asked. ${nameOf(them) || 'They'} will see it on opening the app.` : '';

  rememberPlace(all.find((post) => post.mine && post.place)?.place);
  renderUs();
  if (view !== 'write') look(today());
}

let shown = '';
let loaded = false;
async function refresh() {
  try {
    const newest = Math.max(0, ...[...letters.values()].map((letter) => letter.at.getTime()));
    const found = loaded && newest ? await box.since(newest) : await box.all();
    loaded = true;
    for (const letter of found) letters.set(letter.id, letter);
    const now = [...letters.keys()].sort().join();
    if (now !== shown || !now) render(); // leave the page alone when nothing arrived
    shown = now;
  } catch (error) {
    $('status').textContent = error.status === 403
      ? 'This link does not open any letters. Ask for a new one.'
      : 'Your letters could not be fetched. Trying again shortly.';
    shown = '';
  }
}

/* ---------- Reading ---------- */

const reader = $('reader');
let closeReader = () => {};

async function showMedia(piece, post) {
  const boxes = piece.querySelector('.media');
  if (!boxes) return () => {};
  boxes.append(el('p', { className: 'media-note', textContent: post.media.video ? 'Fetching the video…' : 'Fetching the picture…' }));
  try {
    const url = URL.createObjectURL(await box.media(post.media.parts, post.media.type));
    fillMedia(boxes, url, post.media.video, post.format === 'postcard' || post.format === 'poster');
    return () => URL.revokeObjectURL(url);
  } catch {
    boxes.replaceChildren(el('p', { className: 'media-note', textContent: 'It could not be fetched. Close this and open it again.' }));
    return () => {};
  }
}

function setStage(post) {
  reader.dataset.occasion = post.occasion;
  const piece = buildPiece(post);
  $('stage').replaceChildren(piece);
  $('reader-after').hidden = true;
  if (!reader.open) reader.showModal();
  reader.scrollTop = 0;
  fitAll(piece);
  return piece;
}

async function read(post, sealed = false) {
  const piece = setStage(post);
  const media = showMedia(piece, post);
  let current = true;
  closeReader = () => {
    current = false;
    media.then((release) => release());
    if (sealed) render();
  };

  $('reader-title').replaceChildren(post.format === 'letter' && post.occasion !== 'everyday' ? lettering(OCCASIONS[post.occasion].lettering) : '');
  const opening = openings().get(post.id);
  $('reader-note').textContent = `${describe(post)}, ${longDay(post.at)}.${post.mine ? (opening ? ` Opened ${longDay(opening.at)}.` : ' Not opened yet.') : ''}`;
  $('reader-remove').hidden = !post.mine;
  $('reader-remove').onclick = () => remove(post);
  $('reader-reply').hidden = post.mine;
  $('reader-reply').onclick = () => {
    reader.close();
    write(post.occasion);
  };

  const card = piece.querySelector('.card');
  $('reader-flip').hidden = !card;
  if (card) {
    const turned = (back) => { $('reader-flip').textContent = back ? 'See the picture' : 'Read the back'; };
    turned(false);
    $('reader-flip').onclick = makeFlippable(card, turned);
  }

  if (sealed) {
    const id = newId();
    letters.set(id, { type: 'opened', post: post.id, from: me, id, at: new Date() });
    send(id, { type: 'opened', post: post.id }).catch(() => {}); // if this fails, the letter is simply sealed again next time
    await openEnvelope($('stage'), piece, post);
    if (!current) return;
    shower(reader, post.occasion);
  }
  $('reader-after').hidden = false;
}

reader.addEventListener('close', () => {
  closeReader();
  closeReader = () => {};
  $('stage').replaceChildren();
  reader.querySelectorAll('.drift').forEach((bit) => bit.remove());
});
$('reader-close').addEventListener('click', () => reader.close());

function remove(post) {
  $('confirm-text').textContent = `This ${FORMATS[post.format].name.toLowerCase()} disappears for both of you and can’t be brought back.`;
  $('confirm-error').textContent = '';
  $('confirm').showModal();
  $('confirm-yes').onclick = async () => {
    $('confirm-yes').disabled = true;
    try {
      await box.remove(post.id, [...(post.media?.parts ?? []), ...(post.media?.preview ?? [])]);
      letters.delete(post.id);
      $('confirm').close();
      reader.close();
      render();
    } catch {
      $('confirm-error').textContent = 'It could not be removed. Check your connection and try again.';
    } finally {
      $('confirm-yes').disabled = false;
    }
  };
}
$('confirm-no').addEventListener('click', () => $('confirm').close());

/* ---------- Sending ---------- */

// One id per piece, so sending it again after a dropped connection can't deliver it twice.
let attempt = {};
function idFor(content) {
  const text = JSON.stringify(content);
  if (attempt.text !== text) attempt = { text, id: newId() };
  return attempt.id;
}

$('composer').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('send');
  if (button.getAttribute('aria-disabled') === 'true') return;
  if (!packDraft()) return;
  const { media } = draft;
  button.setAttribute('aria-disabled', 'true');
  button.textContent = 'Sending…';
  $('write').inert = true;
  try {
    if (media) {
      const total = Math.ceil(media.bytes.length / 1_000_000) + 1;
      let done = 0;
      const onPart = () => {
        done += 1;
        if (total > 2) button.textContent = `Sending… ${Math.min(99, Math.round((done / total) * 100))}%`;
      };
      if (media.previewBytes) await box.postMedia(media.previewBytes, media.preview, onPart);
      await box.postMedia(media.bytes, media.parts, onPart);
    }
    const content = packDraft();
    const id = idFor(content);
    await send(id, content);
    attempt = {};
    const raw = { ...content, id, at: new Date(), from: me };
    letters.set(id, raw);

    const post = readOne(raw);
    const piece = setStage(post);
    if (media) fillMedia(piece.querySelector('.media'), media.url, media.video, true);
    $('reader-title').replaceChildren();
    startDraft({ occasion: today() });
    show('letterbox');
    render();
    await sendEnvelope($('stage'), piece, post);
    if (media) URL.revokeObjectURL(media.url);
    reader.close();
    $('sent-note').textContent = `Sent. It is waiting for ${nameOf(them) || 'them'}.`;
    $('sent-note').focus({ preventScroll: true });
    scrollTo(0, 0);
  } catch (error) {
    $('compose-error').textContent = {
      403: 'This link can’t send letters. Open the app again from the link you were given.',
      429: 'The letterbox has reached its free limit for today. Try again tomorrow.',
    }[error.status] ?? 'It has not been sent yet. Check your connection and send it again.';
  } finally {
    $('write').inert = false;
    button.removeAttribute('aria-disabled');
    button.textContent = 'Send';
  }
});

$('ask').addEventListener('click', async () => {
  $('ask').disabled = true;
  try {
    await send(newId(), { type: 'ask' });
    await refresh();
  } catch {
    $('ask-note').textContent = 'That did not go through. Check your connection and ask again.';
  } finally {
    $('ask').disabled = false;
  }
});

/* ---------- The two of you ---------- */

const SHARED_DAYS = ['firstDate', 'engagement', 'wedding'];
const birthdays = { me, them };

// Birthdays need no year, so they are a day and a month instead of a date field.
for (const id of Object.keys(birthdays)) {
  const months = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString('en-GB', { month: 'long' }));
  const picker = (part, label, names) => el('select', { id: `${part}-${id}`, ariaLabel: label },
    el('option', { value: '', textContent: label }),
    ...names.map((name, i) => el('option', { value: String(i + 1).padStart(2, '0'), textContent: name })));
  $(`birthday-${id}`).append(picker('day', 'Day', Array.from({ length: 31 }, (_, i) => i + 1)), picker('month', 'Month', months));
}

function renderUs() {
  const saved = us();
  if (!$('us-form').contains(document.activeElement)) {
    $('name-me').value = nameOf(me);
    $('name-them').value = nameOf(them);
    for (const day of SHARED_DAYS) $(`date-${day}`).value = saved[day] ?? '';
    for (const [id, person] of Object.entries(birthdays)) [$(`month-${id}`).value, $(`day-${id}`).value] = (saved[person] ?? '-').split('-');
  }
  const coming = comingUp(new Date(), saved, me, nameOf(them));
  const own = coming.filter(({ days, own: ours }) => ours && days === 0).map(({ name }) => name);
  $('today').hidden = !own.length;
  $('today').textContent = `Today: ${own.join(' and ').replaceAll('Your', 'your')}`;
  $('coming').replaceChildren(...coming.map(({ occasion, stamp, name, date, days }) => {
    const button = el('button', { type: 'button', textContent: 'Write', ariaLabel: `Write for ${name}` });
    button.addEventListener('click', () => write(occasion, 'postcard', stamp));
    const when = days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
    const item = el('li', {},
      el('span', { className: 'swatch', ariaHidden: 'true' }, el('img', { src: `assets/stickers/${stamp}.svg`, alt: '' })),
      el('span', { className: 'coming-name' }, el('strong', { textContent: name }), el('span', { textContent: `${when}, ${longDay(date)}` })),
      button);
    item.firstChild.dataset.occasion = occasion;
    return item;
  }));
}

$('us-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const content = { type: 'us', names: { [me]: $('name-me').value.trim(), [them]: $('name-them').value.trim() } };
  for (const day of SHARED_DAYS) content[day] = $(`date-${day}`).value;
  for (const [id, person] of Object.entries(birthdays)) {
    const [month, day] = [$(`month-${id}`).value, $(`day-${id}`).value];
    if (Boolean(month) !== Boolean(day) || Number(day) > new Date(2000, Number(month), 0).getDate()) {
      $('us-note').textContent = 'Check the birthdays. They need a day and a month that go together.';
      $(`day-${id}`).focus();
      return;
    }
    content[person] = month && `${month}-${day}`;
  }
  $('us-save').disabled = true;
  $('us-note').textContent = '';
  try {
    const id = newId();
    await send(id, content);
    letters.set(id, { ...content, id, at: new Date(), from: me });
    render();
    $('us-note').textContent = 'Saved for both of you.';
  } catch {
    $('us-note').textContent = 'Not saved yet. Check your connection and try again.';
  } finally {
    $('us-save').disabled = false;
  }
});

/* ---------- Start ---------- */

if (secret) {
  box = await openLetterbox(project, secret);
  startComposer({ look });
  startDraft({ occasion: today() });
  for (const name of ['letterbox', 'write', 'us']) {
    $(`show-${name}`).addEventListener('click', () => {
      $('sent-note').textContent = '';
      if (name === 'write') write(today());
      else show(name);
    });
  }
  $('start').addEventListener('click', () => write(today()));
  $('asked-write').addEventListener('click', () => write(today(), 'wish'));
  $('nav').hidden = false;
  show('letterbox');
  await refresh();
  document.fonts.ready.then(() => { if (view === 'write') fitAll($('desk')); });
  const refreshIfVisible = () => { if (!document.hidden && !reader.open) refresh(); };
  document.addEventListener('visibilitychange', refreshIfVisible);
  setInterval(refreshIfVisible, 30000);
  addEventListener('beforeunload', (event) => { if (isStarted()) event.preventDefault(); });
} else {
  look(occasionOn(new Date(), {}));
  $('no-link').hidden = false;
}
