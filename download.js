// Turns letters into files you can keep: pictures, PDFs, text, and the photos and videos themselves.
import { artReady, buildPiece, el, fillMedia, fitAll } from './pieces.js?v=8245019cf9';

const MOST_PIXELS = 16_000_000; // some phones can't draw more than this at once
const WIDTH = 400; // laid out like on a phone, then drawn larger

const dataUrl = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = reject;
  reader.readAsDataURL(blob);
});

const canvasOf = (width, height) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) });
const toBlob = (canvas, type, quality) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be drawn'))), type, quality);
});

/* ---------- Drawing a piece exactly as it looks ---------- */

// A picture may not load anything from outside itself, so the styles and typefaces are packed inside it.
let styles;
async function packStyles() {
  const [sheet] = document.styleSheets;
  let css = [...sheet.cssRules].map((rule) => rule.cssText).join('\n');
  for (const [whole, path] of css.matchAll(/url\("([^"]+)"\)/g)) {
    css = css.replaceAll(whole, `url("${await dataUrl(await (await fetch(new URL(path, sheet.href))).blob())}")`);
  }
  return css;
}

function still(node, scale) {
  const [width, height] = [node.naturalWidth || node.videoWidth, node.naturalHeight || node.videoHeight];
  if (!width) return '';
  const fits = Math.max((node.offsetWidth * scale) / width, (node.offsetHeight * scale) / height);
  const size = node.src.endsWith('.svg') ? fits : Math.min(1, fits); // drawings stay sharp when they grow, photos don't
  const canvas = canvasOf(width * size, height * size);
  canvas.getContext('2d').drawImage(node, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(node.closest('.media, .paper-art') ? 'image/jpeg' : 'image/png', 0.92);
}

const ready = (node) => (node.tagName === 'VIDEO'
  ? new Promise((resolve) => {
    node.addEventListener('loadeddata', resolve, { once: true });
    node.addEventListener('error', resolve, { once: true });
    setTimeout(resolve, 10000);
    if (node.readyState >= 2) resolve();
  })
  : node.decode().catch(() => {}));

// Returns a canvas for each side: two for a postcard, one for everything else.
async function drawSides(post, addMedia) {
  styles ??= packStyles();
  const css = await styles;
  const piece = buildPiece(post);
  piece.classList.add('flat');
  const host = el('div', { className: 'drawing offstage', inert: true }, piece);
  host.dataset.occasion = post.occasion;
  host.style.width = `${WIDTH}px`;
  document.body.append(host);
  try {
    piece.querySelectorAll('.media').forEach(addMedia);
    await artReady();
    await Promise.all([...host.querySelectorAll('img, video')].map(ready));
    fitAll(piece);
    const { width, height } = piece.getBoundingClientRect();
    const scale = Math.min(4, Math.sqrt(MOST_PIXELS / (width * height)));

    const copy = host.cloneNode(true);
    copy.classList.remove('offstage');
    const copies = copy.querySelectorAll('img, video');
    host.querySelectorAll('img, video').forEach((node, i) => {
      const image = el('img', { src: still(node, scale), className: node.className });
      Object.assign(image.style, { width: `${node.offsetWidth}px`, height: `${node.offsetHeight}px` });
      copies[i].replaceWith(image);
    });
    // Text copied from other programs can hold invisible signs that a drawing may not contain.
    const page = new XMLSerializer().serializeToString(copy).replace(/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|\p{Surrogate}/gu, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject width="${width}" height="${height}"><style xmlns="http://www.w3.org/1999/xhtml">${css.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</style>${page}</foreignObject></svg>`;
    const picture = new Image();
    picture.src = await dataUrl(new Blob([svg], { type: 'image/svg+xml' }));
    await picture.decode();

    const at = piece.getBoundingClientRect();
    const sides = [...piece.querySelectorAll('.face')];
    const draw = () => (sides.length ? sides : [piece]).map((side) => {
      const box = side.getBoundingClientRect();
      const canvas = canvasOf(box.width * scale, box.height * scale);
      const context = canvas.getContext('2d');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(picture, (at.left - box.left) * scale, (at.top - box.top) * scale, width * scale, height * scale);
      return canvas;
    });
    // Safari unpacks typefaces and pictures inside a picture only after the first drawing.
    draw();
    await new Promise((resolve) => { setTimeout(resolve, 250); });
    return draw();
  } finally {
    host.remove();
  }
}

/* ---------- Pictures, PDFs and text ---------- */

async function asPicture(sides) {
  const gap = sides.length > 1 ? 40 : 0;
  const canvas = canvasOf(sides[0].width, sides.reduce((sum, side) => sum + side.height + gap, -gap));
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  let top = 0;
  for (const side of sides) {
    context.drawImage(side, 0, top);
    top += side.height + gap;
  }
  return toBlob(canvas, 'image/png');
}

// The smallest honest PDF: every side is one page, 148 mm wide like a real sheet of notepaper.
async function asPdf(sides) {
  const PAGE = 419.5;
  const chunks = ['%PDF-1.4\n'];
  const starts = [];
  let length = chunks[0].length;
  const add = (...bits) => bits.forEach((bit) => {
    chunks.push(bit);
    length += bit.size ?? bit.length;
  });
  const object = (id, ...bits) => {
    starts[id] = length;
    add(`${id} 0 obj\n`, ...bits, '\nendobj\n');
  };
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${sides.length} /Kids [${sides.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  for (const [i, side] of sides.entries()) {
    const id = 3 + i * 3;
    const height = ((side.height / side.width) * PAGE).toFixed(2);
    const jpeg = await toBlob(side, 'image/jpeg', 0.92);
    const place = `q ${PAGE} 0 0 ${height} 0 0 cm /I Do Q`;
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE} ${height}] /Resources << /XObject << /I ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`);
    object(id + 1, `<< /Type /XObject /Subtype /Image /Width ${side.width} /Height ${side.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.size} >>\nstream\n`, jpeg, '\nendstream');
    object(id + 2, `<< /Length ${place.length} >>\nstream\n${place}\nendstream`);
  }
  const table = length;
  add(`xref\n0 ${starts.length}\n0000000000 65535 f \n`);
  for (const start of starts.slice(1)) add(`${String(start).padStart(10, '0')} 00000 n \n`);
  add(`trailer\n<< /Size ${starts.length} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  return new Blob(chunks, { type: 'application/pdf' });
}

const asText = (post, about) => new Blob([[
  about,
  post.place && `Posted from ${post.place}`,
  '',
  post.title,
  post.text.trim(),
  post.format === 'wish' && `It costs about £${post.price}`,
  post.link,
].filter((line) => line || line === '').join('\n').trimEnd(), '\n'], { type: 'text/plain;charset=utf-8' });

/* ---------- One ZIP for everything ---------- */

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
async function checksum(blob) {
  let crc = -1;
  for (let at = 0; at < blob.size; at += 4_000_000) {
    for (const byte of new Uint8Array(await blob.slice(at, at + 4_000_000).arrayBuffer())) crc = CRC[(crc ^ byte) & 255] ^ (crc >>> 8);
  }
  return ~crc >>> 0;
}

const numbers = (...pairs) => {
  const bytes = new DataView(new ArrayBuffer(pairs.reduce((sum, [size]) => sum + size, 0)));
  let at = 0;
  for (const [size, value] of pairs) {
    if (size === 2) bytes.setUint16(at, value, true);
    else bytes.setUint32(at, value, true);
    at += size;
  }
  return bytes;
};

function startZip() {
  const chunks = [];
  const list = [];
  let length = 0;
  return {
    get size() { return length; },
    async add(name, blob, date) {
      const path = new TextEncoder().encode(name);
      const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
      const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
      const common = [[2, 20], [2, 0x0800], [2, 0], [2, time], [2, day], [4, await checksum(blob)], [4, blob.size], [4, blob.size], [2, path.length], [2, 0]];
      list.push(numbers([4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, length]), path);
      const head = numbers([4, 0x04034b50], ...common);
      chunks.push(head, path, blob);
      length += head.byteLength + path.length + blob.size;
    },
    finish() {
      const size = list.reduce((sum, bit) => sum + bit.byteLength, 0);
      const end = numbers([4, 0x06054b50], [2, 0], [2, 0], [2, list.length / 2], [2, list.length / 2], [4, size], [4, length], [2, 0]);
      return new Blob([...chunks, ...list, end], { type: 'application/zip' });
    },
  };
}

/* ---------- What the page asks for ---------- */

const ENDINGS = { 'image/jpeg': 'jpg', 'image/gif': 'gif', 'video/quicktime': 'mov', 'video/webm': 'webm' };
const two = (number) => String(number).padStart(2, '0');
const stampOf = (date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}.${two(date.getMinutes())}`;
const safe = (name) => name.replace(/[^\p{L}\p{N} .’'-]/gu, '').trim();

const nameFor = (post, about) => safe(`${stampOf(post.at)} ${about}`);
const nameOriginals = (post, about, blobs) => blobs.map((blob, i) => ({ name: `${nameFor(post, about)}${i ? ` ${i + 1}` : ''}.${ENDINGS[post.media[i].type] ?? 'mp4'}`, blob }));

// `about` describes the post, like "Letter from Anna". `originals` fetches its photos and videos.
export async function makeFile(kind, post, about, originals) {
  const name = nameFor(post, about);
  if (kind === 'original') {
    const files = nameOriginals(post, about, await originals());
    if (files.length === 1) return files[0];
    const zip = startZip();
    for (const file of files) await zip.add(file.name, file.blob, post.at);
    return { name: `${name}.zip`, blob: zip.finish() };
  }
  if (kind === 'text') return { name: `${name}.txt`, blob: asText(post, `${about}, ${stampOf(post.at)}`) };
  let urls = [];
  try {
    if (post.media.length) urls = (await originals()).map((blob) => URL.createObjectURL(blob));
    const sides = await drawSides(post, (box, i) => fillMedia(box, urls[i], post.media[i].video, true));
    return kind === 'pdf' ? { name: `${name}.pdf`, blob: await asPdf(sides) } : { name: `${name}.png`, blob: await asPicture(sides) };
  } finally {
    urls.forEach((url) => URL.revokeObjectURL(url));
  }
}

// ZIP files stop working well past 4 GB, so a very large collection becomes several.
const FULL_ZIP = 2_000_000_000;

export async function makeZips(kind, posts, describe, fetchOriginals, onPost) {
  const zips = [];
  const names = new Set();
  let zip = startZip();
  let missed = 0;
  for (const [i, post] of posts.entries()) {
    onPost(i + 1);
    try {
      let kept;
      const originals = async () => { kept ??= await fetchOriginals(post); return kept; };
      const files = [await makeFile(kind, post, describe(post), originals), ...nameOriginals(post, describe(post), await originals())];
      for (const { name, blob } of files) {
        let unique = name;
        for (let n = 2; names.has(unique); n += 1) unique = name.replace(/(\.\w+)$/, ` ${n}$1`);
        names.add(unique);
        if (zip.size && zip.size + blob.size > FULL_ZIP) {
          zips.push(zip.finish());
          zip = startZip();
        }
        await zip.add(unique, blob, post.at);
      }
    } catch {
      missed += 1;
    }
  }
  if (zip.size) zips.push(zip.finish());
  return { zips, missed };
}
