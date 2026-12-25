// The tray under the paper: stickers, words, paper, pens, stamps and pictures.
import { INKS, OURS, PAPERS, PENS, PHRASES, STAMPS, TINTS } from './stickers.js?v=8245019cf9';
import { MOST_STICKERS, dress, el, stamp, sticker, stickerFace } from './pieces.js?v=8245019cf9';
import { SETS, SITES, fetchPicture, findPhotos, findStickers, loadStickers, makeSticker, pasted } from './imports.js?v=8245019cf9';
import { readMediaFile } from './media.js?v=8245019cf9';
import { restyle, selectedSticker, stick } from './sticking.js?v=8245019cf9';
import { decorated, draft, drawPiece, redress, takeMedia } from './composer.js?v=8245019cf9';
import { GLIDE, isCalm } from './motion.js?v=8245019cf9';

const $ = (id) => document.getElementById(id);
const PAGE = 48;
const plainName = (name) => name.replaceAll('-', ' ');
const press = (props, ...inside) => el('button', { type: 'button', ...props }, ...inside);
const say = (text) => { $('compose-error').textContent = text; };

function change(what) {
  const target = 'stampArt' in what ? draft : decorated();
  const artwork = target.paperArt;
  Object.assign(target, what);
  draft.touched = true;
  if (target.paperArt === artwork) redress('stampArt' in what);
  else drawPiece();
  showTools();
}

/* ---------- What happens with a picture somebody brings along ---------- */

async function artFrom(blob) {
  const { blob: made, type, ratio, shape } = await makeSticker(blob);
  return { art: { blob: made, type, url: URL.createObjectURL(made), fill: shape === 'print' }, ratio, shape };
}

function addSticker(what) {
  if (draft.stickers.length + draft.envelope.stickers.length >= MOST_STICKERS) say(`That is ${MOST_STICKERS} stickers, which is as many as one piece can hold.`);
  else stick(what);
}

const take = {
  sticker: async (blob) => addSticker(await artFrom(blob)),
  stamp: async (blob) => change({ stampArt: (await artFrom(blob)).art }),
  paper: async (blob) => {
    const { blob: photo, url } = await readMediaFile(new File([blob], 'paper', { type: blob.type === 'image/gif' ? 'image/png' : blob.type }), 1600);
    change({ paperArt: { blob: photo, type: photo.type, url } });
  },
  photo: (blob) => takeMedia(blob),
};

/* ---------- Finding pictures elsewhere ---------- */

// The same little helper for stickers, stamps, paper and photos: from the device, by pasting, by link, or from free photos.
function finder(kind) {
  const note = el('p', { className: 'note', role: 'status' });
  const results = el('div', { className: 'photo-grid' });
  const attempt = async (job, doing) => {
    note.textContent = doing;
    try {
      await job();
      note.textContent = '';
    } catch (error) {
      note.textContent = error.friendly ? error.message : 'That didn’t work. Try another picture.';
    }
  };
  const bring = (getBlob) => attempt(async () => take[kind](await getBlob()), 'Fetching it…');

  const file = el('input', { type: 'file', accept: 'image/*', ariaLabel: 'Choose from your photos' });
  file.addEventListener('change', () => {
    const [chosen] = file.files;
    file.value = '';
    if (chosen) bring(async () => chosen);
  });
  const link = el('input', { type: 'text', className: 'field', placeholder: 'Or paste a link here', ariaLabel: 'Link to a picture', autocomplete: 'off', autocapitalize: 'none', spellcheck: false, inputMode: 'url' });
  link.addEventListener('paste', (event) => {
    const [copied] = event.clipboardData.files;
    const text = event.clipboardData.getData('text');
    if (!copied && !text) return;
    event.preventDefault();
    bring(async () => copied ?? fetchPicture(text));
  });
  link.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (link.value.trim()) bring(() => fetchPicture(link.value)).then(() => { link.value = ''; });
  });
  const paste = press({ className: 'quiet', textContent: 'Paste' });
  paste.hidden = !navigator.clipboard?.read;
  paste.addEventListener('click', () => bring(pasted));

  const word = el('input', { type: 'search', className: 'field', placeholder: 'Find a free photo', ariaLabel: 'Find a free photo', enterKeyHint: 'search', autocomplete: 'off' });
  const search = () => word.value.trim() && attempt(async () => {
    const found = await findPhotos(word.value.trim());
    results.replaceChildren(...found.map(({ label, small, full }) => {
      const button = press({ ariaLabel: `Use the photo “${label}”` }, el('img', { src: small, alt: '', loading: 'lazy' }));
      button.addEventListener('click', () => bring(() => fetchPicture(full)));
      return button;
    }));
    if (!found.length) throw Object.assign(new Error('Nothing found. Try a simpler word in English.'), { friendly: true });
  }, 'Looking…');
  word.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    search();
  });
  const go = press({ className: 'quiet', textContent: 'Find' });
  go.addEventListener('click', search);

  const sites = [...(kind === 'sticker' ? SITES.sticker : []), ...SITES.photo].map(([name, address]) => {
    const anchor = el('a', { className: 'button quiet', target: '_blank', rel: 'noopener noreferrer', textContent: name, href: address('') });
    anchor.addEventListener('click', () => { anchor.href = address(encodeURIComponent(word.value.trim())); });
    return anchor;
  });

  return el('div', { className: 'finder' },
    el('div', { className: 'finder-row' }, ...(kind === 'photo' ? [] : [el('label', { className: 'file' }, file, el('span', { textContent: 'From your photos' }))]), paste, link),
    note,
    el('div', { className: 'finder-row' }, word, go),
    results,
    el('p', { className: 'small', textContent: 'Free photos come from Wikimedia Commons. It sees the word you look for, never your letter.' }),
    el('p', { className: 'small', textContent: 'Or look on another website. Copy a picture there, come back here and tap Paste.' }),
    el('div', { className: 'finder-row' }, ...sites));
}

/* ---------- Shelves of stickers, also used for stamps ---------- */

function shelf(kind) {
  const names = kind === 'stamp' ? { 'All stamps': STAMPS } : OURS;
  const useOurs = kind === 'stamp' ? (name) => change({ stamp: name, stampArt: null }) : (name) => addSticker({ name });
  const item = (name) => {
    const button = press({ className: `item${name.endsWith('-tape') ? ' wide' : ''}`, ariaLabel: kind === 'stamp' ? `${plainName(name)} stamp` : `Add ${plainName(name)} sticker` }, kind === 'stamp' ? stamp(name) : sticker(name));
    button.dataset.name = name;
    button.querySelector('img').loading = 'lazy';
    button.addEventListener('click', () => useOurs(name));
    return button;
  };

  const word = el('input', { type: 'search', className: 'field', placeholder: kind === 'stamp' ? 'Find a stamp' : 'Find a sticker', ariaLabel: kind === 'stamp' ? 'Find a stamp' : 'Find a sticker', enterKeyHint: 'search', autocomplete: 'off' });
  const chips = el('div', { className: 'chips' });
  const body = el('div', { className: 'shelf' });
  const more = press({ className: 'quiet', textContent: 'Show more', hidden: true });
  const note = el('p', { className: 'note', role: 'status' });
  const finding = finder(kind);
  finding.hidden = true;
  let where = 'ours';
  let round = 0;

  const showOurs = () => {
    const wanted = word.value.trim().toLowerCase();
    const groups = Object.entries(names).map(([title, all]) => [title, all.filter((name) => plainName(name).includes(wanted) || title.toLowerCase().includes(wanted))]).filter(([, found]) => found.length);
    body.replaceChildren(...groups.flatMap(([title, found]) => [el('h3', { textContent: title }), el('div', { className: 'items' }, ...found.map(item))]));
    more.hidden = !wanted;
    more.textContent = `Look for “${wanted}” in the free sets`;
    more.onclick = () => choose('all');
    note.textContent = '';
  };

  const showSet = async () => {
    const mine = ++round;
    const items = el('div', { className: 'items' });
    body.replaceChildren(items);
    more.hidden = true;
    note.textContent = 'Fetching stickers…';
    try {
      const found = await findStickers(where === 'all' ? '' : where, word.value.trim());
      const addPage = async (from) => {
        more.hidden = true;
        const loaded = await loadStickers(found.slice(from, from + PAGE));
        if (mine !== round) return;
        items.append(...loaded.map(({ label, blob }) => {
          const button = press({ className: 'item free', ariaLabel: kind === 'stamp' ? `${label} stamp` : `Add ${label} sticker` }, el('img', { src: URL.createObjectURL(blob), alt: '', draggable: false }));
          button.addEventListener('click', () => take[kind](blob).catch(() => { note.textContent = 'That one could not be used. Try another.'; }));
          return button;
        }));
        note.textContent = found.length ? '' : 'Nothing found. Try a simpler word in English.';
        more.hidden = from + PAGE >= found.length;
        more.textContent = 'Show more';
        more.onclick = () => addPage(from + PAGE).catch(() => { more.hidden = false; note.textContent = 'More could not be fetched. Try again.'; });
      };
      await addPage(0);
    } catch (error) {
      if (mine === round) note.textContent = error.friendly ? error.message : 'These could not be fetched. Check your connection and try again.';
    }
  };

  const show = () => {
    round += 1;
    finding.hidden = where !== 'own';
    word.parentElement.hidden = where === 'own';
    if (where === 'own') {
      body.replaceChildren();
      more.hidden = true;
      note.textContent = '';
    } else if (where === 'ours') showOurs();
    else showSet();
  };
  const choose = (next) => {
    where = next;
    for (const chip of chips.children) chip.ariaPressed = String(chip.dataset.set === next);
    chips.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    show();
  };
  chips.append(...Object.entries({ ours: 'Ours', own: 'Your own', ...SETS }).map(([set, name]) => {
    const chip = press({ className: 'chip', textContent: name });
    chip.dataset.set = set;
    chip.addEventListener('click', () => choose(set));
    return chip;
  }));

  let waiting;
  word.addEventListener('input', () => {
    clearTimeout(waiting);
    if (where === 'ours') showOurs();
    else waiting = setTimeout(show, 450);
  });
  word.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') event.preventDefault();
  });

  const surprise = press({ className: 'quiet', textContent: 'Surprise me' });
  surprise.addEventListener('click', () => {
    const lucky = STAMPS[Math.floor(Math.random() * STAMPS.length)];
    useOurs(lucky);
  });
  const root = el('div', { className: 'shelves' }, chips, el('div', { className: 'finder-row' }, word, surprise), body, note, more, finding,
    el('p', { className: 'small', textContent: 'The sets after “Your own” come from Iconify, a free library. It sees the word you look for, never your letter.' }));
  choose('ours');
  return root;
}

/* ---------- Colours ---------- */

function colours(all, any, chosen, use) {
  const own = el('input', { type: 'color', ariaLabel: any, value: '#d8437b' });
  own.addEventListener('input', () => use(own.value));
  const row = el('div', { className: 'colours' }, ...Object.entries(all).map(([name, value]) => {
    const button = press({ className: 'colour', ariaLabel: name, title: name });
    button.dataset.value = value;
    button.style.setProperty('--colour', value);
    button.addEventListener('click', () => use(value));
    return button;
  }), el('label', { className: 'colour any', title: any }, own));
  const show = () => {
    const now = chosen();
    for (const button of row.querySelectorAll('button')) button.ariaPressed = String(button.dataset.value === now);
    row.lastChild.classList.toggle('chosen', Boolean(now) && !Object.values(all).includes(now));
  };
  return { row, show };
}

// What each tool does to show the choices of the moment. Only the open one needs to.
const shows = { words: [], paper: [], pens: [], stamps: [] };

/* ---------- Words ---------- */

function wordsPanel() {
  const style = { pen: 'bubble', ink: INKS.Red };
  const chosen = () => (selectedSticker()?.words ? selectedSticker() : style);
  const restyleWords = (next) => {
    Object.assign(style, next);
    if (selectedSticker()?.words) restyle(next);
    show();
  };
  const own = el('input', { type: 'text', className: 'field', maxLength: 40, placeholder: 'Your own words or emoji', ariaLabel: 'Your own words or emoji', autocomplete: 'off', enterKeyHint: 'done' });
  const add = () => {
    if (own.value.trim()) addSticker({ words: own.value.trim(), ...style });
    own.value = '';
  };
  own.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    add();
  });
  const button = press({ className: 'quiet', textContent: 'Stick it on' });
  button.addEventListener('click', add);
  const pens = penRow(() => chosen().pen, (pen) => restyleWords({ pen }));
  const inks = colours(INKS, 'Any colour', () => chosen().ink, (ink) => restyleWords({ ink }));
  const phrases = el('div', { className: 'phrases' });
  const show = () => {
    pens.show();
    inks.show();
    phrases.replaceChildren(...PHRASES.map((words) => {
      const phrase = press({ className: 'phrase', ariaLabel: `Add “${words}”` }, stickerFace({ words, ...style }));
      phrase.addEventListener('click', () => addSticker({ words, ...style }));
      return phrase;
    }));
  };
  shows.words.push(show);
  return [el('div', { className: 'finder-row' }, own, button), pens.row, inks.row, phrases];
}

function penRow(chosen, use) {
  const row = el('div', { className: 'pens' }, ...Object.entries(PENS).map(([pen, name]) => {
    const button = press({ className: 'pen', textContent: name });
    button.dataset.pen = pen;
    button.addEventListener('click', () => use(pen));
    return button;
  }));
  return { row, show: () => { for (const button of row.children) button.ariaPressed = String(button.dataset.pen === chosen()); } };
}

/* ---------- Paper and pens ---------- */

function paperPanel() {
  const prints = el('div', { className: 'papers' }, ...Object.entries(PAPERS).map(([paper, name]) => {
    const button = press({ className: 'swatch-paper' }, el('span', { className: 'paper-sample' }), el('span', { textContent: name }));
    button.dataset.name = paper;
    button.addEventListener('click', () => change({ paper, paperArt: null }));
    return button;
  }));
  const tints = colours(TINTS, 'Any colour of paper', () => decorated().tint || TINTS.Cream, (tint) => change({ tint }));
  shows.paper.push(() => {
    tints.show();
    const { paper, paperArt, tint } = decorated();
    const envelope = decorated() !== draft;
    for (const button of prints.children) {
      const { name } = button.dataset;
      button.ariaPressed = String(!paperArt && name === paper);
      // An envelope has its striped edge where a letter has its lines.
      button.hidden = envelope && ['airmail', 'notebook'].includes(name);
      button.lastChild.textContent = envelope && name === 'lined' ? PAPERS.airmail : PAPERS[name];
      dress(button.firstChild, { paper: envelope && name === 'lined' ? 'airmail' : name, tint });
    }
  });
  return [tints.row, prints, el('h3', { textContent: 'Or a picture as the background' }), finder('paper')];
}

function penPanel() {
  const pens = penRow(() => decorated().pen, (pen) => change({ pen }));
  const inks = colours(INKS, 'Any colour of ink', () => decorated().ink, (ink) => change({ ink }));
  shows.pens.push(pens.show, inks.show);
  return [pens.row, inks.row];
}

/* ---------- The tray ---------- */

shows.stamps.push(() => {
  $('tool-stamps').querySelector('.now span').replaceChildren(stamp(draft.stamp, draft.stampArt));
  for (const button of $('tool-stamps').querySelectorAll('[data-name]')) button.ariaPressed = String(!draft.stampArt && button.dataset.name === draft.stamp);
});

const openTab = () => $('tool-tabs').querySelector('[aria-expanded="true"]');
export function showTools() {
  if ($('write').hidden) return;
  for (const show of shows[openTab()?.dataset.tool] ?? []) show();
}

// On a phone the tray slides up from the bottom edge, and back down again.
const isDrawer = () => getComputedStyle($('tools')).position === 'sticky';
function openTool(next) {
  const [tray, panels] = [$('tools'), $('tool-panels')];
  const before = $('tool-tabs').getBoundingClientRect().top;
  const wasOpen = !panels.hidden;
  tray.getAnimations().forEach((animation) => animation.cancel());
  for (const tab of $('tool-tabs').children) tab.ariaExpanded = String(tab.dataset.tool === next && tab.ariaExpanded !== 'true');
  const open = openTab()?.dataset.tool;
  const settle = () => {
    for (const tab of $('tool-tabs').children) $(`tool-${tab.dataset.tool}`).hidden = tab.dataset.tool !== open;
    panels.hidden = !open;
    panels.scrollTop = 0;
  };
  if (!open && isDrawer() && !isCalm() && tray.getBoundingClientRect().bottom > innerHeight - 40) {
    tray.animate([{ transform: 'none' }, { transform: `translateY(${panels.offsetHeight}px)` }], { duration: 200, easing: GLIDE }).onfinish = settle;
    return;
  }
  settle();
  showTools();
  if (isCalm()) return;
  const moved = before - $('tool-tabs').getBoundingClientRect().top;
  if (isDrawer() && Math.abs(moved) > 1) tray.animate([{ transform: `translateY(${moved}px)` }, { transform: 'none' }], { duration: 320, easing: GLIDE });
  if (open && wasOpen) $(`tool-${open}`).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' });
}

// On a phone the tray would cover the paper. Bring the paper up, so every choice can be seen on it.
function pickTool(tool) {
  openTool(tool);
  const paper = $('desk').getBoundingClientRect();
  const hidden = isDrawer() && (innerHeight - $('tools').offsetHeight - paper.top < 150 || paper.bottom < 100);
  if (openTab() && hidden) $('desk').scrollIntoView({ block: 'start', behavior: isCalm() ? 'auto' : 'smooth' });
}

const bringIn = (file) => (file.type.startsWith('video/') ? takeMedia(file) : take.sticker(file))
  .catch((error) => say(error.friendly ? error.message : 'That picture could not be read. Try another one.'));

export function startTools() {
  $('tool-stickers').append(shelf('sticker'));
  $('tool-words').append(...wordsPanel());
  $('tool-paper').append(...paperPanel());
  $('tool-pens').append(...penPanel());
  $('tool-stamps').append(el('p', { className: 'now' }, el('span'), 'Your stamp'), shelf('stamp'));
  $('tool-photo').append(finder('photo'));
  $('tool-tabs').addEventListener('click', ({ target }) => {
    const { tool } = target.closest('button')?.dataset ?? {};
    if (tool) pickTool(tool);
  });
  $('desk').addEventListener('click', ({ target }) => {
    if (target.closest('.postal button, .envelope-stamp') && openTab()?.dataset.tool !== 'stamps') pickTool('stamps');
  });
  if (matchMedia('(min-width: 60rem)').matches) openTool('stickers');

  // Pasting anywhere outside a text field sticks the picture on.
  document.addEventListener('paste', (event) => {
    const [copied] = event.clipboardData.files;
    if ($('write').hidden || $('composer').inert || !copied?.type.startsWith('image/') || event.defaultPrevented) return;
    event.preventDefault();
    bringIn(copied);
  });

  // So does dropping it there. Dropped anywhere else, a file would otherwise replace the page and the letter with it.
  document.addEventListener('dragover', (event) => event.preventDefault());
  document.addEventListener('drop', (event) => {
    if (event.target.closest?.('input, textarea') && !event.dataTransfer.files.length) return;
    event.preventDefault();
    const dropped = [...event.dataTransfer.files].filter(({ type }) => /^(image|video)\//.test(type));
    if ($('write').hidden || $('composer').inert) return;
    dropped.reduce((earlier, file) => earlier.then(() => bringIn(file)), Promise.resolve());
  });
}
