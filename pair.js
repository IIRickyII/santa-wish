// End-to-end encryption for one pair of people. Everything comes from the secret in their links:
// the name of their shared letterbox and the key that locks each letter. Neither can be worked back to the secret.
const utf8 = new TextEncoder();
const toBase64 = (bytes) => btoa(String.fromCharCode(...bytes));
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export async function openPair(secret) {
  const raw = fromBase64(secret.replaceAll('-', '+').replaceAll('_', '/'));
  const root = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveBits', 'deriveKey']);
  const use = (purpose) => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: utf8.encode(purpose) });

  const box = new Uint8Array(await crypto.subtle.deriveBits(use('santa-wish letterbox'), root, 256));
  const key = await crypto.subtle.deriveKey(use('santa-wish letters'), root, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  // Tying each letter to its id means a stored letter can't be passed off as a different one.
  const lock = (iv, letterId) => ({ name: 'AES-GCM', iv, additionalData: utf8.encode(letterId) });

  return {
    letterbox: Array.from(box, (byte) => byte.toString(16).padStart(2, '0')).join(''),
    async seal(letterId, content) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const text = JSON.stringify(content).padEnd(2048); // padding hides how long the letter is
      const data = await crypto.subtle.encrypt(lock(iv, letterId), key, utf8.encode(text));
      return { iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
    },
    async open(letterId, { iv, data }) {
      const text = await crypto.subtle.decrypt(lock(fromBase64(iv), letterId), key, fromBase64(data));
      return JSON.parse(new TextDecoder().decode(text));
    },
  };
}
