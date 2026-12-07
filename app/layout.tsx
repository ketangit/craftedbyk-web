import type { Metadata, Viewport } from "next";
import "./globals.css";
import { CartProvider } from "@/components/CartContext";
import SiteNav from "@/components/SiteNav";

export const metadata: Metadata = {
  title: "CraftedByK: laser-cut and 3D printed, made by hand",
  description:
    "Custom laser-cut wood and 3D-printed pieces by CraftedByK, starting with fractal jigsaw puzzles you can design yourself.",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
    ],
    apple: "/brand/favicon-512.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f6efe6",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-cream text-espresso antialiased">
        <CartProvider>
          <SiteNav />
          <main className="mx-auto max-w-[1100px] px-4 pt-6 pb-20">{children}</main>
          <footer className="border-t border-line px-4 py-6 text-center text-[0.85rem] text-tagline">
            <p className="m-0 tracking-[0.04em]">laser-cut · 3D printed · made by hand</p>
            <p className="m-0 mt-1">© CraftedByK. Every puzzle is generated; no two are alike.</p>
          </footer>
        </CartProvider>
      </body>
    </html>
  );
}
