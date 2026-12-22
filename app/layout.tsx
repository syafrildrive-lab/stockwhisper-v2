import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "StockWhisper — IDX Market Intelligence",
  description: "Chart, Pine-compatible indicators, and IDX market workspace."
};
export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) {
  return <html lang="id"><body>{children}</body></html>;
}
