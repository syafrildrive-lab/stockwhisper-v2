export type Candle = { time: number; open: number; high: number; low: number; close: number; volume: number };
export type Kind = "suite" | "ema" | "vol" | "rsi" | "macd";
export type Ind = { id: string; kind: Kind; visible: boolean; periods: number[]; colors: string[]; width: 1 | 2 | 3 | 4; style: 0 | 1 | 2; volMult: number };

const PRESET: Record<Kind, [number[], string[]]> = {
  suite: [[8, 20, 50, 200], ["#ffffff", "#22ab94", "#f5b301", "#f23645"]],
  ema: [[9], ["#ffffff"]],
  vol: [[20], ["#f5b301"]],
  rsi: [[14], ["#b388ff"]],
  macd: [[12, 26, 9], ["#4cc9f0", "#f5b301"]],
};
export const make = (kind: Kind, id: string, visible = true): Ind =>
  ({ id, kind, visible, periods: [...PRESET[kind][0]], colors: [...PRESET[kind][1]], width: 1, style: 0, volMult: 1 });

export function ema(v: number[], p: number): number[] {
  const out = v.map(() => NaN);
  if (v.length < p) return out;
  let prev = v.slice(0, p).reduce((a, b) => a + b, 0) / p;
  out[p - 1] = prev;
  for (let i = p; i < v.length; i++) out[i] = prev += (v[i] - prev) * (2 / (p + 1));
  return out;
}
export const sma = (v: number[], p: number) =>
  v.map((_, i) => (i < p - 1 ? NaN : v.slice(i - p + 1, i + 1).reduce((a, b) => a + b, 0) / p));

export function rsi(v: number[], p: number) {
  let up = 0, down = 0;
  return v.map((x, i) => {
    if (!i) return NaN;
    const d = x - v[i - 1], n = Math.min(i, p);
    up += (Math.max(d, 0) - up) / n;
    down += (Math.max(-d, 0) - down) / n;
    return i < p ? NaN : up + down ? (100 * up) / (up + down) : 50;
  });
}
export function macd(v: number[], fast: number, slow: number, signal: number) {
  const a = ema(v, fast), b = ema(v, slow);
  const line = a.map((x, i) => x - b[i]);
  const start = line.findIndex(Number.isFinite);
  const sig = start < 0 ? line : [...line.slice(0, start), ...ema(line.slice(start), signal)];
  return { line, sig, hist: line.map((x, i) => x - sig[i]) };
}
export function crosses(c: Candle[], periods: number[], volMult: number) {
  const close = c.map((x) => x.close);
  const e = periods.map((p) => ema(close, p));
  const avg = sma(c.map((x) => x.volume), 20);
  const out: { i: number; up: boolean; text: string }[] = [];
  for (let i = 1; i < c.length; i++) {
    if (volMult > 0 && !(c[i].volume >= avg[i] * volMult)) continue;
    ["FAST", "MID", ""].forEach((name, k) => {
      const now = e[k][i] - e[k + 1][i], before = e[k][i - 1] - e[k + 1][i - 1];
      const up = before <= 0 && now > 0;
      if (up || (before >= 0 && now < 0)) out.push({ i, up, text: name || (up ? "GOLDEN" : "DEATH") });
    });
  }
  return out;
}
