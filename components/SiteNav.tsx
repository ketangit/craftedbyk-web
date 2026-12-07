"use client";

import Link from "next/link";
import { useCart } from "./CartContext";

export default function SiteNav() {
  const { cart } = useCart();
  const count = cart.itemCount;
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-cream/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1100px] flex-wrap items-center gap-4.5 px-4 py-3">
        <Link href="/" aria-label="CraftedByK home" className="block">
          {/* eslint-disable-next-line @next/next/no-img-element -- static SVG; images are unoptimized in a static export */}
          <img src="/brand/wordmark.svg" alt="CraftedByK" width={845} height={185} className="h-8 w-auto" />
        </Link>
        <nav className="ml-auto flex items-center gap-1 text-[0.95rem]" aria-label="Main navigation">
          <Link href="/shop" className="rounded-sm px-2.5 py-1.5 hover:bg-line">
            Shop
          </Link>
          <Link href="/designer" className="rounded-sm px-2.5 py-1.5 hover:bg-line">
            Designer
          </Link>
          <Link href="/cart" className="rounded-sm px-2.5 py-1.5 hover:bg-line">
            Cart
            {count > 0 && (
              <span className="ml-1 rounded-full bg-espresso px-1.75 py-px text-xs font-semibold text-cream">
                <span className="sr-only">, </span>
                {count}
                <span className="sr-only"> items</span>
              </span>
            )}
          </Link>
        </nav>
      </div>
    </header>
  );
}
