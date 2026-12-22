import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
const allowed = /^[A-Z0-9]{2,6}$/;

export async function GET(req: NextRequest) {
  const ticker = (req.nextUrl.searchParams.get("ticker") || "BBCA").toUpperCase();
  const range = req.nextUrl.searchParams.get("range") || "1y";
  const interval = req.nextUrl.searchParams.get("interval") || "1d";
  if (!allowed.test(ticker)) return NextResponse.json({ error: "Ticker tidak valid." }, { status: 400 });
  if (!["1d","1wk","1mo","1h","30m","15m"].includes(interval)) {
    return NextResponse.json({ error: "Timeframe belum didukung." }, { status: 400 });
  }
  const symbol = `${ticker}.JK`;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}&events=div%2Csplits`;
  try {
    const upstream = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 StockWhisper/2.0", "Accept": "application/json" },
      cache: "no-store"
    });
    if (!upstream.ok) throw new Error(`Yahoo Finance HTTP ${upstream.status}`);
    const json = await upstream.json();
    const result = json?.chart?.result?.[0];
    if (!result) throw new Error(json?.chart?.error?.description || "Data OHLCV tidak tersedia.");
    const quote = result.indicators?.quote?.[0];
    const rows = (result.timestamp || []).map((time: number, i: number) => ({
      time,
      open: quote?.open?.[i], high: quote?.high?.[i], low: quote?.low?.[i],
      close: quote?.close?.[i], volume: quote?.volume?.[i] ?? 0
    })).filter((x: any) => [x.open,x.high,x.low,x.close].every((v: any) => typeof v === "number" && Number.isFinite(v)));
    return NextResponse.json({ ticker, symbol, currency: result.meta?.currency || "IDR", rows, source: "Yahoo Finance" }, {
      headers: { "Cache-Control": "s-maxage=60, stale-while-revalidate=300" }
    });
  } catch (e) {
    return NextResponse.json({
      error: e instanceof Error ? e.message : "Gagal mengambil data.",
      hint: "Yahoo Finance adalah sumber tidak resmi dan dapat membatasi permintaan. Coba lagi atau sambungkan datafeed resmi."
    }, { status: 502 });
  }
}
