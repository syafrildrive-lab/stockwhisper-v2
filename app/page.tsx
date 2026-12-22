"use client";
import { CandlestickSeries, HistogramSeries, LineSeries, createChart, createSeriesMarkers, type IChartApi, type ISeriesApi, type MouseEventParams, type SeriesType, type Time, type UTCTimestamp } from "lightweight-charts";
import { useEffect, useRef, useState } from "react";
import { crosses, ema, macd, make, rsi, sma, type Candle, type Ind, type Kind } from "@/lib/indicators";

type Pt = { time: number; value: number };
type Draw = { type: "h"; price: number } | { type: "t"; a: Pt; b: Pt };
const NAMES: Record<Kind, string> = { suite: "EMA Cross", ema: "EMA", vol: "Volume", rsi: "RSI", macd: "MACD" };
const DEFAULT: Ind[] = [make("suite", "1"), make("vol", "2"), make("rsi", "3", false), make("macd", "4", false)];
const UP = "#22ab94", DOWN = "#f23645";
const t = (n: number) => n as UTCTimestamp;

function useStored<T>(key: string, init: T) {
  const [value, setValue] = useState(init);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try { const s = localStorage.getItem(key); if (s) setValue(JSON.parse(s) as T); } catch {}
    setReady(true);
  }, [key]);
  useEffect(() => {
    if (ready) try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  }, [key, value, ready]);
  return [value, setValue] as const;
}

export default function Page() {
  const box = useRef<HTMLDivElement>(null);
  const click = useRef<(p: MouseEventParams<Time>) => void>(() => {});
  const [api, setApi] = useState<{ chart: IChartApi; candle: ISeriesApi<"Candlestick"> } | null>(null);
  const [symbol, setSymbol] = useState("BBCA");
  const [input, setInput] = useState("BBCA");
  const [tf, setTf] = useState("1D");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [status, setStatus] = useState("");
  const [inds, setInds] = useStored<Ind[]>("sw-inds", DEFAULT);
  const [draws, setDraws] = useStored<Record<string, Draw[]>>("sw-draws", {});
  const [mode, setMode] = useState<"" | "h" | "t">("");
  const [first, setFirst] = useState<Pt | null>(null);
  const [editId, setEditId] = useState("");
  const [legend, setLegend] = useState(true);
  const key = `${symbol}:${tf}`;
  const edit = inds.find((x) => x.id === editId);
  const patch = (id: string, p: Partial<Ind>) => setInds((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const addDraw = (d: Draw) => { setDraws((all) => ({ ...all, [key]: [...(all[key] ?? []), d] })); setMode(""); setFirst(null); };
  const toggle = (m: "h" | "t") => { setMode(mode === m ? "" : m); setFirst(null); };

  click.current = (p) => {
    if (!api || !mode || !p.point || (p.paneIndex ?? 0) !== 0) return;
    const price = api.candle.coordinateToPrice(p.point.y);
    if (price === null) return;
    if (mode === "h") return addDraw({ type: "h", price });
    if (p.time === undefined) return;
    const pt = { time: p.time as number, value: price };
    if (!first) setFirst(pt);
    else if (first.time !== pt.time) addDraw({ type: "t", a: first, b: pt });
  };

  useEffect(() => {
    const chart = createChart(box.current!, {
      autoSize: true,
      layout: { background: { color: "#141b29" }, textColor: "#8b96ad", fontSize: 11, panes: { separatorColor: "#263047" } },
      grid: { vertLines: { color: "#1c2538" }, horzLines: { color: "#1c2538" } },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.12, bottom: 0.06 } },
      timeScale: { borderVisible: false },
    });
    const candle = chart.addSeries(CandlestickSeries, { upColor: UP, downColor: DOWN, wickUpColor: UP, wickDownColor: DOWN, borderVisible: false, priceFormat: { type: "price", precision: 0, minMove: 1 } });
    chart.subscribeClick((p) => click.current(p));
    setApi({ chart, candle });
    return () => { setApi(null); chart.remove(); };
  }, []);

  useEffect(() => {
    const ctl = new AbortController();
    setCandles([]); setStatus("Memuat…"); setFirst(null);
    fetch(`/api/candles?symbol=${encodeURIComponent(symbol)}&tf=${tf}`, { signal: ctl.signal })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error);
        setCandles(j as Candle[]); setStatus("");
      })
      .catch((e: Error) => { if (e.name !== "AbortError") setStatus(e.message); });
    return () => ctl.abort();
  }, [symbol, tf]);

  useEffect(() => {
    if (!api) return;
    api.candle.setData(candles.map((c) => ({ ...c, time: t(c.time) })));
    api.candle.priceScale().applyOptions({ autoScale: true });
    api.chart.applyOptions({ timeScale: { timeVisible: tf === "1H" } });
    if (candles.length) api.chart.timeScale().setVisibleLogicalRange({ from: candles.length - 90, to: candles.length + 3 });
  }, [api, candles]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!api || !candles.length) return;
    const { chart, candle } = api;
    const made: ISeriesApi<SeriesType>[] = [];
    const close = candles.map((c) => c.close);
    const volume = candles.map((c) => c.volume);
    const points = (v: number[]) => v.map((value, i) => (Number.isFinite(value) ? { time: t(candles[i].time), value } : { time: t(candles[i].time) }));
    const quiet = { lastValueVisible: false, priceLineVisible: false };
    const line = (v: number[], color: string, x: Ind, pane: number) => {
      const s = chart.addSeries(LineSeries, { ...quiet, color, lineWidth: x.width, lineStyle: x.style, crosshairMarkerVisible: false }, pane);
      s.setData(points(v)); made.push(s); return s;
    };
    const bars = (v: number[], colors: string[], pane: number) => {
      const s = chart.addSeries(HistogramSeries, { ...quiet, priceFormat: { type: "volume" } }, pane);
      s.setData(points(v).map((d, i) => ({ ...d, color: colors[i] }))); made.push(s);
    };
    const signals: { i: number; up: boolean; text: string }[] = [];
    let pane = 0;
    for (const x of inds.filter((i) => i.visible)) {
      if (x.kind === "suite" || x.kind === "ema") {
        x.periods.forEach((p, i) => line(ema(close, p), x.colors[i], x, 0));
        if (x.kind === "suite") signals.push(...crosses(candles, x.periods, x.volMult));
      } else if (x.kind === "vol") {
        bars(volume, candles.map((c) => (c.close >= c.open ? "#22ab9488" : "#f2364588")), ++pane);
        line(sma(volume, x.periods[0]), x.colors[0], x, pane);
      } else if (x.kind === "rsi") {
        const s = line(rsi(close, x.periods[0]), x.colors[0], x, ++pane);
        [30, 70].forEach((price) => s.createPriceLine({ price, color: "#566079", lineStyle: 2, axisLabelVisible: false }));
      } else {
        const [f, s, g] = x.periods;
        const m = macd(close, f, s, g);
        bars(m.hist, m.hist.map((h) => (h >= 0 ? "#22ab9477" : "#f2364577")), ++pane);
        line(m.line, x.colors[0], x, pane);
        line(m.sig, x.colors[1], x, pane);
      }
    }
    const markers = createSeriesMarkers(candle, signals.sort((a, b) => a.i - b.i).map((s) => ({
      time: t(candles[s.i].time), text: s.text, color: s.up ? UP : DOWN,
      position: s.up ? ("belowBar" as const) : ("aboveBar" as const), shape: s.up ? ("arrowUp" as const) : ("arrowDown" as const),
    })));
    chart.panes().forEach((p, i) => p.setStretchFactor(i ? 1.2 : 6));
    return () => { try { markers.detach(); made.forEach((s) => chart.removeSeries(s)); } catch {} };
  }, [api, candles, inds]);

  useEffect(() => {
    if (!api || !candles.length) return;
    const undo = (draws[key] ?? []).map((d) => {
      if (d.type === "h") {
        const l = api.candle.createPriceLine({ price: d.price, color: "#f5b301", lineWidth: 1 });
        return () => api.candle.removePriceLine(l);
      }
      const s = api.chart.addSeries(LineSeries, { color: "#f5b301", lineWidth: 2, lastValueVisible: false, priceLineVisible: false, autoscaleInfoProvider: () => null });
      s.setData([d.a, d.b].sort((a, b) => a.time - b.time).map((p) => ({ time: t(p.time), value: p.value })));
      return () => api.chart.removeSeries(s);
    });
    return () => { try { undo.forEach((f) => f()); } catch {} };
  }, [api, candles, draws, key]);

  const last = candles[candles.length - 1], prev = candles[candles.length - 2];
  return (
    <main>
      <nav>
        <input aria-label="Kode saham" value={input} onChange={(e) => setInput(e.target.value.toUpperCase())}
          onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
          onBlur={() => input.trim() && setSymbol(input.trim())} enterKeyHint="search" />
        {["1H", "1D", "1W", "1M"].map((v) => <button key={v} className={v === tf ? "on" : ""} onClick={() => setTf(v)}>{v}</button>)}
        <select aria-label="Tambah indikator" value="" onChange={(e) => setInds((l) => [...l, make(e.target.value as Kind, String(Date.now()))])}>
          <option value="" disabled>+ Ind</option>
          {Object.entries(NAMES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
        </select>
        <button className={mode === "h" ? "on" : ""} onClick={() => toggle("h")} aria-label="Garis horizontal">―</button>
        <button className={mode === "t" ? "on" : ""} onClick={() => toggle("t")} aria-label="Trendline">╱</button>
        <button onClick={() => setDraws((a) => ({ ...a, [key]: (a[key] ?? []).slice(0, -1) }))} aria-label="Hapus gambar terakhir">↶</button>
      </nav>
      <div className="stage">
        <div ref={box} className="chart" />
        <div className="legend">
          <div>
            <button onClick={() => setLegend(!legend)} aria-label="Lipat daftar indikator">{legend ? "▾" : "▸"}</button>
            <b>{symbol}</b>
            {last && <span style={{ color: prev && last.close < prev.close ? DOWN : UP }}>
              {last.close.toLocaleString("id-ID")} {prev ? `${((last.close / prev.close - 1) * 100).toFixed(2)}%` : ""}
            </span>}
          </div>
          {status && <div>{status}</div>}
          {mode && <div>{mode === "h" ? "Ketuk level harga" : first ? "Ketuk titik kedua" : "Ketuk titik pertama"}</div>}
          {legend && inds.map((x) => (
            <div key={x.id}>
              <span className={x.visible ? "" : "off"} style={{ color: x.colors[0] }}>{NAMES[x.kind]} {x.periods.join("/")}</span>
              <button onClick={() => patch(x.id, { visible: !x.visible })} aria-label="Tampil atau sembunyi">{x.visible ? "👁" : "🚫"}</button>
              <button onClick={() => setEditId(x.id)} aria-label="Setting">⚙</button>
              <button onClick={() => setInds((l) => l.filter((i) => i.id !== x.id))} aria-label="Hapus">✕</button>
            </div>
          ))}
        </div>
        {edit && (
          <div className="sheet">
            <b>{NAMES[edit.kind]}</b>
            {edit.periods.map((p, i) => (
              <label key={edit.id + i}>Periode<input type="number" min={1} defaultValue={p}
                onChange={(e) => { const n = Math.floor(Number(e.target.value)); if (n > 0) patch(edit.id, { periods: edit.periods.map((v, j) => (j === i ? n : v)) }); }} /></label>
            ))}
            {edit.colors.map((c, i) => (
              <label key={i}>Warna<input type="color" value={c} onChange={(e) => patch(edit.id, { colors: edit.colors.map((v, j) => (j === i ? e.target.value : v)) })} /></label>
            ))}
            <label>Tebal<select value={edit.width} onChange={(e) => patch(edit.id, { width: Number(e.target.value) as Ind["width"] })}>
              {[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select></label>
            <label>Garis<select value={edit.style} onChange={(e) => patch(edit.id, { style: Number(e.target.value) as Ind["style"] })}>
              <option value={0}>Solid</option><option value={1}>Titik</option><option value={2}>Putus</option></select></label>
            {edit.kind === "suite" && <label>Filter volume ×MA20 (0=mati)<input type="number" min={0} step={0.1} value={edit.volMult}
              onChange={(e) => patch(edit.id, { volMult: Math.max(0, Number(e.target.value)) })} /></label>}
            <button className="on" onClick={() => setEditId("")}>Selesai</button>
          </div>
        )}
      </div>
    </main>
  );
}
