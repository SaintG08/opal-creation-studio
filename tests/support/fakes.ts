// Test doubles for the Cloudflare bindings: D1 over node:sqlite (real SQL, so races and constraints behave),
// and an in-memory R2 bucket. Not a test file itself (node --test only runs *.test.ts).
import { DatabaseSync } from 'node:sqlite';

export function d1() {
  const db = new DatabaseSync(':memory:');
  const statement = (sql: string) => {
    let args: unknown[] = [];
    const s = {
      bind(...a: unknown[]) { args = a.map((v) => (v === undefined ? null : v)); return s; },
      async first() { return (db.prepare(sql).get(...(args as any[])) as any) ?? null; },
      async all() { return { results: db.prepare(sql).all(...(args as any[])) }; },
      async run() { const r = db.prepare(sql).run(...(args as any[])); return { meta: { changes: Number(r.changes) } }; },
    };
    return s;
  };
  return { raw: db, prepare: statement, async batch(list: { run(): Promise<unknown> }[]) { for (const s of list) await s.run(); } };
}

/** The part of the R2 API the studio uses: put, get, head, delete, list by prefix. */
export function r2() {
  const store = new Map<string, { body: Uint8Array; contentType?: string; uploaded: Date }>();
  const bytesOf = async (v: unknown): Promise<Uint8Array> => {
    if (v instanceof Uint8Array) return v;
    if (v instanceof ArrayBuffer) return new Uint8Array(v);
    if (typeof v === 'string') return new TextEncoder().encode(v);
    return new Uint8Array(await new Response(v as BodyInit).arrayBuffer());
  };
  const obj = (key: string) => {
    const o = store.get(key)!;
    return {
      key, size: o.body.byteLength, uploaded: o.uploaded, httpMetadata: { contentType: o.contentType },
      async arrayBuffer() { return o.body.slice().buffer; },
      async text() { return new TextDecoder().decode(o.body); },
      get body() { return new Blob([o.body]).stream(); },
    };
  };
  let tick = 0;
  return {
    store,
    async put(key: string, value: unknown, opts?: { httpMetadata?: { contentType?: string } }) {
      store.set(key, { body: await bytesOf(value), contentType: opts?.httpMetadata?.contentType, uploaded: new Date(Date.now() + tick++) });
    },
    async get(key: string) { return store.has(key) ? obj(key) : null; },
    async head(key: string) { return store.has(key) ? obj(key) : null; },
    async delete(keys: string | string[]) { for (const k of Array.isArray(keys) ? keys : [keys]) store.delete(k); },
    async list(o: { prefix?: string } = {}) {
      return { objects: [...store.keys()].filter((k) => k.startsWith(o.prefix || '')).sort().map(obj), truncated: false };
    },
  };
}
