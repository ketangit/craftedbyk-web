"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ProductCard from "@/components/ProductCard";
import { fetchProducts } from "@/lib/api";
import type { Product } from "@/lib/types";

export default function HomePage() {
  const [featured, setFeatured] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchProducts()
      .then((all) => setFeatured(all.slice(0, 3)))
      .catch(() => setFeatured([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <section className="grid items-center gap-6 py-8 md:grid-cols-[1.1fr_0.9fr]">
        <div>
          <p className="m-0 text-[0.95rem] tracking-[0.04em] text-tagline">
            laser-cut · 3D printed · made by hand
          </p>
          <h1>
            Jigsaw puzzles grown by an algorithm,
            <br /> cut by a laser.
          </h1>
          <p className="muted text-[1.05rem]">
            Every CraftedByK puzzle is procedurally generated: winding, dragon-curve-like pieces
            that interlock like nothing you have solved before. Pick a classic from the shop, or
            design your own from scratch and preview it in 3D before you buy.
          </p>
          <div className="row mt-4.5">
            <Link href="/designer" className="button">
              Design your own
            </Link>
            <Link href="/shop" className="button button-secondary">
              Browse the shop
            </Link>
          </div>
        </div>
        <div className="card">
          <h3>Why fractal puzzles?</h3>
          <p className="muted">
            No corners, no edge-sorting, no straight lines. Pieces snake across the board and every
            single puzzle is unique. Turn on non-deterministic mode and even we couldn&apos;t cut
            the same one twice.
          </p>
          <table className="spec-table">
            <tbody>
              <tr><td>Materials</td><td>Birch ply, walnut, acrylic</td></tr>
              <tr><td>Piece style</td><td>Circular, octagonal or square tiles</td></tr>
              <tr><td>Cut files</td><td>Laser (non-overlap) &amp; CNC (contoured)</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <h2>Featured puzzles</h2>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4.5">
        {featured.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
        {featured.length === 0 && (
          <p className="muted">{loading ? "Loading the catalog…" : "The catalog is unavailable right now."}</p>
        )}
      </div>
    </>
  );
}
