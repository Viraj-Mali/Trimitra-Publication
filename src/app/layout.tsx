import type { Metadata } from "next";
import { Lora, Noto_Sans_Devanagari, Plus_Jakarta_Sans } from "next/font/google";
import { publicEnv } from "@/lib/env";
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
  metadataBase: new URL(publicEnv.appUrl),
  title: {
    default: "Trimitra Publication | BAMS & Ayurvedic Medical Books",
    template: "%s | Trimitra Publication",
  },
  description:
    "Official online bookstore of Trimitra Publication. New NCISM syllabus BAMS 1st Year Navigator books, Ayurvedic Samhita, Padartha Vigyan, Sanskrit, Kriya Sharir, and Rachana Sharir delivered across India.",
  keywords: [
    "BAMS books",
    "Ayurvedic medical books",
    "Trimitra Publication",
    "NCISM BAMS 1st Year Navigator",
    "Padartha Vigyan",
    "Samhita Adhyayan",
    "Kriya Sharir",
    "Rachana Sharir",
    "Sanskrit BAMS Marathi",
  ],
  openGraph: {
    type: "website",
    locale: "en_IN",
    siteName: "Trimitra Publication",
    title: "Trimitra Publication | BAMS & Ayurvedic Medical Books",
    description:
      "Official bookstore for NCISM syllabus BAMS & Ayurvedic textbooks in Marathi and multilingual editions.",
    images: [
      {
        url: "/brand/trimitra-logo.png",
        width: 1024,
        height: 962,
        alt: "Trimitra Publication",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Trimitra Publication | BAMS & Ayurvedic Medical Books",
    description:
      "Order NCISM BAMS 1st Year Navigator textbooks and the 7-Book Combo Set directly from Trimitra Publication.",
    images: ["/brand/trimitra-logo.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${plusJakarta.variable} ${loraSerif.variable} ${devanagari.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-beige-50 text-navy-900">
        {children}
      </body>
    </html>
  );
}
