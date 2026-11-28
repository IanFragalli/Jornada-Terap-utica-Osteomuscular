import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Nav } from "@/components/nav";

const geistSans = localFont({ src: "./fonts/GeistVF.woff", variable: "--font-geist-sans", weight: "100 900" });

export const metadata: Metadata = {
  title: "Jornada Terapêutica Óssea e Muscular",
  description: "Protocolo clínico navegável: osteoporose, osteopenia e sarcopenia",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body className={`${geistSans.variable} font-sans antialiased`}>
        <Providers>
          <Nav />
          <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
          <footer className="mx-auto max-w-6xl px-6 pb-8 text-xs text-slate-400">
            Ferramenta de apoio à decisão e organização. Não substitui o julgamento clínico nem prescreve automaticamente.
          </footer>
        </Providers>
      </body>
    </html>
  );
}
