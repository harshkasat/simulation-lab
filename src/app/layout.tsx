import type { Metadata } from "next";
import { Fredoka, Nunito } from "next/font/google";
import "./globals.css";

// A rounded display face for headings and numbers, and a clean, very readable face for text.
const display = Fredoka({ subsets: ["latin"], variable: "--font-display" });
const text = Nunito({ subsets: ["latin"], variable: "--font-text" });

export const metadata: Metadata = {
  title: "Simulation Lab",
  description: "Ask a question, get a mission: a real experiment to predict, poke and beat.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
