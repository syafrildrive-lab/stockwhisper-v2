# StockWhisper V2 — Hybrid Trading Workspace

Next.js + Vercel + TradingView Lightweight Charts.

## Fitur fondasi
- IDX ticker chart (Yahoo Finance chart endpoint, unofficial)
- Daily / weekly / monthly / hourly interval selector
- Candlestick and volume
- Horizontal price levels and two-point trendlines
- Pine subset editor/compiler (safe parser; no `eval`)
- Supported Pine subset: `//@version=5/6`, `indicator()` / `study()`, `input.int`, `input.float`, `plot(close)`, `plot(ta.sma(close,n))`, `plot(ta.ema(close,n))`, `plot(ta.rsi(close,n))`
- Local script library in browser localStorage

## Local development
Requires Node.js 20.9+.

```bash
npm install
npm run dev
```
Open http://localhost:3000

## Deploy to Vercel
1. Create a new GitHub repository, e.g. `stockwhisper-v2`.
2. Upload all files in this folder to the repository root.
3. In Vercel, Add New → Project → Import the repository.
4. Framework preset: Next.js. Root Directory: `./`. Build command: `npm run build`.
5. Deploy. No environment variables are required for this starter.

## Important limitations
- Yahoo Finance is an unofficial source. It may throttle, change, or block server requests. Do not treat it as official exchange real-time data.
- The Pine compiler is a deliberately small safe subset, not TradingView's Pine compiler/runtime. It does not support arbitrary Pine scripts, imported libraries, `request.security()`, arrays, loops, strategy orders, or all Pine built-ins.
- Script library is local to the browser/device. Cloud sync requires authentication + database (e.g. Supabase).
- Drawing tools currently include horizontal price levels and two-point trendlines. Drawing persistence, selection/edit handles, Fibonacci, and full mobile gesture UX are future enhancements.
- Lightweight Charts is an open-source charting library, not TradingView Advanced Charts. It does not automatically provide the full TradingView UI/drawing toolset.
- For production trading use, connect a licensed and reliable market data provider, add rate limiting, caching, monitoring, and security review.
