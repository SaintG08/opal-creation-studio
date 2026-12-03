// The client editor's forms (/dashboard/contenu) → the values buildChangeset() reads (src/lib/edits.ts).
// Field names are dotted paths; a list row has a stable key « r<something> » (items.r3.name), so the page can
// move or remove rows without renumbering: the browser sends the fields in page order, and that order is the
// list's order. Without JavaScript, the « Retirer » and « Monter » buttons post an `intent`.

const NAME = /^[a-z_]+(\.[a-z0-9_]+)*$/;
const ROW = /^r[a-z0-9]+$/;
const CONTROL = new Set(['project', 'section', 'version', 'intent', 'back']);
const FORBIDDEN = new Set(['__proto__', 'prototype', 'constructor']);

/** « r3 » for an existing row, a fresh « rn… » key for a new one. */
export const rowKey = (i?: number) => (i === undefined ? `rn${Math.random().toString(36).slice(2, 8)}` : `r${i}`);

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);

function applyIntent(root: Record<string, any>, intent: string | null) {
  const m = /^(remove|up):([a-z0-9_.]+)$/.exec(intent || '');
  if (!m) return;
  const keys = m[2].split('.');
  const row = keys.pop()!;
  let parent: any = root;
  for (const k of keys) parent = isObj(parent) ? parent[k] : undefined;
  if (!isObj(parent) || !(row in parent) || !ROW.test(row)) return;
  if (m[1] === 'remove') { delete parent[row]; return; }
  const order = Object.keys(parent);
  const i = order.indexOf(row);
  if (i <= 0) return;
  [order[i - 1], order[i]] = [order[i], order[i - 1]];
  const copy = { ...parent };
  for (const k of order) delete parent[k];
  for (const k of order) parent[k] = copy[k];
}

const blank = (row: Record<string, any>) =>
  row.ref === undefined && Object.entries(row).every(([k, v]) => k === 'full' || (typeof v === 'string' ? !v.trim() : isObj(v) ? blank(v) : false));

function toLists(v: unknown): unknown {
  if (!isObj(v)) return v;
  const keys = Object.keys(v);
  if (keys.length && keys.every((k) => ROW.test(k))) {
    return keys.map((k) => toLists(v[k])).filter((x) => !(isObj(x) && blank(x)));
  }
  return Object.fromEntries(keys.map((k) => [k, toLists(v[k])]));
}

/** The form's fields (in page order) as section values; `intent` removes a row or moves it up first. */
export function formValues(entries: Iterable<[string, FormDataEntryValue | string]>, intent: string | null): Record<string, unknown> {
  const root: Record<string, any> = {};
  for (const [name, raw] of entries) {
    if (CONTROL.has(name) || typeof raw !== 'string' || !NAME.test(name)) continue;
    const keys = name.split('.');
    if (keys.some((k) => FORBIDDEN.has(k))) continue;
    let cur = root;
    for (const k of keys.slice(0, -1)) {
      if (!isObj(cur[k])) cur[k] = {};
      cur = cur[k];
    }
    const last = keys[keys.length - 1];
    cur[last] = last === 'ref' ? (raw.trim() === '' ? undefined : Number(raw)) : raw.slice(0, 5000);
  }
  applyIntent(root, intent);
  return toLists(root) as Record<string, unknown>;
}
