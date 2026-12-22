"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { calculate, compilePine, type PineResult } from "@/lib/pine";
import type { Bar, Overlay, Drawing } from "./Chart";
const Chart = dynamic(()=>import("./Chart"),{ssr:false,loading:()=> <div className="chart-loading">Memuat chart…</div>});

const starter = `//@version=5
indicator("StockWhisper EMA + RSI", overlay=true)
fast = input.int(9, "Fast EMA")
slow = input.int(21, "Slow EMA")
plot(ta.ema(close, fast), title="EMA 9", color=color.green)
plot(ta.ema(close, slow), title="EMA 21", color=color.orange)
`;
const ranges: Record<string,string> = {"1D":"1d","1W":"1wk","1M":"1mo","1H":"1h"};
const timeRanges: Record<string,string> = {"1D":"1y","1W":"5y","1M":"10y","1H":"60d"};

export default function Workspace(){
  const [ticker,setTicker]=useState("BBCA"), [active,setActive]=useState("BBCA");
  const [tf,setTf]=useState("1D"), [bars,setBars]=useState<Bar[]>([]);
  const [loading,setLoading]=useState(false), [error,setError]=useState("");
  const [script,setScript]=useState(starter), [compiled,setCompiled]=useState<PineResult|null>(null);
  const [scriptError,setScriptError]=useState(""), [scripts,setScripts]=useState<{name:string,code:string}[]>([]);
  const [tool,setTool]=useState(""), [drawings,setDrawings]=useState<Drawing[]>([]);
  const [pendingTrend,setPendingTrend]=useState<{time:number;price:number}|null>(null);
  const [notice,setNotice]=useState("Siap. Pilih saham atau tempel Pine Script.");
  const [showEditor,setShowEditor]=useState(true);

  useEffect(()=>{try{setScripts(JSON.parse(localStorage.getItem("sw-scripts")||"[]"));}catch{}},[]);
  useEffect(()=>{localStorage.setItem("sw-scripts",JSON.stringify(scripts));},[scripts]);

  const load = useCallback(async(sym=active, timeframe=tf)=>{
    setLoading(true); setError("");
    try{
      const q=new URLSearchParams({ticker:sym,interval:ranges[timeframe],range:timeRanges[timeframe]});
      const res=await fetch(`/api/ohlcv?${q}`); const data=await res.json();
      if(!res.ok) throw new Error(data.error||"Data gagal dimuat.");
      setBars(data.rows); setActive(sym);
      if(!data.rows.length) throw new Error("Tidak ada candle untuk ticker ini.");
    }catch(e){setError(e instanceof Error?e.message:"Gagal memuat data.");setBars([]);}
    finally{setLoading(false);}
  },[active,tf]);
  useEffect(()=>{load("BBCA","1D");},[]);

  const overlays:Overlay[] = useMemo(()=>{
    if(!compiled||!bars.length) return [];
    const close=bars.map(b=>b.close);
    return compiled.plots.map((p,i)=>{
      const values=calculate(close,p.fn,p.length||14);
      return {id:`${p.title}-${i}`,title:p.title,color:p.color,data:bars.flatMap((b,j)=>values[j]===null?[]:[{time:b.time as any,value:values[j] as number}])};
    });
  },[compiled,bars]);

  function addScript(){
    try{const result=compilePine(script);setCompiled(result);setScriptError("");setNotice(`${result.name} berhasil dipasang (${result.plots.length} plot).`);}
    catch(e){setScriptError(e instanceof Error?e.message:"Compiler error");}
  }
  function saveScript(){
    try{const result=compilePine(script);setScripts(old=>[{name:result.name,code:script},...old.filter(s=>s.name!==result.name)]);setNotice("Script tersimpan di browser ini.");}
    catch(e){setScriptError(e instanceof Error?e.message:"Script tidak valid");}
  }
  function drawAt(time:number,price:number){
    if(!tool) return;
    if(tool==="hline"){
      setDrawings(old=>[...old,{id:crypto.randomUUID(),type:"hline",points:[{time,price}]}]);
      setNotice("Horizontal price level ditambahkan.");
      setTool("");
      return;
    }
    if(!pendingTrend){
      setPendingTrend({time,price});
      setNotice("Titik pertama trendline dipilih. Klik titik kedua.");
    }else{
      setDrawings(old=>[...old,{id:crypto.randomUUID(),type:"trend",points:[pendingTrend,{time,price}]}]);
      setPendingTrend(null);
      setNotice("Trendline ditambahkan.");
      setTool("");
    }
  }

  return <main className="app-shell">
    <header className="topbar">
      <div className="brand"><span className="brand-mark">S</span><span>Stock<span className="green">Whisper</span><small>IDX MARKET INTELLIGENCE</small></span></div>
      <nav><a href="#chart">Chart</a><a href="#pine">Pine Editor</a><a href="https://dashboard-idx.streamlit.app" target="_blank" rel="noreferrer">Screener ↗</a></nav>
      <span className="live-pill"><i/> V2 WORKSPACE</span>
    </header>

    <section className="market-strip">
      <div><small>MARKET</small><b>INDONESIA · IDX</b></div>
      <div><small>DATA SYMBOL</small><b>{active}.JK</b></div>
      <div><small>TIMEFRAME</small><b>{tf}</b></div>
      <div><small>CHART ENGINE</small><b>LIGHTWEIGHT CHARTS</b></div>
    </section>

    <section className="workspace-grid">
      <div className="main-column">
        <section className="panel chart-panel" id="chart">
          <div className="panel-heading">
            <div><small className="eyebrow">MARKET CHART</small><h1>{active} <span className="muted">/ IDX</span></h1></div>
            <form className="ticker-form" onSubmit={e=>{e.preventDefault();load(ticker.trim().toUpperCase(),tf);}}>
              <input value={ticker} onChange={e=>setTicker(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,6))} aria-label="Ticker saham" placeholder="Ticker"/>
              <button>LOAD</button>
            </form>
          </div>
          <div className="toolbar">
            {Object.keys(ranges).map(t=><button key={t} className={tf===t?"selected":""} onClick={()=>{setTf(t);load(active,t);}}>{t}</button>)}
            <span className="toolbar-sep"/>
            <button className={tool==="hline"?"selected":""} onClick={()=>setTool(tool==="hline"?"":"hline")}>＋ Horizontal</button>
            <button className={tool==="trend"?"selected":""} onClick={()=>setTool(tool==="trend"?"":"trend")}>╱ Trendline</button>
            <button onClick={()=>{setDrawings([]);setPendingTrend(null);}}>Clear drawings</button>
          </div>
          {tool&&<div className="hint">Drawing mode aktif: klik chart untuk menentukan titik. Trendline membutuhkan dua titik.</div>}
          {loading&&<div className="hint">Mengambil data saham…</div>}
          {error&&<div className="error-box">{error}<p>Data Yahoo Finance bersifat tidak resmi dan bisa dibatasi. Pastikan ticker tersedia di Yahoo Finance dengan akhiran .JK.</p></div>}
          <div className="chart-wrap"><Chart bars={bars} overlays={overlays} drawings={drawings} tool={tool} onDraw={drawAt}/></div>
          <div className="chart-footer"><span>{bars.length} candle</span><span>{compiled?`${compiled.plots.length} custom plot aktif`:"Belum ada custom indicator"}</span><span>{notice}</span></div>
          {(drawings.length>0||pendingTrend)&&<div className="drawing-list"><b>Drawings</b>{drawings.map((d,i)=><span key={d.id}>#{i+1} · {d.type==="hline"?"Horizontal level":"Trendline"}</span>)}{pendingTrend&&<span>Trendline: pilih titik kedua…</span>}</div>}
        </section>

        <section className="panel" id="pine">
          <div className="panel-heading">
            <div><small className="eyebrow">HYBRID SCRIPT WORKSPACE</small><h2>Pine Script Editor</h2></div>
            <button className="ghost" onClick={()=>setShowEditor(!showEditor)}>{showEditor?"Collapse":"Expand"}</button>
          </div>
          {showEditor&&<>
            <div className="editor-meta"><span>● Pine subset compiler</span><span>Local script library</span><span>Never executes raw user code</span></div>
            <textarea className="code-editor" spellCheck={false} value={script} onChange={e=>setScript(e.target.value)} />
            <div className="editor-actions">
              <button onClick={addScript}>＋ Add to chart</button>
              <button className="ghost" onClick={saveScript}>Save script</button>
              <button className="ghost" onClick={()=>{setScript(starter);setScriptError("");}}>Load example</button>
            </div>
            {scriptError&&<div className="error-box">{scriptError}</div>}
            {compiled&&<div className="success-box"><b>{compiled.name}</b> · {compiled.plots.map(p=>p.title).join(", ")}{compiled.warnings.map(w=><p key={w}>{w}</p>)}</div>}
          </>}
        </section>
      </div>

      <aside className="side-column">
        <section className="panel side-panel">
          <small className="eyebrow">INDICATOR LIBRARY</small><h2>Built-in tools</h2>
          <div className="indicator-list">
            {["SMA / EMA","RSI","MACD (roadmap)","Supertrend (roadmap)","Volume"].map(x=><div key={x}><span>{x}</span><small>{x.includes("roadmap")?"Planned":"Pine subset / chart"} </small></div>)}
          </div>
          <p className="muted-note">Pine editor versi awal saat ini mendukung plot(close), ta.sma, ta.ema, dan ta.rsi.</p>
        </section>
        <section className="panel side-panel">
          <small className="eyebrow">MY SCRIPT LIBRARY</small><h2>Saved scripts</h2>
          {scripts.length===0?<p className="muted-note">Belum ada script tersimpan. Simpan script dari editor.</p>:scripts.map((s,i)=><div className="saved-script" key={i}><button onClick={()=>{setScript(s.code);setNotice(`${s.name} dimuat ke editor.`);}}>{s.name}</button><button className="delete" onClick={()=>setScripts(old=>old.filter((_,j)=>j!==i))}>×</button></div>)}
          <small className="muted-note">Disimpan di browser/perangkat ini (localStorage), belum tersinkron antar perangkat.</small>
        </section>
        <section className="panel side-panel">
          <small className="eyebrow">DRAWING TOOLS</small><h2>Chart controls</h2>
          <p className="muted-note">Horizontal price level dan trendline dua titik dapat digambar langsung pada chart. Pilih tool, lalu klik chart.</p>
          <button className="ghost full" onClick={()=>setTool("hline")}>Start horizontal marker</button>
          <button className="ghost full" onClick={()=>setTool("trend")}>Start trendline points</button>
        </section>
        <section className="panel side-panel disclaimer">
          <b>Data & compatibility</b>
          <p>Datafeed memakai endpoint chart Yahoo Finance yang tidak resmi. Jangan anggap sebagai feed bursa real-time.</p>
          <p>Jangan tempel script Pine privat berbayar tanpa izin. Compiler ini hanya menjalankan subset aman dan tidak menjamin kesetaraan hasil TradingView.</p>
        </section>
      </aside>
    </section>
    <footer>STOCKWHISPER · BUILT FOR IDX TRADERS <span>V2.0 FOUNDATION</span></footer>
  </main>;
}
