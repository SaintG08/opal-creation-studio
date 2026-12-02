// Hand-made SVG charts of the admin (/admin and /admin/finances). Pure string builders, no DOM:
// the page renders a first version on the server, then the browser renders again at the real width
// (text stays at its true size on a phone) and adds the hover / keyboard layer (FinanceChart.astro).
// The underscore keeps this folder out of the routes. Figures come from src/lib/finance.ts only.
import type { MonthPoint, RatePoint } from '../../../lib/finance';

const NBSP = ' ';

/** One-time sales = lavender ink, Tranquillité = leaf green, subscription rate = lagoon ink.
 *  Checked with the dataviz validator on white: lightness band, chroma, colour-blind separation (ΔE 20), contrast ≥ 3:1. */
export const COLORS = {
  oneTime: '#5b469c',
  recurring: '#2f8a58',
  rate: '#1f6683',
  grid: '#ebefec',
  baseline: '#d0d7d3',
  axis: '#62677c',
  ink: '#2b2f45',
  band: 'rgb(238 243 241 / 0.9)',
} as const;

/** One month of the finance charts: cash collected and subscription rate at the end of the month. */
export interface MonthDatum {
  month: string; label: string; long: string; year: number;
  oneTime: number; recurring: number;
  active: number; delivered: number; rate: number | null; mrr: number;
  /** the month still running (the latest one): its figures are not final */
  partial?: boolean;
}

/** Joins the two series of finance.ts (same months, oldest first) into the rows the charts read. */
export function mergeSeries(money: readonly MonthPoint[], rates: readonly RatePoint[]): MonthDatum[] {
  const byMonth = new Map(rates.map((r) => [r.month, r]));
  return money.map((m, i) => {
    const r = byMonth.get(m.month);
    return {
      partial: i === money.length - 1,
      month: m.month, label: m.label, long: m.longLabel, year: m.year,
      oneTime: m.oneTime, recurring: m.recurring,
      active: r?.active ?? 0, delivered: r?.delivered ?? 0, rate: r?.rate ?? null, mrr: r?.mrr ?? 0,
    };
  });
}

// ---------- number formats ----------

const intFr = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: 1 });

/** Cents → "1 690 €" (whole euros, cents only when there are some). */
export function euroFull(cents: number): string {
  const e = (Number(cents) || 0) / 100;
  const s = Number.isInteger(e)
    ? intFr.format(e)
    : new Intl.NumberFormat('fr-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(e);
  return `${s}${NBSP}€`;
}

/** Cents → a short axis label: "0 €", "750 €", "1 500 €", "12,5 k€", "140 k€". */
export function euroShort(cents: number): string {
  const e = Math.round((Number(cents) || 0) / 100);
  if (Math.abs(e) < 10_000) return `${intFr.format(e)}${NBSP}€`;
  const k = e / 1000;
  return `${Math.abs(k) >= 100 ? intFr.format(k) : oneDecimal.format(k)}${NBSP}k€`;
}

/** 0..1 → "62 %"; null → "—". */
export function percent(rate: number | null | undefined): string {
  if (rate == null || !Number.isFinite(rate)) return '—';
  return `${Math.round(rate * 100)}${NBSP}%`;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r1 = (n: number) => Math.round(n * 10) / 10;

// ---------- chart specs ----------

export type ChartKind = 'revenue' | 'stack' | 'rate';
export interface Series { key: 'oneTime' | 'recurring' | 'rate'; name: string; color: string }
export interface ChartSpec {
  kind: ChartKind;
  type: 'line' | 'stack';
  format: 'euro' | 'percent';
  series: Series[];
  rows: MonthDatum[];
}

export const SERIES: Record<Series['key'], Series> = {
  oneTime: { key: 'oneTime', name: 'Ventes uniques', color: COLORS.oneTime },
  recurring: { key: 'recurring', name: 'Tranquillité', color: COLORS.recurring },
  rate: { key: 'rate', name: 'Taux d\'abonnement actif', color: COLORS.rate },
};

export function specFor(kind: ChartKind, rows: readonly MonthDatum[]): ChartSpec {
  const list = [...rows];
  if (kind === 'rate') return { kind, type: 'line', format: 'percent', series: [SERIES.rate], rows: list };
  return { kind, type: kind === 'stack' ? 'stack' : 'line', format: 'euro', series: [SERIES.oneTime, SERIES.recurring], rows: list };
}

const valueOf = (d: MonthDatum, key: Series['key']): number | null => (key === 'rate' ? d.rate : d[key]);

/** Round axis steps (1, 2, 2.5, 5 × 10ⁿ) covering `max` in about `count` steps. Euro steps never go under 1 € (100 cents). */
export function niceTicks(max: number, count = 4, minStep = 100): number[] {
  const m = Math.max(0, Number(max) || 0);
  if (m === 0) return Array.from({ length: count + 1 }, (_, i) => i * minStep * 250);
  const raw = m / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = Math.max(minStep, (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag);
  const top = Math.ceil(m / step) * step;
  const out: number[] = [];
  for (let v = 0; v <= top + step / 2; v += step) out.push(v);
  return out;
}

export interface Frame {
  width: number; height: number; compact: boolean;
  pad: { t: number; r: number; b: number; l: number };
  plotW: number; plotH: number; band: number; top: number; ticks: number[];
  x(i: number): number;
  y(v: number): number;
  /** index of the month under a horizontal position (in px from the chart's left edge) */
  indexAt(px: number): number;
}

export function frame(spec: ChartSpec, width: number, height: number): Frame {
  const n = Math.max(1, spec.rows.length);
  const compact = width < 480;
  let ticks: number[];
  if (spec.format === 'percent') ticks = compact ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1];
  else {
    const values = spec.rows.map((d) => (spec.type === 'stack' ? d.oneTime + d.recurring : Math.max(d.oneTime, d.recurring)));
    ticks = niceTicks(Math.max(0, ...values), compact ? 3 : 4);
  }
  const top = ticks[ticks.length - 1] || 1;
  const fmt = spec.format === 'percent' ? percent : euroShort;
  const longest = Math.max(...ticks.map((t) => fmt(t).length));
  const pad = { t: 14, r: 14, b: 38, l: Math.ceil(longest * 6.6 + 12) };
  const plotW = Math.max(40, width - pad.l - pad.r);
  const plotH = Math.max(40, height - pad.t - pad.b);
  const band = plotW / n;
  return {
    width, height, compact, pad, plotW, plotH, band, top, ticks,
    x: (i) => pad.l + band * (i + 0.5),
    y: (v) => pad.t + plotH * (1 - Math.max(0, Math.min(v, top)) / top),
    indexAt: (px) => Math.max(0, Math.min(n - 1, Math.floor((px - pad.l) / band))),
  };
}

// ---------- drawing ----------

/** A bar with its top corners rounded (data end) and a square foot on the baseline. */
function barPath(x: number, y: number, w: number, h: number, radius: number): string {
  if (h <= 0 || w <= 0) return '';
  const r = Math.max(0, Math.min(radius, w / 2, h));
  return `M${r1(x)} ${r1(y + h)}V${r1(y + r)}Q${r1(x)} ${r1(y)} ${r1(x + r)} ${r1(y)}H${r1(x + w - r)}Q${r1(x + w)} ${r1(y)} ${r1(x + w)} ${r1(y + r)}V${r1(y + h)}Z`;
}

function axes(spec: ChartSpec, f: Frame): string {
  const fmt = spec.format === 'percent' ? percent : euroShort;
  const text = `font-size="11.5" fill="${COLORS.axis}" style="font-variant-numeric:tabular-nums"`;
  let out = '<g>';
  for (const t of f.ticks) {
    const y = r1(f.y(t)) + 0.5;
    if (t > 0) out += `<line x1="${f.pad.l}" x2="${r1(f.width - f.pad.r)}" y1="${y}" y2="${y}" stroke="${COLORS.grid}" stroke-width="1"/>`;
    out += `<text x="${f.pad.l - 10}" y="${y}" dy="0.32em" text-anchor="end" ${text}>${esc(fmt(t))}</text>`;
  }
  const base = r1(f.y(0)) + 0.5;
  out += `<line x1="${f.pad.l}" x2="${r1(f.width - f.pad.r)}" y1="${base}" y2="${base}" stroke="${COLORS.baseline}" stroke-width="1"/>`;
  // month labels: as many as fit, always the latest month, the year under January and under the first label
  const n = spec.rows.length;
  const room = Math.max(2, Math.floor(f.plotW / (f.compact ? 44 : 54)));
  const every = Math.max(1, Math.ceil(n / room));
  let first = true;
  for (let i = 0; i < n; i++) {
    if ((n - 1 - i) % every !== 0) continue;
    const d = spec.rows[i];
    const x = r1(f.x(i));
    const yl = r1(f.height - f.pad.b + 18);
    out += `<text x="${x}" y="${yl}" text-anchor="middle" ${text}>${esc(d.label)}</text>`;
    if (first || d.month.endsWith('-01')) out += `<text x="${x}" y="${r1(yl + 14)}" text-anchor="middle" font-size="10.5" fill="${COLORS.axis}" opacity="0.85">${d.year}</text>`;
    first = false;
  }
  return out + '</g>';
}

function lines(spec: ChartSpec, f: Frame): string {
  const base = r1(f.y(0));
  let areas = '';
  let paths = '';
  let dots = '';
  for (const s of spec.series) {
    const segs: { x: number; y: number }[][] = [];
    let cur: { x: number; y: number }[] = [];
    spec.rows.forEach((d, i) => {
      const v = valueOf(d, s.key);
      if (v == null || !Number.isFinite(v)) {
        if (cur.length) segs.push(cur);
        cur = [];
        return;
      }
      cur.push({ x: r1(f.x(i)), y: r1(f.y(v)) });
    });
    if (cur.length) segs.push(cur);
    for (const seg of segs) {
      if (seg.length === 1) {
        dots += `<circle cx="${seg[0].x}" cy="${seg[0].y}" r="3.5" fill="${s.color}" stroke="#fff" stroke-width="2"/>`;
        continue;
      }
      const d = seg.map((p, k) => `${k ? 'L' : 'M'}${p.x} ${p.y}`).join('');
      areas += `<path d="${d}L${seg[seg.length - 1].x} ${base}L${seg[0].x} ${base}Z" fill="${s.color}" fill-opacity="${spec.series.length > 1 ? 0.07 : 0.1}"/>`;
      paths += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    // the latest value carries a dot, so the reader finds "now" at once
    const lastSeg = segs[segs.length - 1];
    const last = lastSeg?.[lastSeg.length - 1];
    if (last && lastSeg.length > 1) dots += `<circle cx="${last.x}" cy="${last.y}" r="3.5" fill="${s.color}" stroke="#fff" stroke-width="2"/>`;
  }
  return areas + paths + dots;
}

function stacks(spec: ChartSpec, f: Frame): string {
  const w = Math.max(3, Math.min(34, f.band * 0.62));
  const gap = 2;
  let out = '';
  spec.rows.forEach((d, i) => {
    const x = f.x(i) - w / 2;
    const base = f.y(0);
    const yOne = f.y(d.oneTime);
    const yAll = f.y(d.oneTime + d.recurring);
    const hOne = base - yOne;
    const hRec = yOne - yAll;
    const radius = Math.min(4, w / 2);
    if (hOne > 0.5) out += `<path d="${barPath(x, yOne, w, hOne, hRec > 0.5 ? 0 : radius)}" fill="${COLORS.oneTime}"/>`;
    if (hRec > 0.5) {
      const h = hOne > 0.5 ? Math.max(0.5, hRec - gap) : hRec;
      out += `<path d="${barPath(x, yAll, w, h, radius)}" fill="${COLORS.recurring}"/>`;
    }
  });
  return out;
}

/** The whole chart as an SVG string, sized for `width` × `height` px (viewBox scales it when CSS resizes it). */
export function renderChart(spec: ChartSpec, width: number, height: number): string {
  const f = frame(spec, width, height);
  const marks = spec.type === 'stack' ? stacks(spec, f) : lines(spec, f);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true" focusable="false">`
    + `<g data-hl-back></g>${axes(spec, f)}<g>${marks}</g><g data-hl></g></svg>`;
}

/** The hover / focus marks of month `i`: a band behind the bars, or a hairline and a dot per series on lines. */
export function highlight(spec: ChartSpec, f: Frame, i: number): { back: string; front: string } {
  const d = spec.rows[i];
  if (!d) return { back: '', front: '' };
  const x = r1(f.x(i));
  if (spec.type === 'stack') {
    const w = r1(Math.min(f.band - 2, Math.max(14, f.band * 0.9)));
    return { back: `<rect x="${r1(x - w / 2)}" y="${f.pad.t}" width="${w}" height="${r1(f.plotH)}" rx="6" fill="${COLORS.band}"/>`, front: '' };
  }
  let front = `<line x1="${x}" x2="${x}" y1="${f.pad.t}" y2="${r1(f.y(0))}" stroke="${COLORS.ink}" stroke-opacity="0.28" stroke-width="1"/>`;
  for (const s of spec.series) {
    const v = valueOf(d, s.key);
    if (v == null || !Number.isFinite(v)) continue;
    front += `<circle cx="${x}" cy="${r1(f.y(v))}" r="4.5" fill="${s.color}" stroke="#fff" stroke-width="2"/>`;
  }
  return { back: '', front };
}

// ---------- tooltip and screen-reader text ----------

export interface TipRow { color?: string; label: string; value: string; strong?: boolean }
export interface Tip { title: string; rows: TipRow[] }

/** "novembre 2026", or "décembre 2026 (en cours)" for the month still running. */
export const monthTitle = (d: MonthDatum) => (d.partial ? `${d.long} (en cours)` : d.long);

export function tipFor(kind: ChartKind, d: MonthDatum): Tip {
  if (kind === 'rate') {
    return {
      title: monthTitle(d),
      rows: [
        { color: COLORS.rate, label: 'Taux d\'abonnement actif', value: percent(d.rate), strong: true },
        { label: 'Abonnés', value: `${d.active} sur ${d.delivered} site${d.delivered > 1 ? 's' : ''} en ligne` },
        { label: 'Revenu mensuel', value: euroFull(d.mrr) },
      ],
    };
  }
  return {
    title: monthTitle(d),
    rows: [
      { color: COLORS.oneTime, label: SERIES.oneTime.name, value: euroFull(d.oneTime) },
      { color: COLORS.recurring, label: SERIES.recurring.name, value: euroFull(d.recurring) },
      { label: 'Total encaissé', value: euroFull(d.oneTime + d.recurring), strong: true },
    ],
  };
}

/** The same content as one sentence, for the live region read by screen readers. */
export function sentenceFor(kind: ChartKind, d: MonthDatum): string {
  const t = tipFor(kind, d);
  return `${t.title}${NBSP}: ${t.rows.map((r) => `${r.label} ${r.value}`).join(', ')}.`;
}
