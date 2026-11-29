import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import Providers from "@/components/Providers";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-jetbrains-mono",
});

const appUrl =
  process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#09090b",
};

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "PulseChat — Real-Time Chat",
    template: "%s · PulseChat",
  },
  description:
    "Real-time multi-room chat with public and private channels, persistent message history, and GitHub/Google sign-in.",
  openGraph: {
    title: "PulseChat — Real-Time Chat",
    description:
      "Real-time multi-room chat with public and private channels, persistent message history, and GitHub/Google sign-in.",
    type: "website",
    siteName: "PulseChat",
  },
  twitter: {
    card: "summary_large_image",
    title: "PulseChat — Real-Time Chat",
    description:
      "Real-time multi-room chat with public and private channels and persistent message history.",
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
      className={`dark ${inter.variable} ${jetbrainsMono.variable}`}
      data-theme="dark"
    >
      <body className="font-sans bg-canvas text-text antialiased overflow-x-hidden selection:bg-accent-soft selection:text-text">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
