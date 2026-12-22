import { NextRequest, NextResponse } from "next/server";
import type { Candle } from "@/lib/indicators";

const TF = {
  "1H": { interval: "60m", range: "1y", ttl: 300 },
  "1D": { interval: "1d", range: "5y", ttl: 900 },
  "1W": { interval: "1wk", range: "10y", ttl: 3600 },
  "1M": { interval: "1mo", range: "max", ttl: 3600 },
} as const;
type Quote = Record<"open" | "high" | "low" | "close" | "volume", (number | null)[]>;
type Yahoo = { chart?: { result?: { timestamp?: number[]; indicators: { quote: Quote[] } }[] } };

export async function GET(req: NextRequest) {
  const symbol = (req.nextUrl.searchParams.get("symbol") ?? "").toUpperCase();
  const tf = req.nextUrl.searchParams.get("tf") ?? "1D";
  if (!/^[A-Z0-9]{2,8}$/.test(symbol) || !Object.hasOwn(TF, tf))
    return NextResponse.json({ error: "Kode atau timeframe tidak valid" }, { status: 400 });
  const { interval, range, ttl } = TF[tf as keyof typeof TF];
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}.JK?interval=${interval}&range=${range}`,
      { headers: { "User-Agent": "Mozilla/5.0" }, next: { revalidate: ttl } },
    );
    if (!res.ok) {
      const error = res.status === 404 ? `Kode ${symbol} tidak ditemukan` : `Yahoo menolak (${res.status}), coba lagi`;
      return NextResponse.json({ error }, { status: res.status });
    }
    const r = ((await res.json()) as Yahoo).chart?.result?.[0];
    const q = r?.indicators.quote[0];
    const out: Candle[] = [];
    let last = "";
    r?.timestamp?.forEach((ts, i) => {
      const open = q?.open[i], high = q?.high[i], low = q?.low[i], close = q?.close[i];
      if (open == null || high == null || low == null || close == null) return;
      const volume = q?.volume[i] ?? 0;
      const wib = ts + 25200;
      const day = Math.floor(wib / 86400);
      const time = tf === "1H" ? wib : day * 86400;
      const key = tf === "1M" ? new Date(time * 1000).toISOString().slice(0, 7)
        : String(tf === "1W" ? Math.floor((day + 3) / 7) : time);
      const prev = out[out.length - 1];
      if (prev && key === last) {
        prev.high = Math.max(prev.high, high);
        prev.low = Math.min(prev.low, low);
        prev.close = close;
        prev.volume = Math.max(prev.volume, volume);
      } else out.push({ time, open, high, low, close, volume });
      last = key;
    });
    if (!out.length) return NextResponse.json({ error: "Data kosong" }, { status: 404 });
    return NextResponse.json(out, { headers: { "Cache-Control": `public, s-maxage=${ttl}, stale-while-revalidate=60` } });
  } catch {
    return NextResponse.json({ error: "Gagal menghubungi Yahoo Finance" }, { status: 502 });
  }
}
