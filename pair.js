// End-to-end encryption for one pair of people. Everything comes from the secret in their links:
// the name of their shared letterbox and the key that locks what they send. Neither can be worked back to the secret.
const utf8 = new TextEncoder();

export function toBase64(bytes) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}
export const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export async function openPair(secret) {
  const raw = fromBase64(secret.replaceAll('-', '+').replaceAll('_', '/'));
  const root = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveBits', 'deriveKey']);
  const use = (purpose) => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: utf8.encode(purpose) });

  const box = new Uint8Array(await crypto.subtle.deriveBits(use('santa-wish letterbox'), root, 256));
  const key = await crypto.subtle.deriveKey(use('santa-wish letters'), root, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  // Tying each item to its id means a stored one can't be passed off as a different one.
  const lock = (iv, id) => ({ name: 'AES-GCM', iv, additionalData: utf8.encode(id) });

  async function sealBytes(id, bytes) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    return { iv, data: new Uint8Array(await crypto.subtle.encrypt(lock(iv, id), key, bytes)) };
  }
  const openBytes = async (id, { iv, data }) => new Uint8Array(await crypto.subtle.decrypt(lock(iv, id), key, data));

  return {
    letterbox: Array.from(box, (byte) => byte.toString(16).padStart(2, '0')).join(''),
    sealBytes,
    openBytes,
    async seal(id, content) {
      const text = utf8.encode(JSON.stringify(content));
      const padded = new Uint8Array(Math.ceil(text.length / 2048) * 2048).fill(32); // spaces hide how long the letter is
      padded.set(text);
      const { iv, data } = await sealBytes(id, padded);
      return { iv: toBase64(iv), data: toBase64(data) };
    },
    async open(id, { iv, data }) {
      return JSON.parse(new TextDecoder().decode(await openBytes(id, { iv: fromBase64(iv), data: fromBase64(data) })));
    },
  };
}
