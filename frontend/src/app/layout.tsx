import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Providers } from "@/components/providers";

const michroma = localFont({
  src: "./fonts/Michroma-Regular.ttf",
  weight: "400",
  variable: "--font-michroma",
});

const urbanist = localFont({
  src: "./fonts/Urbanist-Variable.ttf",
  weight: "100 900",
  variable: "--font-urbanist",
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
