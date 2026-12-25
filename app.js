import { openLetterbox, newId, newPinnedId, partIds, timeOf } from './letterbox.js?v=8245019cf9';
import { OCCASIONS, comingUp, occasionOn, readUs } from './occasions.js?v=8245019cf9';
import { FORMATS, buildPiece, buildTile, el, envelopeFront, fetchArtWith, filesOf, fillMedia, fitAll, lettering, longDay, readPost } from './pieces.js?v=8245019cf9';
import { appear, layOver, makeFlippable, openEnvelope, rise, sendEnvelope, settled, shower, sink, swap } from './motion.js?v=8245019cf9';
import { makeFile, makeZips } from './download.js?v=8245019cf9';
import { draft, filesToSend, isStarted, isTouched, packDraft, rememberPlace, showComposer, startComposer, startDraft } from './composer.js?v=8245019cf9';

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
const us = () => readUs(every('us')[0]);
const them = me === 'a' ? 'b' : 'a';
const nameOf = (person) => us().names[person];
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

/* ---------- Pictures brought along: stickers, stamps and backgrounds ---------- */

const art = new Map();
fetchArtWith(({ file, type }) => {
  if (!art.has(file.id)) {
    const url = box.file(partIds(file), type).then((blob) => URL.createObjectURL(blob));
    url.catch(() => art.delete(file.id)); // asked for again next time
    art.set(file.id, url);
  }
  return art.get(file.id);
});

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

function turnTo(next) {
  view = next;
  for (const name of ['letterbox', 'write', 'us']) {
    $(name).hidden = name !== view;
    $(`show-${name}`).setAttribute('aria-pressed', String(name === view));
  }
  if (view === 'us') showSpace();
  if (view === 'write') showComposer();
  else look(today());
  return settled(view === 'write' ? $('desk') : $('title'));
}

function write(occasion, format, stamp) {
  swap(() => {
    reader.close();
    if (!isStarted()) startDraft({ occasion, format, stamp });
    scrollTo(0, 0);
    return turnTo('write');
  });
}

/* ---------- The wall ---------- */

const previews = new Map();
const watcher = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    watcher.unobserve(target);
    const { preview } = target.post.media[0];
    if (!preview.length) continue;
    if (!previews.has(preview[0])) previews.set(preview[0], box.file(preview, 'image/jpeg').then((blob) => URL.createObjectURL(blob)));
    previews.get(preview[0]).then(
      (url) => target.append(el('img', { src: url, alt: '' })),
      () => previews.delete(preview[0]),
    );
  }
}, { rootMargin: '300px' });

function wallItem(post) {
  const button = el('button', { type: 'button', className: 'pin' }, buildTile(post));
  button.append(el('span', { className: 'pin-name', textContent: describe(post) }), el('span', { className: 'pin-day', textContent: longDay(post.at) }));
  button.id = `post-${post.id}`;
  button.addEventListener('click', () => read(post, button.firstChild));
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
  button.addEventListener('click', () => read(post, button.firstChild, true));
  return el('li', {}, button);
}

// What already hangs on the wall stays there, so its pictures don't have to be drawn again.
const hung = new Map();
function hang(list, all, build) {
  all.forEach((post, i) => {
    const key = `${list.id} ${post.id} ${describe(post)} ${post.forWhom}`;
    if (!hung.has(key)) hung.set(key, build(post));
    if (list.children[i] !== hung.get(key)) list.insertBefore(hung.get(key), list.children[i] ?? null);
  });
  while (list.children.length > all.length) list.lastChild.remove();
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
  hang($('sealed-list'), sealed, sealedItem);
  $('wall').hidden = !rest.length;
  hang($('wall-list'), rest, wallItem);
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
// The newest three months come first. Earlier post is fetched when somebody asks for it.
const MONTHS = 90 * 86_400_000;
const BEFORE_ANY_LETTER = Date.UTC(2026, 10, 1);
let reach = Date.now() - MONTHS;
const add = (found) => { for (const letter of found) letters.set(letter.id, letter); };

async function fetchEarlier() {
  const before = posts().length;
  for (let step = MONTHS; reach > 0 && posts().length === before; step *= 2) {
    const from = reach - step < BEFORE_ANY_LETTER ? 0 : reach - step;
    add(await box.since(from, reach));
    reach = from;
  }
  $('earlier').hidden = reach === 0 || !await box.hasBefore(reach);
}

// Usually only what is new is fetched. Now and then the last months are, to notice what the other one removed.
let lookedAtAll = 0;
async function refresh(pause = 3_600_000) {
  try {
    const now = Date.now();
    const newest = Math.max(0, ...[...letters.values()].map((letter) => letter.at.getTime()));
    const everything = !newest || now - lookedAtAll > pause;
    const from = Math.max(reach, now - MONTHS);
    const found = await box.since(everything ? from : newest);
    if (everything) {
      const still = new Set(found.map(({ id }) => id));
      for (const { id, at } of letters.values()) if (timeOf(id) >= from && at < now - 60_000 && !still.has(id)) letters.delete(id);
      lookedAtAll = now;
    }
    add(found);
    if (!loaded) {
      clearAbandoned();
      box.hasBefore(reach).then((more) => { $('earlier').hidden = !more; }, () => {});
    }
    loaded = true;
    const held = [...letters.keys()].sort().join();
    if (held !== shown || !held) render(); // leave the page alone when nothing arrived
    shown = held;
  } catch (error) {
    $('status').textContent = {
      403: 'This link does not open any letters. Ask for a new one.',
      429: 'The letterbox has reached its free limit for today. It opens again tomorrow.',
    }[error.status] ?? 'Your letters could not be fetched. Trying again shortly.';
    shown = '';
  }
}

/* ---------- Reading ---------- */

const reader = $('reader');
let closeReader = () => {};

async function showOne(place, { parts, preview, type, video }, quiet) {
  const what = video ? 'video' : 'picture';
  const note = el('p', { className: 'media-note', textContent: `Fetching the ${what}…` });
  place.append(note);
  // The small version from the wall keeps the place warm.
  previews.get(preview[0])?.then((url) => { if (note.isConnected) place.prepend(el('img', { src: url, alt: '' })); }, () => {});
  let done = 0;
  const onPart = () => {
    done += 1;
    if (parts.length > 4) note.textContent = `Fetching the ${what}… ${Math.round((done / parts.length) * 100)}%`;
  };
  try {
    const url = URL.createObjectURL(await box.file(parts, type, onPart));
    if (!video) await Object.assign(new Image(), { src: url }).decode().catch(() => {});
    fillMedia(place, url, video, quiet);
    return url;
  } catch {
    place.replaceChildren(el('p', { className: 'media-note', textContent: 'It could not be fetched. Close this and open it again.' }));
    return '';
  }
}

const showMedia = (piece, post) => Promise.all([...piece.querySelectorAll('.media')].map((place, i) => showOne(place, post.media[i], post.format === 'postcard' || post.format === 'poster')));

function setStage(post) {
  reader.dataset.occasion = post.occasion;
  const piece = buildPiece(post);
  $('stage').replaceChildren(piece);
  $('reader-after').hidden = true;
  if (!reader.open) reader.showModal();
  reader.scrollTop = 0;
  fitAll(piece);
  document.fonts.ready.then(() => { if (piece.isConnected) fitAll(piece); }); // handwriting may arrive a moment later
  return piece;
}

// `small` is the tile or envelope that was tapped.
async function read(post, small, sealed = false) {
  const spot = small.getBoundingClientRect();
  const piece = setStage(post);
  const media = showMedia(piece, post);
  let current = true;
  closeReader = () => {
    current = false;
    media.then((urls) => urls.forEach((url) => URL.revokeObjectURL(url)));
    if (sealed) render();
  };

  $('reader-title').replaceChildren(post.format === 'letter' && post.occasion !== 'everyday' ? lettering(OCCASIONS[post.occasion].lettering) : '');
  const opening = openings().get(post.id);
  $('reader-note').textContent = `${describe(post)}, ${longDay(post.at)}.${post.mine ? (opening ? ` Opened ${longDay(opening.at)}.` : ' Not opened yet.') : ''}`;
  $('reader-remove').hidden = !post.mine;
  $('reader-remove').onclick = () => remove(post);
  $('reader-reply').hidden = post.mine;
  $('reader-reply').onclick = () => write(post.occasion);

  offerDownloads(post);

  // An envelope somebody dressed up is kept with its letter.
  let kept = null;
  $('reader-envelope').hidden = !post.decorated;
  $('reader-envelope').textContent = 'See the envelope';
  $('reader-envelope').onclick = () => swap(() => {
    if (kept) kept.remove();
    kept = kept ? null : envelopeFront(post);
    if (kept) $('stage').append(kept);
    piece.hidden = Boolean(kept);
    $('reader-flip').hidden = Boolean(kept) || !card;
    $('reader-envelope').textContent = kept ? `See the ${FORMATS[post.format].name.toLowerCase()}` : 'See the envelope';
  });

  const card = piece.querySelector('.card');
  $('reader-flip').hidden = !card;
  if (card) {
    const turned = (back) => { $('reader-flip').textContent = back ? 'See the picture' : 'Read the back'; };
    turned(false);
    $('reader-flip').onclick = makeFlippable(card, turned);
  }

  appear(reader).then(() => { if (current) small.style.visibility = 'hidden'; }); // it is in your hands now
  goBack = () => {
    small.style.visibility = '';
    const tile = document.getElementById(`post-${post.id}`)?.firstChild;
    const at = tile?.getBoundingClientRect();
    return sink(reader, piece, !kept && !$('reader-after').hidden && at?.width && at.bottom > 0 && at.top < innerHeight ? at : null);
  };

  if (!sealed) await rise(piece, spot);
  else {
    const id = newId();
    letters.set(id, { type: 'opened', post: post.id, from: me, id, at: new Date() });
    send(id, { type: 'opened', post: post.id }).catch(() => {}); // if this fails, the letter is simply sealed again next time
    await openEnvelope($('stage'), piece, post, spot);
    if (current) shower(reader, post.occasion);
  }
  if (current) $('reader-after').hidden = false;
}

// Closing puts the letter back where it hangs, and only then closes for real.
let goBack = () => sink(reader);
let leaving = false;
async function leave() {
  if (leaving) return;
  leaving = true;
  closeReader();
  closeReader = () => {};
  await goBack();
  reader.close();
}
reader.addEventListener('cancel', (event) => {
  event.preventDefault();
  leave();
});
reader.addEventListener('close', () => {
  closeReader();
  closeReader = () => {};
  goBack = () => sink(reader);
  leaving = false;
  reader.getAnimations().forEach((animation) => animation.cancel());
  document.querySelectorAll('.pin > .tile, .sealed > .envelope-front').forEach((small) => { small.style.visibility = ''; });
  $('stage').replaceChildren();
  reader.querySelectorAll('.drift').forEach((bit) => bit.remove());
});
$('reader-close').addEventListener('click', leave);

function remove(post) {
  $('confirm-text').textContent = `This ${FORMATS[post.format].name.toLowerCase()} disappears for both of you and can’t be brought back.`;
  $('confirm-error').textContent = '';
  $('confirm').showModal();
  $('confirm-yes').onclick = async () => {
    $('confirm-yes').disabled = true;
    $('confirm-yes').textContent = 'Removing…';
    try {
      await box.remove(post.id, post.files);
      letters.delete(post.id);
      $('confirm').close();
      goBack = () => sink(reader); // there is no place on the wall to go back to
      leave();
      render();
    } catch {
      $('confirm-error').textContent = 'It could not be removed. Check your connection and try again.';
    } finally {
      $('confirm-yes').disabled = false;
      $('confirm-yes').textContent = 'Remove';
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

// Google can switch a free database off for the rest of the month when it goes over its limit,
// so sending stops before that. A paid project has no such line.
const FREE_SPACE = 1_000_000_000;
const inWords = (bytes) => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.ceil(bytes / 1e6)} MB`);
const friendly = (message) => Object.assign(new Error(message), { friendly: true });

async function sendFiles(files, button) {
  if (!files.size) return;
  const size = [...files.keys()].reduce((sum, blob) => sum + blob.size, 0);
  if (!us().paid) {
    const used = await box.mediaSize();
    if (used + size > FREE_SPACE) {
      throw friendly(`This is ${inWords(size)}, and only ${inWords(Math.max(0, FREE_SPACE - used))} of the free 1 GB is left. Download and remove something older, or see “Space” under Us.`);
    }
  }
  // Written down first, so the parts can be cleared away if the page is closed halfway.
  const plans = [...files.values()];
  if (Date.now() - draft.listedAt > 43_200_000) { // after a day the parts may have been cleared away, so they are sent afresh
    draft.listed = '';
    draft.sent.clear();
  }
  const listed = JSON.stringify(plans);
  if (draft.listed !== listed) {
    draft.listed = listed;
    draft.listedAt = Date.now();
    draft.receipts.push(newId());
    draft.receiptSent = false;
  }
  if (!draft.receiptSent) {
    await send(draft.receipts.at(-1), { type: 'upload', files: plans });
    draft.receiptSent = true;
  }

  const total = plans.reduce((sum, { count }) => sum + count, 0);
  let stopped = false;
  const onPart = () => {
    if (total > 4) button.textContent = `Sending… ${Math.min(99, Math.round((draft.sent.size / total) * 100))}%`;
    if (stopped) throw friendly('Stopped. Press Send and it carries on from there.');
  };
  $('stop').hidden = total <= 4;
  $('stop').onclick = () => {
    stopped = true;
    $('stop').hidden = true;
  };
  for (const [blob, plan] of files) await box.sendFile(blob, plan, draft.sent, onPart);
}

// Clears parts of photos and videos that were never sent after all.
function clearAbandoned() {
  const kept = new Set([...letters.values()].filter(({ type, at }) => type !== 'upload' || Date.now() - at < 86_400_000).flatMap(filesOf).map(({ id }) => id));
  for (const raw of every('upload')) {
    if (raw.from !== me || Date.now() - raw.at < 86_400_000) continue;
    box.remove(raw.id, filesOf(raw).filter(({ id }) => !kept.has(id)).flatMap(partIds)).then(() => letters.delete(raw.id), () => {});
  }
}

$('composer').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('send');
  if (button.getAttribute('aria-disabled') === 'true') return;
  if (!packDraft()) return;
  const { media } = draft;
  button.setAttribute('aria-disabled', 'true');
  button.textContent = 'Sending…';
  $('composer').inert = true;
  // A sleeping phone would stop a long video halfway. Not every browser can do this.
  const awake = await navigator.wakeLock?.request('screen').catch(() => null);
  try {
    const content = packDraft();
    if (new TextEncoder().encode(JSON.stringify(content)).length > 28_000) throw friendly('That is more than one letter can hold. Take off a few stickers, or split it in two.');
    const files = filesToSend();
    await sendFiles(files, button);
    const id = idFor(content);
    await send(id, content);
    for (const receipt of draft.receipts) box.remove(receipt).catch(() => {});
    for (const [blob, plan] of files) if (!media.some((one) => one.blob === blob)) art.set(plan.id, Promise.resolve(URL.createObjectURL(blob)));
    attempt = {};
    const raw = { ...content, id, at: new Date(), from: me };
    letters.set(id, raw);

    const post = readOne(raw);
    // The letter is picked up from the desk. The page behind it changes while nothing moves.
    const spot = $('desk').firstChild.getBoundingClientRect();
    $('reader-title').replaceChildren();
    const piece = setStage(post);
    reader.style.opacity = 0;
    layOver(piece, spot);
    piece.querySelectorAll('.media').forEach((place, i) => fillMedia(place, media[i].url, media[i].video, true));
    await settled(piece);
    reader.style.opacity = '';
    await appear(reader);
    startDraft({ occasion: today() });
    turnTo('letterbox');
    render();
    scrollTo(0, 0);
    await sendEnvelope($('stage'), piece, post, spot);
    media.forEach(({ url }) => URL.revokeObjectURL(url));
    if (piece.isConnected) await leave();
    $('sent-note').textContent = `Sent. It is waiting for ${nameOf(them) || 'them'}.`;
    $('sent-note').focus({ preventScroll: true });
    scrollTo(0, 0);
  } catch (error) {
    $('compose-error').textContent = error.friendly ? error.message : {
      403: 'This link can’t send letters. Open the app again from the link you were given.',
      429: 'The letterbox has reached its free limit for today. Try again tomorrow.',
    }[error.status] ?? 'It has not been sent yet. Check your connection and send it again.';
  } finally {
    awake?.release();
    $('stop').hidden = true;
    $('composer').inert = false;
    button.removeAttribute('aria-disabled');
    button.textContent = 'Send';
  }
});

$('earlier').addEventListener('click', async () => {
  $('earlier').disabled = true;
  try {
    await fetchEarlier();
    render();
  } catch {
    $('status').textContent = 'Earlier letters could not be fetched. Check your connection and try again.';
  } finally {
    $('earlier').disabled = false;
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

// What somebody is still filling in stays as it is when new post arrives.
const typed = new Set();
$('us-form').addEventListener('input', ({ target }) => typed.add(target.id));

function renderUs() {
  const saved = us();
  const fill = (id, value) => { if (!typed.has(id) && document.activeElement !== $(id)) $(id).value = value; };
  fill('name-me', nameOf(me));
  fill('name-them', nameOf(them));
  $('paid').checked = saved.paid;
  for (const day of SHARED_DAYS) fill(`date-${day}`, saved[day]);
  for (const [id, person] of Object.entries(birthdays)) {
    const [month, day = ''] = saved[person].split('-');
    fill(`month-${id}`, month);
    fill(`day-${id}`, day);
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

async function saveUs(content) {
  const id = newPinnedId();
  await send(id, content);
  for (const old of every('us')) {
    box.remove(old.id).catch(() => {});
    letters.delete(old.id);
  }
  letters.set(id, { ...content, id, at: new Date(), from: me });
}

$('us-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!loaded) await refresh(); // or empty fields would replace the days saved earlier
  if (!loaded) {
    $('us-note').textContent = 'Your days have not been fetched yet. Check your connection and try again.';
    return;
  }
  const content = { type: 'us', paid: us().paid, names: { [me]: $('name-me').value.trim(), [them]: $('name-them').value.trim() } };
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
    await saveUs(content);
    typed.clear();
    render();
    $('us-note').textContent = 'Saved for both of you.';
  } catch {
    $('us-note').textContent = 'Not saved yet. Check your connection and try again.';
  } finally {
    $('us-save').disabled = false;
  }
});

/* ---------- Keeping a copy ---------- */

const originals = (post) => Promise.all(post.media.map(({ parts, type }) => box.file(parts, type)));

function offer({ name, blob }) {
  const link = el('a', { href: URL.createObjectURL(blob), download: name });
  setTimeout(() => URL.revokeObjectURL(link.href), 600_000); // phones ask first, so the file has to wait for the answer
  return link;
}

function offerDownloads(post) {
  const kinds = $('reader-kinds');
  kinds.hidden = true;
  $('reader-saved').textContent = '';
  const [first, second] = post.media;
  $('reader-original').hidden = !first;
  if (first) $('reader-original').textContent = second ? 'Photos and videos' : first.video ? 'Video' : first.type === 'image/gif' ? 'GIF' : 'Photo';
  $('reader-download').ariaExpanded = 'false';
  $('reader-download').onclick = () => {
    kinds.hidden = !kinds.hidden;
    $('reader-download').ariaExpanded = String(!kinds.hidden);
    if (!kinds.hidden) kinds.scrollIntoView({ block: 'nearest' });
  };
  kinds.onclick = async ({ target }) => {
    const { kind } = target.dataset;
    if (!kind || kinds.inert) return;
    kinds.inert = true;
    $('reader-saved').textContent = 'Getting it ready…';
    try {
      offer(await makeFile(kind, post, describe(post), () => originals(post))).click();
      $('reader-saved').textContent = 'Your download has started.';
    } catch {
      $('reader-saved').textContent = 'It could not be made. Check your connection and try again.';
    } finally {
      kinds.inert = false;
    }
  };
}

$('keep-kinds').addEventListener('click', async ({ target }) => {
  const { kind } = target.dataset;
  if (!kind) return;
  $('keep-kinds').inert = true;
  $('keep-files').replaceChildren();
  $('keep-note').textContent = 'Fetching all your letters…';
  try {
    add(await box.all());
    reach = 0;
    $('earlier').hidden = true;
    const all = posts().reverse();
    const { zips, missed } = await makeZips(kind, all, describe, originals, (n) => { $('keep-note').textContent = `Packing ${n} of ${all.length}…`; });
    $('keep-files').append(...zips.map((blob, i) => {
      const link = offer({ name: zips.length > 1 ? `Our letters ${i + 1}.zip` : 'Our letters.zip', blob });
      link.className = 'button';
      link.textContent = `Save ${link.download} (${inWords(blob.size)})`;
      return link;
    }));
    $('keep-note').textContent = !all.length ? 'There is nothing to keep yet.'
      : missed ? `Ready, but ${missed} of ${all.length} could not be fetched. Try again to include ${missed === 1 ? 'it' : 'them'}.`
        : 'Ready. Save it within ten minutes.';
  } catch {
    $('keep-note').textContent = 'Your letters could not be fetched. Check your connection and try again.';
  } finally {
    $('keep-kinds').inert = false;
    render();
  }
});

async function showSpace() {
  try {
    const used = await box.mediaSize();
    $('space').textContent = !used ? 'No photos or videos yet. The free plan holds 1 GB of them, and letters take up almost nothing.' : us().paid
      ? `Your photos and videos take up ${inWords(used)}.`
      : `Your photos and videos take up ${inWords(used)} of the free 1 GB. Letters take up almost nothing.`;
  } catch {
    $('space').textContent = 'The space could not be added up right now.';
  }
}

$('paid').addEventListener('change', async () => {
  try {
    if (!loaded) throw new Error('Nothing has been fetched yet');
    await saveUs({ ...us(), type: 'us', paid: $('paid').checked });
    $('paid-note').textContent = 'Saved for both of you.';
    showSpace();
  } catch {
    $('paid').checked = !$('paid').checked;
    $('paid-note').textContent = 'Not saved yet. Check your connection and try again.';
  }
});

/* ---------- Start ---------- */

if (secret) {
  box = await openLetterbox(project, secret);
  startComposer({ look, nameThem: () => nameOf(them) || 'them' });
  startDraft({ occasion: today() });
  for (const name of ['letterbox', 'write', 'us']) {
    $(`show-${name}`).addEventListener('click', () => {
      $('sent-note').textContent = '';
      if (name === view) return;
      swap(() => {
        if (name === 'write' && !isTouched()) startDraft({ occasion: today() });
        return turnTo(name);
      });
    });
  }
  $('start').addEventListener('click', () => write(today()));
  $('asked-write').addEventListener('click', () => write(today(), 'wish'));
  // Each lettering is only fetched once somebody picks it. Words written before it arrived are measured again.
  document.fonts.addEventListener('loadingdone', () => { if (view === 'write') fitAll($('desk')); });
  $('nav').hidden = false;
  turnTo('letterbox');
  await refresh();
  const refreshIfVisible = (pause) => { if (!document.hidden && !reader.open) refresh(pause); };
  document.addEventListener('visibilitychange', () => refreshIfVisible(300_000));
  setInterval(refreshIfVisible, 60000); // every look counts towards the free limit
  addEventListener('beforeunload', (event) => { if (isStarted()) event.preventDefault(); });
} else {
  look(occasionOn(new Date(), {}));
  $('no-link').hidden = false;
}
