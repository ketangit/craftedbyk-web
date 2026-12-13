"use client";

import Link from "next/link";
import { formatPrice } from "@/lib/cart";
import { MATERIAL_LABELS, type Product } from "@/lib/types";
import PuzzleImage from "./PuzzleImage";

/** A catalog product. The API gives the preview ref ID; the browser sends no generator parameters. */
export default function ProductCard({ product }: { product: Product }) {
  return (
    <Link href={`/product?id=${product.id}`} className="card block transition-shadow hover:shadow-lg">
      <div className="preview-frame mb-3">
        <PuzzleImage refId={product.refId} width={480} alt={`Preview of ${product.name}`} />
      </div>
      <strong className="font-semibold">{product.name}</strong>
      <div className="muted">{MATERIAL_LABELS[product.material]}</div>
      <div className="muted">
        {product.pieceCount} pieces
        {product.unitsPerItem > 1 ? ` · set of ${product.unitsPerItem}` : ""}
      </div>
      <div className="price mt-1.5">{formatPrice(product.priceCents)}</div>
    </Link>
  );
}
