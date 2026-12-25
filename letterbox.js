// Everything that talks to the database. Only encrypted data goes in or out.
import { openPair, toBase64, fromBase64 } from './pair.js';

const PART = 1_000_000; // the database holds at most 1 MB per record, so photos and videos are cut into parts
const DAY = 86_400_000;

// Ids start with the time, so asking for "everything since yesterday" is one small query.
const timePrefix = (time) => time.toString(16).padStart(12, '0').replace(/^(.{8})/, '$1-');
export const newId = () => `${timePrefix(Date.now())}-7${crypto.randomUUID().slice(15)}`;

export async function openLetterbox(project, secret) {
  const pair = await openPair(secret);
  const parent = `projects/${project}/databases/(default)/documents/letterboxes/${pair.letterbox}`;

  async function request(path, { body, method = body ? 'POST' : 'GET', timeout = 15000 } = {}) {
    const response = await fetch(`https://firestore.googleapis.com/v1/${parent}${path}`, {
      method,
      signal: AbortSignal.timeout(timeout),
      ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
    if (response.ok) return response.json();
    throw Object.assign(new Error(`Letterbox answered ${response.status}`), { status: response.status });
  }

  async function create(path, body, timeout) {
    try {
      await request(path, { body, timeout });
    } catch (error) {
      if (error.status !== 409) throw error; // 409: an earlier try already delivered this one
    }
  }

  async function unlock({ name, createTime, fields }) {
    const id = name.split('/').pop();
    const at = new Date(createTime);
    try {
      return { ...await pair.open(id, { iv: fields.iv.stringValue, data: fields.data.stringValue }), id, at };
    } catch {
      return { id, at, damaged: true };
    }
  }

  return {
    async all() {
      const found = [];
      let token = '';
      do {
        const { documents = [], nextPageToken = '' } = await request(`/letters?pageSize=300&pageToken=${encodeURIComponent(token)}`);
        found.push(...documents);
        token = nextPageToken;
      } while (token);
      return Promise.all(found.map(unlock));
    },

    // One day of overlap allows for the two phones' clocks disagreeing.
    async since(time) {
      const from = `${parent}/letters/${timePrefix(Math.max(0, time - DAY))}`;
      const rows = await request(':runQuery', {
        body: {
          structuredQuery: {
            from: [{ collectionId: 'letters' }],
            where: { fieldFilter: { field: { fieldPath: '__name__' }, op: 'GREATER_THAN_OR_EQUAL', value: { referenceValue: from } } },
          },
        },
      });
      return Promise.all(rows.filter((row) => row.document).map((row) => unlock(row.document)));
    },

    async post(id, content) {
      const { iv, data } = await pair.seal(id, content);
      await create(`/letters?documentId=${id}`, { fields: { iv: { stringValue: iv }, data: { stringValue: data } } });
    },

    // `ids` is filled in as parts are planned, so a second try continues with the same parts.
    async postMedia(bytes, ids, onPart) {
      const count = Math.ceil(bytes.length / PART);
      while (ids.length < count) ids.push(newId());
      const waiting = [...ids.keys()];
      const worker = async () => {
        for (let i = waiting.shift(); i !== undefined; i = waiting.shift()) {
          const { iv, data } = await pair.sealBytes(ids[i], bytes.subarray(i * PART, (i + 1) * PART));
          await create(`/media?documentId=${ids[i]}`, { fields: { iv: { bytesValue: toBase64(iv) }, data: { bytesValue: toBase64(data) } } }, 120000);
          onPart?.();
        }
      };
      await Promise.all([worker(), worker(), worker()]);
    },

    async media(ids, type) {
      const parts = await Promise.all(ids.map(async (id) => {
        const { fields } = await request(`/media/${id}`, { timeout: 120000 });
        return pair.openBytes(id, { iv: fromBase64(fields.iv.bytesValue), data: fromBase64(fields.data.bytesValue) });
      }));
      return new Blob(parts, { type });
    },

    async remove(id, mediaIds) {
      await request(`/letters/${id}`, { method: 'DELETE' });
      await Promise.allSettled(mediaIds.map((part) => request(`/media/${part}`, { method: 'DELETE' })));
    },
  };
}
