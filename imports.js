// Bringing in stickers, pictures and GIFs from free websites.
// Only the word you search for or the link you paste is sent, never anything from a letter.
const problem = (message) => Object.assign(new Error(message), { friendly: true });

async function get(url) {
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(60000) })
    .catch(() => { throw problem('That could not be fetched. Check your connection and try again.'); });
  if (!response.ok) throw problem(response.status === 429 ? 'That website needs a short break. Try again in a minute.' : 'There is no picture at that link any more.');
  return response;
}

/* ---------- Free sticker sets, through iconify.design ---------- */

const ICONIFY = 'https://api.iconify.design';
export const SETS = {
  'withicons-kawaii': 'Kawaii', 'withicons-plush': 'Plush', 'withicons-clay': 'Clay', 'withicons-anime': 'Anime', 'withicons-coquette': 'Ribbons', 'withicons-pastel': 'Pastel',
  'withicons-soft3d': 'Soft', 'withicons-sticker': 'Outlined', 'withicons-retro': 'Retro', 'fluent-emoji-flat': 'Emoji', 'withicons-valentine': 'Valentine', 'withicons-christmas': 'Christmas',
  'withicons-halloween': 'Halloween', 'withicons-utsav': 'Festival', 'withicons-rangoli': 'Rangoli',
};
// The sets also hold plain computer symbols. The nice ones come first.
const NICE = /heart|love|star|gift|cake|cat|dog|bear|moon|sun|flower|rose|home|house|tea|coffee|cup|kiss|ring|balloon|cloud|rainbow|bird|fish|butterfly|music|camera|plane|train|letter|candle|crown|party|cookie|candy|ice-cream|fruit|cherry|apple|tree|leaf|snow|smile|face|bunny|rabbit|panda|paw|sparkle|bow|book|umbrella|beach|bell|lantern|diya|pizza|cheers|wine|champagne/;

export async function findStickers(set, word) {
  if (word) {
    const prefixes = set || [...Object.keys(SETS), 'fluent-emoji', 'noto', 'noto-v1'].join();
    return (await (await get(`${ICONIFY}/search?${new URLSearchParams({ query: word, limit: 240, prefixes })}`)).json()).icons;
  }
  const found = await (await get(`${ICONIFY}/collection?prefix=${set}`)).json();
  const names = [...new Set([...(found.uncategorized ?? []), ...Object.values(found.categories ?? {}).flat()])].filter((name) => !/skin-tone|-(medium|light|dark)/.test(name));
  return [...names.filter((name) => NICE.test(name)), ...names.filter((name) => !NICE.test(name))].map((name) => `${set}:${name}`);
}

// One question to the library for a whole page of stickers. They arrive as drawings and are only ever shown as pictures.
export async function loadStickers(ids) {
  const bySet = Map.groupBy ? Map.groupBy(ids, (id) => id.split(':')[0]) : ids.reduce((map, id) => map.set(id.split(':')[0], [...(map.get(id.split(':')[0]) ?? []), id]), new Map());
  const loaded = new Map();
  await Promise.all([...bySet].map(async ([set, members]) => {
    const found = await (await get(`${ICONIFY}/${set}.json?icons=${members.map((id) => id.split(':')[1]).join()}`)).json();
    for (const id of members) {
      const name = id.split(':')[1];
      const icon = found.icons[found.aliases?.[name]?.parent ?? name];
      if (!icon) continue;
      const [width, height] = [icon.width ?? found.width ?? 16, icon.height ?? found.height ?? 16];
      const drawing = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="480" height="${Math.round((480 * height) / width)}" viewBox="0 0 ${width} ${height}">${icon.body}</svg>`;
      loaded.set(id, new Blob([drawing], { type: 'image/svg+xml' }));
    }
  }));
  return ids.filter((id) => loaded.has(id)).map((id) => ({ label: id.split(':')[1].replaceAll('-', ' '), blob: loaded.get(id) }));
}

/* ---------- Free photos, from Wikimedia Commons ---------- */

// Only pictures anyone may use without asking or naming the maker.
export async function findPhotos(word) {
  const query = new URLSearchParams({
    action: 'query', format: 'json', formatversion: 2, origin: '*', generator: 'search', gsrnamespace: 6, gsrlimit: 40,
    gsrsearch: `${word} filetype:bitmap haslicense:unrestricted`, prop: 'imageinfo', iiprop: 'url|size', iiurlwidth: 330,
  });
  const { query: found } = await (await get(`https://commons.wikimedia.org/w/api.php?${query}`)).json();
  return (found?.pages ?? []).sort((a, b) => a.index - b.index).filter(({ imageinfo }) => imageinfo?.[0]?.thumburl?.startsWith('https://thumb.wikimedia.org/')).map(({ title, imageinfo: [{ url, thumburl, width }] }) => {
    const small = thumburl.split('?')[0];
    return { label: title.replace(/^File:|\.\w+$/g, ''), small, full: width > 1920 ? small.replace(/\/330px-/, '/1920px-') : url.split('?')[0] };
  });
}

/* ---------- Links copied from other websites ---------- */

export const SITES = {
  sticker: [['GIPHY stickers', (word) => `https://giphy.com/search/${word || 'love'}-stickers`]],
  photo: [
    ['GIPHY', (word) => `https://giphy.com/search/${word || 'love'}`],
    ['Unsplash', (word) => `https://unsplash.com/s/photos/${word || 'love'}`],
    ['Pexels', (word) => `https://www.pexels.com/search/${word || 'love'}/`],
    ['Pixabay', (word) => `https://pixabay.com/images/search/${word || 'love'}/`],
  ],
};

// These let other pages fetch their pictures. The same list is in the Content-Security-Policy in index.html.
const OPEN = /^((i|media\d?)\.giphy\.com|images\.unsplash\.com|images\.pexels\.com|cdn\.pixabay\.com|(upload|thumb)\.wikimedia\.org)$/;

function pictureAt(url) {
  const host = url.hostname.replace(/^www\./, '');
  const path = url.pathname.split('/').filter(Boolean);
  if (host.endsWith('giphy.com')) {
    const id = /^giphy|^\d+/.test(path.at(-1) ?? '') && path.length > 1 ? path.at(-2) : path.at(-1)?.split('-').at(-1).replace(/\.\w+$/, '');
    if (/^[A-Za-z0-9]{8,}$/.test(id ?? '')) return [`https://i.giphy.com/media/${id}/giphy.gif`];
  }
  if (host === 'pexels.com' && path[0] === 'photo') {
    const [, slug, id] = path[1]?.match(/^(.*?)-?(\d+)$/) ?? [];
    if (id) return [`https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg`, `https://images.pexels.com/photos/${id}/${slug}-${id}.jpeg`];
  }
  return OPEN.test(host) ? [url.href] : [];
}

export async function fetchPicture(text) {
  const link = text.trim().match(/https?:\/\/\S+/)?.[0];
  if (!link || !URL.canParse(link)) throw problem('That is not a link to a picture. Copy the picture or its link, then try again.');
  const places = pictureAt(new URL(link.replace(/^http:/, 'https:')));
  if (!places.length) throw problem('That website doesn’t share its pictures with other pages. Save the picture to your device, then add it from your photos.');
  let failure;
  for (const place of places) {
    try {
      const blob = await (await get(place)).blob();
      if (/^(image\/(?!svg)|video\/)/.test(blob.type)) return blob;
      failure = problem('That link leads to a page, not a picture. Open the picture itself and copy that.');
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}

// What was copied last: a picture if there is one, otherwise the link.
export async function pasted() {
  const items = await navigator.clipboard.read().catch(() => { throw problem('Pasting was not allowed. Paste the link into the box instead.'); });
  for (const item of items) {
    const type = item.types.find((one) => one.startsWith('image/') && one !== 'image/svg+xml');
    if (type) return item.getType(type);
  }
  for (const item of items) {
    const type = ['text/uri-list', 'text/plain'].find((one) => item.types.includes(one));
    if (type) return fetchPicture(await (await item.getType(type)).text());
  }
  throw problem('There is nothing to paste yet. Copy a picture or its link first.');
}

/* ---------- Turning a picture into a sticker ---------- */

const SIZE = 512;
const canvasOf = (width, height) => Object.assign(document.createElement('canvas'), { width, height });

// GIFs stay as they are, so they keep moving. Everything else is redrawn small, and cut-out pictures get a white edge.
export async function makeSticker(blob) {
  const image = new Image();
  const address = URL.createObjectURL(blob);
  image.src = address;
  await image.decode().catch(() => { throw problem('That picture could not be read. Try another one.'); });
  URL.revokeObjectURL(address);
  const { naturalWidth: wide, naturalHeight: high } = image;
  const ratio = wide / high;
  if (blob.type === 'image/gif') return { blob, type: blob.type, ratio, shape: 'plain' };

  const EDGE = 14;
  const scale = (SIZE - EDGE * 2) / Math.max(wide, high);
  const [width, height] = [Math.max(1, Math.round(wide * scale)), Math.max(1, Math.round(high * scale))];
  const cut = canvasOf(width, height);
  const pen = cut.getContext('2d', { willReadFrequently: true });
  pen.drawImage(image, 0, 0, width, height);
  const { data } = pen.getImageData(0, 0, width, height);
  let clear = 0;
  for (let i = 3; i < data.length; i += 4) clear += data[i] < 128;
  const cutOut = clear > (width * height) / 50;

  const sheet = cutOut ? canvasOf(width + EDGE * 2, height + EDGE * 2) : cut;
  if (cutOut) {
    const white = canvasOf(width, height);
    const brush = white.getContext('2d');
    brush.drawImage(cut, 0, 0);
    brush.globalCompositeOperation = 'source-in';
    brush.fillStyle = '#fff';
    brush.fillRect(0, 0, width, height);
    const page = sheet.getContext('2d');
    for (let turn = 0; turn < 32; turn += 1) page.drawImage(white, EDGE + Math.cos((turn * Math.PI) / 16) * 11, EDGE + Math.sin((turn * Math.PI) / 16) * 11);
    page.drawImage(cut, EDGE, EDGE);
  }
  const made = await new Promise((resolve) => { sheet.toBlob(resolve, 'image/webp', 0.9); });
  if (!made) throw problem('That picture could not be read. Try another one.');
  return { blob: made, type: made.type, ratio: sheet.width / sheet.height, shape: cutOut ? 'plain' : 'print' };
}
