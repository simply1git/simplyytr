import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SIMPLYYTR — Multi-Creator Studio & 24/7 Cloud Publishing Engine",
  description: "Top 1% Multi-Creator Podcast Repurposing Studio, War Map Strategy & 24/7 Cloud YouTube Operations",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Sora:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#09090B] text-zinc-100 antialiased selection:bg-cyan-500/30 selection:text-white overflow-x-hidden">
        {children}
      </body>
    </html>
  );
}
