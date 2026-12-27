import type { Metadata } from "next";
import { Michroma, Urbanist } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";

const michroma = Michroma({
  weight: "400",
  variable: "--font-michroma",
  subsets: ["latin"],
});

const urbanist = Urbanist({
  variable: "--font-urbanist",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CODEATLAS — Spatial Telemetry Command Center",
  description: "Navigate. Understand. Debug. Build.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${michroma.variable} ${urbanist.variable} atlas-body antialiased`}
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
