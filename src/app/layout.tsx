import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Orbitron } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const orbitron = Orbitron({
  variable: "--font-orbitron",
  subsets: ["latin"],
  weight: ["500", "700", "900"],
});

export const metadata: Metadata = {
  title: "NÉON VOID — Shoot'em up 2D futuriste",
  description:
    "Pilote le dernier intercepteur dans un shoot'em up spatial néon : vagues de drones, boss Némésis, power-ups et tableau des scores mondial.",
  keywords: ["jeu", "shoot'em up", "arcade", "2D", "futuriste", "néon", "space shooter"],
  icons: {
    icon: "https://z-cdn.chatglm.cn/z-ai/static/logo.svg",
  },
  openGraph: {
    title: "NÉON VOID — Shoot'em up 2D futuriste",
    description: "Survis aux vagues, détruis le boss Némésis, entre dans la légende.",
    siteName: "NÉON VOID",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#030609",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${orbitron.variable} antialiased bg-[#030609] text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
