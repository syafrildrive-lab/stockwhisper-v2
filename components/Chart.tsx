"use client";
import { useEffect, useRef } from "react";
import { createChart, CandlestickSeries, HistogramSeries, LineSeries, ColorType, type IChartApi, type ISeriesApi, type Time } from "lightweight-charts";

export type Bar = { time: number; open: number; high: number; low: number; close: number; volume: number };
export type Overlay = { id: string; title: string; color: string; data: {time: Time; value: number}[] };
export type Drawing = { id: string; type: "hline" | "trend"; points: {time:number; price:number}[] };

export default function Chart({ bars, overlays, drawings, tool, onDraw }: {
  bars: Bar[]; overlays: Overlay[]; drawings: Drawing[]; tool: string; onDraw: (time: number, price: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi|null>(null);
  const candleRef = useRef<ISeriesApi<"Candlestick">|null>(null);
  const overlaysRef = useRef<ISeriesApi<"Line">[]>([]);
  const drawingLinesRef = useRef<ISeriesApi<"Line">[]>([]);
  const priceLinesRef = useRef<any[]>([]);
  const callbackRef = useRef(onDraw);
  const toolRef = useRef(tool);
  useEffect(()=>{callbackRef.current=onDraw;},[onDraw]);
  useEffect(()=>{toolRef.current=tool;},[tool]);

  useEffect(()=>{
    if (!host.current) return;
    const chart = createChart(host.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "#0b0e14" }, textColor: "#aab4c4", fontFamily: "Inter, Arial" },
      grid: { vertLines: { color: "#18202d" }, horzLines: { color: "#18202d" } },
      rightPriceScale: { borderColor: "#283244" },
      timeScale: { borderColor: "#283244", timeVisible: true, secondsVisible: false },
      crosshair: { mode: 0 }
    });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: "#22c55e", downColor: "#ef4444", borderUpColor: "#22c55e",
      borderDownColor: "#ef4444", wickUpColor: "#22c55e", wickDownColor: "#ef4444"
    });
    const volume = chart.addSeries(HistogramSeries, { priceScaleId: "", priceFormat: { type: "volume" }, lastValueVisible: false });
    volume.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    chart.subscribeClick(param => {
      if (!param.point || !param.time || !toolRef.current) return;
      const price = candles.coordinateToPrice(param.point.y);
      if (price !== null) callbackRef.current(Number(param.time), price);
    });
    chartRef.current=chart; candleRef.current=candles;
    const resize = new ResizeObserver(()=>chart.timeScale().fitContent());
    resize.observe(host.current);
    return ()=>{resize.disconnect(); chart.remove(); chartRef.current=null; candleRef.current=null;};
  },[]);

  useEffect(()=>{
    const chart=chartRef.current, candle=candleRef.current; if(!chart||!candle||!bars.length) return;
    candle.setData(bars.map(b=>({time:b.time as Time,open:b.open,high:b.high,low:b.low,close:b.close})));
    const vol=chart.addSeries(HistogramSeries,{priceScaleId:"",priceFormat:{type:"volume"},lastValueVisible:false});
    vol.setData(bars.map(b=>({time:b.time as Time,value:b.volume,color:b.close>=b.open?"#22c55e66":"#ef444466"})));
    vol.priceScale().applyOptions({scaleMargins:{top:0.82,bottom:0}});
    chart.timeScale().fitContent();
    return ()=>{ try{chart.removeSeries(vol);}catch{} };
  },[bars]);

  useEffect(()=>{
    const chart=chartRef.current; if(!chart) return;
    overlaysRef.current.forEach(s=>{try{chart.removeSeries(s)}catch{}});
    overlaysRef.current=[];
    overlays.forEach(o=>{
      const s=chart.addSeries(LineSeries,{color:o.color,lineWidth:2,priceLineVisible:false,lastValueVisible:true,title:o.title});
      s.setData(o.data); overlaysRef.current.push(s);
    });
  },[overlays]);


  useEffect(()=>{
    const chart=chartRef.current, candle=candleRef.current;
    if(!chart || !candle || !bars.length) return;
    drawingLinesRef.current.forEach(s=>{try{chart.removeSeries(s)}catch{}});
    drawingLinesRef.current=[];
    priceLinesRef.current.forEach(line=>{try{candle.removePriceLine(line)}catch{}});
    priceLinesRef.current=[];
    drawings.forEach(d=>{
      if(d.type==="hline" && d.points[0]){
        const line=candle.createPriceLine({price:d.points[0].price,color:"#f0b44c",lineWidth:1,lineStyle:2,axisLabelVisible:true,title:"SW level"});
        priceLinesRef.current.push(line);
      }
      if(d.type==="trend" && d.points.length===2){
        const line=chart.addSeries(LineSeries,{color:"#f0b44c",lineWidth:2,priceLineVisible:false,lastValueVisible:false,title:"Trendline"});
        line.setData(d.points.map(pt=>({time:pt.time as Time,value:pt.price})));
        drawingLinesRef.current.push(line);
      }
    });
  },[drawings,bars]);
  return <div ref={host} className="chart-host" />;
}
