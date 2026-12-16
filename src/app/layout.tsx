import type { Metadata } from "next";
import { Lora, Noto_Sans_Devanagari, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-sans-latin",
  subsets: ["latin"],
  display: "swap",
});

const loraSerif = Lora({
  variable: "--font-serif-latin",
  subsets: ["latin"],
  display: "swap",
});

const devanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Trimitra Publication | BAMS & Ayurvedic Medical Books",
    template: "%s | Trimitra Publication",
  },
  description:
    "Official online bookstore of Trimitra Publication. Authentic BAMS, Ayurvedic Samhita, Dravyaguna, Kayachikitsa, and medical reference books delivered across India.",
  keywords: [
    "BAMS books",
    "Ayurvedic medical books",
    "Trimitra Publication",
    "Samhita",
    "Kayachikitsa",
    "Dravyaguna",
    "Rachana Sharir",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${loraSerif.variable} ${devanagari.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-beige-50 text-navy-900">
        {children}
      </body>
    </html>
  );
}
