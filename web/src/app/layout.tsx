import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Colab Video Studio — AI Video Üretim Stüdyosu",
  description:
    "Google Colab A100/H100 GPU gücüyle görsellerden ve sesten sinematik video ve konuşan karakter üretimi.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 selection:bg-violet-500/30 selection:text-violet-100">
        {children}
      </body>
    </html>
  );
}
