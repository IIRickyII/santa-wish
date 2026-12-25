// Gets a photo, GIF or video from the phone ready to send.
const MB = 1_000_000;
const MOST = { gif: 8 * MB, video: 20 * MB };

const problem = (message) => Object.assign(new Error(message), { friendly: true });
const megabytes = (size) => `${Math.ceil(size / MB)} MB`;
const bytesOf = async (blob) => new Uint8Array(await blob.arrayBuffer());

// Drawing the picture again makes it smaller and leaves out hidden details such as where it was taken.
async function redraw(source, width, height, longest, quality) {
  const scale = Math.min(1, longest / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', quality); });
  if (!blob) throw problem('That picture could not be read. Try another one.');
  return { blob, width: canvas.width, height: canvas.height };
}

const until = (node, event) => new Promise((resolve, reject) => {
  node.addEventListener(event, resolve, { once: true });
  node.addEventListener('error', reject, { once: true });
  setTimeout(reject, 8000);
});

async function readVideo(file) {
  if (file.size > MOST.video) {
    throw problem(`This video is ${megabytes(file.size)}. The most is ${megabytes(MOST.video)}, so trim it or pick a shorter one.`);
  }
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  Object.assign(video, { muted: true, playsInline: true, preload: 'auto', src: url });
  try {
    await until(video, 'loadeddata');
  } catch {
    URL.revokeObjectURL(url);
    throw problem('This phone could not read that video. Try another one.');
  }
  let preview = null;
  try {
    video.currentTime = Math.min(0.5, video.duration / 2 || 0);
    await until(video, 'seeked');
    preview = (await redraw(video, video.videoWidth, video.videoHeight, 480, 0.6)).blob;
  } catch { /* The letterbox shows a plain tile when there is no still picture. */ }
  return { url, video: true, type: file.type || 'video/mp4', width: video.videoWidth || 16, height: video.videoHeight || 9, blob: file, preview };
}

async function readPicture(file) {
  if (file.type === 'image/gif' && file.size > MOST.gif) {
    throw problem(`This GIF is ${megabytes(file.size)}. The most is ${megabytes(MOST.gif)}.`);
  }
  const picture = await createImageBitmap(file).catch(() => { throw problem('That picture could not be read. Try another one.'); });
  const { width, height } = picture;
  const preview = (await redraw(picture, width, height, 480, 0.6)).blob;
  const full = file.type === 'image/gif'
    ? { blob: file, width, height } // redrawing would stop a GIF from moving
    : await redraw(picture, width, height, 1600, 0.84);
  picture.close();
  return { url: URL.createObjectURL(full.blob), video: false, type: full.blob.type, width: full.width, height: full.height, blob: full.blob, preview };
}

export async function readMediaFile(file) {
  const { blob, preview, ...media } = await (file.type.startsWith('video/') ? readVideo(file) : readPicture(file));
  return { ...media, bytes: await bytesOf(blob), previewBytes: preview && await bytesOf(preview), parts: [], preview: [] };
}
