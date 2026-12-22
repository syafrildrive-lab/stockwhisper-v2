# StockWhisper
Chart analisa saham IDX (Next.js + lightweight-charts). Data Yahoo Finance (.JK), tidak resmi dan bisa tertunda.

    npm install
    npm run build
    npm run dev

Deploy: upload isi folder ke GitHub, lalu Import di vercel.com (tanpa env variable).

Sinyal: FAST = EMA 8x20, MID = 20x50, GOLDEN/DEATH = 50x200. Muncul bila volume >= MA20 volume x pengali.
Sinyal bukan rekomendasi beli/jual.
