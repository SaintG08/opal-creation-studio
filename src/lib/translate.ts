// Automatic translation of the texts a client edits, with Workers AI (model @cf/meta/m2m100-1.2b, free tier).
// The client writes in the site's main language; every other language of the site is filled in before the
// publication. When the AI is absent or fails, the main text is copied and the caller is told (`failed`), so the
// publication still goes out and a « traduction à refaire » task can be opened.
import type { Env } from './env';

/** The language names m2m100 expects (source_lang / target_lang). */
export const M2M_LANG: Record<string, string> = {
  fr: 'french', nl: 'dutch', en: 'english', es: 'spanish', pt: 'portuguese', it: 'italian',
};

export type Translator = (text: string, from: string, to: string) => Promise<string>;

/** The Workers AI translator, or null when the binding is missing (local test, AI not set up). */
export function aiTranslator(env: Env): Translator | null {
  const ai = (env as any).AI;
  if (!ai?.run) return null;
  return async (text, from, to) => {
    const source_lang = M2M_LANG[from];
    const target_lang = M2M_LANG[to];
    if (!source_lang || !target_lang) throw new Error(`langue non prise en charge : ${from} → ${to}`);
    const r = await ai.run('@cf/meta/m2m100-1.2b', { text, source_lang, target_lang });
    const out = typeof r?.translated_text === 'string' ? r.translated_text.trim() : '';
    if (!out) throw new Error('traduction vide');
    return out;
  };
}

/** Local test: marks the text with its language, so a page shows what would be translated. */
export const devTranslator: Translator = async (text, _from, to) => `[${to}] ${text}`;

const segs = (path: string) => path.split('.').filter(Boolean);

function getAt(obj: any, path: string) {
  let cur = obj;
  for (const k of segs(path)) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[k];
  }
  return cur;
}

function setAt(obj: any, path: string, value: unknown) {
  const ks = segs(path);
  let cur = obj;
  for (const k of ks.slice(0, -1)) {
    if (cur == null || typeof cur !== 'object') return;
    cur = cur[k];
  }
  if (cur != null && typeof cur === 'object') cur[ks[ks.length - 1]] = value;
}

/**
 * Fills every other language of the texts at `paths` from the `main` language. A plain string becomes a
 * language object. The input is not changed. Paths that do not exist, or hold neither a string nor a
 * language object, are skipped.
 */
export async function translateInto(site: any, paths: string[], main: string, langs: string[], tr: Translator): Promise<{ site: any; failed: boolean }> {
  const out = structuredClone(site);
  let failed = false;
  for (const path of paths) {
    const v = getAt(out, path);
    let obj: Record<string, string>;
    if (typeof v === 'string') obj = { [main]: v };
    else if (v && typeof v === 'object' && !Array.isArray(v) && typeof v[main] === 'string') obj = { ...v };
    else continue;
    const text = obj[main];
    for (const lang of langs) {
      if (lang === main) continue;
      if (!text.trim()) { obj[lang] = ''; continue; }
      try { obj[lang] = await tr(text, main, lang); } catch { obj[lang] = text; failed = true; }
    }
    setAt(out, path, obj);
  }
  return { site: out, failed };
}
