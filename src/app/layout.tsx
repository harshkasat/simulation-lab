import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Fredoka, Nunito } from "next/font/google";
import { LinkPreview } from "@/lab/share/LinkPreview";
import "./globals.css";

// A rounded display face for headings and numbers, and a clean, very readable face for text.
const display = Fredoka({ subsets: ["latin"], variable: "--font-display" });
const text = Nunito({ subsets: ["latin"], variable: "--font-text" });

// The home page and every `#lab=` link share this preview; `/m/<id>` pages set their own.
export const metadata: Metadata = new LinkPreview().siteMetadata();

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable}`} suppressHydrationWarning>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
