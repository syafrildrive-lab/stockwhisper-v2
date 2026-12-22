export type PinePlot = { title: string; fn: "close" | "sma" | "ema" | "rsi"; length?: number; color: string };
export type PineResult = { name: string; plots: PinePlot[]; inputs: Record<string, number>; warnings: string[] };

const colorMap: Record<string,string> = {
  "color.blue":"#3b82f6", "color.red":"#ef4444", "color.green":"#22c55e",
  "color.orange":"#f97316", "color.yellow":"#eab308", "color.purple":"#a855f7",
  "color.white":"#ffffff", "color.aqua":"#06b6d4", "color.lime":"#84cc16"
};

// Deliberately limited parser. It never evaluates user-provided JavaScript or Pine source.
export function compilePine(source: string): PineResult {
  if (source.length > 30000) throw new Error("Script terlalu panjang (maksimum 30 KB).");
  const lines = source.split(/\r?\n/);
  const joined = lines.join("\n");
  if (!/@version\s*=\s*[56]/.test(joined)) throw new Error("Cantumkan //@version=5 atau //@version=6.");
  if (!/\b(indicator|study)\s*\(/.test(joined)) throw new Error("Versi awal hanya menerima indicator()/study(), bukan strategy().");
  const nameMatch = joined.match(/(?:indicator|study)\s*\(\s*["']([^"']+)/);
  const name = nameMatch?.[1] || "Custom Pine Indicator";
  const inputs: Record<string,number> = {};
  const inputRe = /(\w+)\s*=\s*input\.(?:int|float)\s*\(\s*(-?\d+(?:\.\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = inputRe.exec(joined))) inputs[m[1]] = Number(m[2]);

  const plots: PinePlot[] = [];
  const plotRe = /plot\s*\(\s*(close|ta\.(sma|ema|rsi))\s*(?:\(\s*close\s*,\s*(\w+|\d+)\s*\))?\s*(?:,\s*title\s*=\s*["']([^"']+)["'])?\s*(?:,\s*color\s*=\s*(color\.\w+))?/g;
  while ((m = plotRe.exec(joined))) {
    const fn = m[1] === "close" ? "close" : (m[2] as "sma"|"ema"|"rsi");
    const rawLen = m[3];
    const length = rawLen ? (Number(rawLen) || inputs[rawLen] || 14) : undefined;
    plots.push({ fn, length, title: m[4] || (fn === "close" ? "Close" : `${fn.toUpperCase()} ${length}`), color: colorMap[m[5] || "color.blue"] || "#3b82f6" });
  }
  if (!plots.length) {
    throw new Error("Belum ada plot() yang didukung. Versi awal mendukung plot(close), plot(ta.sma(close, n)), plot(ta.ema(close, n)), dan plot(ta.rsi(close, n)).");
  }
  const warnings = [
    "Parser ini mendukung subset Pine, bukan runtime resmi TradingView.",
    "Variabel kompleks, request.security(), import library, strategy.*, array, loop, dan sebagian besar built-in belum didukung."
  ];
  return { name, plots, inputs, warnings };
}

export function calculate(values: number[], fn: PinePlot["fn"], length = 14): (number | null)[] {
  if (fn === "close") return values.map(v => Number.isFinite(v) ? v : null);
  if (fn === "sma") return values.map((_, i) => i + 1 < length ? null : values.slice(i-length+1, i+1).reduce((a,b)=>a+b,0)/length);
  if (fn === "ema") {
    const out: (number|null)[] = []; const alpha = 2/(length+1); let prev: number|undefined;
    values.forEach((v,i) => { if (i+1 < length) { out.push(null); return; } if (prev === undefined) prev = values.slice(0,length).reduce((a,b)=>a+b,0)/length; else prev = v*alpha + prev*(1-alpha); out.push(prev); });
    return out;
  }
  const out: (number|null)[] = []; let avgGain = 0, avgLoss = 0;
  values.forEach((v,i) => {
    if (i === 0) { out.push(null); return; }
    const change = v-values[i-1], gain = Math.max(change,0), loss = Math.max(-change,0);
    if (i <= length) { avgGain += gain/length; avgLoss += loss/length; if (i < length) out.push(null); else out.push(avgLoss === 0 ? 100 : 100-100/(1+avgGain/avgLoss)); }
    else { avgGain = (avgGain*(length-1)+gain)/length; avgLoss = (avgLoss*(length-1)+loss)/length; out.push(avgLoss === 0 ? 100 : 100-100/(1+avgGain/avgLoss)); }
  });
  return out;
}
