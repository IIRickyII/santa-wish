// Everything that talks to the database. Only encrypted data goes in or out.
import { openPair, toBase64, fromBase64 } from './pair.js?v=8245019cf9';

const PART = 1_000_000; // the database holds at most 1 MB per record, so photos and videos are cut into parts
const DAY = 86_400_000;

// Ids start with the time, so asking for "everything since yesterday" is one small query.
const timePrefix = (time) => time.toString(16).padStart(12, '0').replace(/^(.{8})/, '$1-');
const idWith = (prefix) => `${prefix}-7${crypto.randomUUID().slice(15)}`;
export const newId = () => idWith(timePrefix(Date.now()));
export const timeOf = (id) => parseInt(id.slice(0, 13).replace('-', ''), 16);
// Sorts after every other id, so it comes along with any "everything since" question.
export const newPinnedId = () => idWith('ffffffff-ffff');

// A file of any size is stored as numbered parts: one shared beginning, then the number of the part.
export const planParts = (blob) => ({ id: newId(), count: Math.ceil(blob.size / PART) });
export const partIds = ({ id, count }) => Array.from({ length: count }, (_, i) => id.slice(0, 28) + i.toString(16).padStart(8, '0'));

// Runs a job for every item, a few at a time.
async function eachOf(items, job, atOnce = 4) {
  const waiting = [...items.entries()];
  const worker = async () => {
    try {
      for (let next = waiting.shift(); next; next = waiting.shift()) await job(next[1], next[0]);
    } catch (error) {
      waiting.length = 0; // the others stop too
      throw error;
    }
  };
  await Promise.all(Array.from({ length: atOnce }, worker));
}

// Long transfers meet weak signal, so one part gets a few chances before the whole thing stops.
async function patiently(job) {
  for (let wait = 1000; ; wait *= 2) {
    try {
      return await job();
    } catch (error) {
      if (wait > 4000 || (error.status >= 400 && error.status < 500)) throw error;
      await new Promise((resolve) => { setTimeout(resolve, wait); });
    }
  }
}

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

  const edge = (op, time) => ({ fieldFilter: { field: { fieldPath: '__name__' }, op, value: { referenceValue: `${parent}/letters/${timePrefix(Math.max(0, time))}` } } });
  async function query(from, to, limit) {
    const where = { compositeFilter: { op: 'AND', filters: [edge('GREATER_THAN_OR_EQUAL', from), ...(to ? [edge('LESS_THAN', to)] : [])] } };
    const rows = await request(':runQuery', { body: { structuredQuery: { from: [{ collectionId: 'letters' }], where, ...(limit && { limit }) } }, timeout: 60000 });
    return rows.filter((row) => row.document);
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

    // Everything from `from` on, up to `to`, both times. One day of overlap allows for clocks that disagree.
    async since(from, to) {
      const rows = await query(from - DAY, to);
      return Promise.all(rows.map((row) => unlock(row.document)));
    },

    hasBefore: async (time) => (await query(0, time, 1)).length > 0,

    async post(id, content) {
      const { iv, data } = await pair.seal(id, content);
      await create(`/letters?documentId=${id}`, { fields: { iv: { stringValue: iv }, data: { stringValue: data } } });
    },

    // `sent` remembers finished parts, so a second try carries on where the first one stopped.
    async sendFile(blob, plan, sent, onPart) {
      const ids = partIds(plan);
      await eachOf(ids, async (id, i) => {
        if (sent.has(id)) return;
        const { iv, data } = await pair.sealBytes(id, new Uint8Array(await blob.slice(i * PART, (i + 1) * PART).arrayBuffer()));
        const fields = { iv: { bytesValue: toBase64(iv) }, data: { bytesValue: toBase64(data) }, size: { integerValue: data.length } };
        await patiently(() => create(`/media?documentId=${id}`, { fields }, 120000));
        sent.add(id);
        onPart();
      });
    },

    async file(ids, type, onPart = () => {}) {
      const parts = [];
      await eachOf(ids, async (id, i) => {
        const { fields } = await patiently(() => request(`/media/${id}`, { timeout: 120000 }));
        parts[i] = new Blob([await pair.openBytes(id, { iv: fromBase64(fields.iv.bytesValue), data: fromBase64(fields.data.bytesValue) })]);
        onPart();
      });
      return new Blob(parts, { type });
    },

    // How many bytes all photos and videos take up. The database adds this up itself, so it costs next to nothing.
    async mediaSize() {
      const [{ result }] = await request(':runAggregationQuery', {
        body: { structuredAggregationQuery: { structuredQuery: { from: [{ collectionId: 'media' }] }, aggregations: [{ alias: 'total', sum: { field: { fieldPath: 'size' } } }] } },
      });
      return Number(result.aggregateFields.total.integerValue ?? 0);
    },

    async remove(id, mediaIds = []) {
      // The letter goes last. If the connection drops, it is still there to be removed again and no part is left behind.
      await eachOf(mediaIds, (part) => patiently(() => request(`/media/${part}`, { method: 'DELETE' })), 8);
      await request(`/letters/${id}`, { method: 'DELETE' });
    },
  };
}
