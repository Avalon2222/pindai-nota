import type { Metadata, Viewport } from "next";
import "./globals.css";

const site = process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  // Demo untuk bisnis fiktif, jadi tidak perlu muncul di mesin pencari.
  robots: { index: false, follow: false },
  metadataBase: new URL(site),
  title: "Pindai · Foto nota, pembukuan beres sendiri",
  description: "AI membaca nota & faktur supplier (termasuk tulisan tangan), memasukkannya ke buku kas, mengecek hitungan, dan mengingatkan jatuh tempo lewat WhatsApp. Demo konsep oleh ADFA STONES.",
  openGraph: {
    title: "Pindai · Snap the receipt, the books sort themselves out",
    description: "AI reads supplier invoices and handwritten notes, checks the math, and reminds you on WhatsApp before bills are due.",
    images: [{ url: "/og.png", width: 1200, height: 630 }],
    type: "website",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#070b14", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
