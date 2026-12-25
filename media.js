// Gets a photo, GIF or video from the phone ready to send.
const problem = (message) => Object.assign(new Error(message), { friendly: true });

const PHONE_CANVAS = 16_000_000; // some phones can't draw more pixels than this at once

// Drawing the picture again leaves out hidden details such as where it was taken.
async function redraw(source, width, height, quality, scale = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  const works = context.getImageData(canvas.width - 1, canvas.height - 1, 1, 1).data[3] === 255;
  if (works) context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const blob = works && await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', quality); });
  const size = { width: canvas.width, height: canvas.height };
  canvas.width = 0; // gives the memory back at once
  if (blob) return { blob, ...size };
  const smaller = Math.sqrt(PHONE_CANVAS / (width * height));
  if (smaller < scale) return redraw(source, width, height, quality, smaller);
  throw problem('That picture could not be read. Try another one.');
}
const small = async (source, width, height) => (await redraw(source, width, height, 0.6, Math.min(1, 480 / Math.max(width, height)))).blob;

const until = (node, event) => new Promise((resolve, reject) => {
  node.addEventListener(event, resolve, { once: true });
  node.addEventListener('error', reject, { once: true });
  setTimeout(reject, 20000);
});

async function readVideo(file) {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  Object.assign(video, { muted: true, playsInline: true, preload: 'auto', src: url });
  try {
    await until(video, 'loadedmetadata'); // iPhones hold the rest back until the video is played
  } catch {
    URL.revokeObjectURL(url);
    throw problem('This phone could not read that video. Try another one.');
  }
  let preview = null;
  try {
    video.currentTime = Math.min(0.5, video.duration / 2 || 0);
    await until(video, 'seeked');
    preview = await small(video, video.videoWidth, video.videoHeight);
  } catch { /* The letterbox shows a plain tile when there is no still picture. */ }
  return { url, video: true, type: file.type || 'video/mp4', width: video.videoWidth || 16, height: video.videoHeight || 9, blob: file, preview };
}

async function readPicture(file, most) {
  const picture = await createImageBitmap(file).catch(() => { throw problem('That picture could not be read. Try another one.'); });
  const { width, height } = picture;
  const preview = await small(picture, width, height);
  const full = file.type === 'image/gif'
    ? { blob: file, width, height } // redrawing would stop a GIF from moving
    : await redraw(picture, width, height, 0.9, Math.min(1, most / Math.max(width, height)));
  picture.close();
  return { url: URL.createObjectURL(full.blob), video: false, type: full.blob.type, width: full.width, height: full.height, blob: full.blob, preview };
}

// `most` is the longest side in pixels, for pictures that don't need their full size.
export const readMediaFile = (file, most = Infinity) => (file.type.startsWith('video/') ? readVideo(file) : readPicture(file, most));
