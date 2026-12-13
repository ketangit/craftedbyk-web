"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useCart } from "@/components/CartContext";
import PuzzleImage from "@/components/PuzzleImage";
import { fetchProduct } from "@/lib/api";
import { formatPrice } from "@/lib/cart";
import { MATERIAL_LABELS, type Product } from "@/lib/types";

function ProductView() {
  const search = useSearchParams();
  const id = Number(search.get("id"));
  const cart = useCart();

  const [product, setProduct] = useState<Product | null>(null);
  const [added, setAdded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    fetchProduct(id)
      .then(setProduct)
      .catch((e) => setError(e.message));
  }, [id]);

  if (error) return <div className="alert-error">{error}</div>;
  if (!product) return <p className="muted">Loading product…</p>;

  const addToCart = async () => {
    setAdding(true);
    setAddError(null);
    try {
      await cart.add({ productId: product.id, quantity: 1 });
      setAdded(true);
      setTimeout(() => setAdded(false), 1800);
    } catch (e) {
      setAddError((e as Error).message);
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="designer-layout">
      <div>
        <h1 className="mt-0">{product.name}</h1>
        <p className="muted">{product.description}</p>
        <table className="spec-table">
          <tbody>
            <tr>
              <td>Material</td>
              <td>{MATERIAL_LABELS[product.material]}</td>
            </tr>
            <tr>
              <td>Size</td>
              <td>
                {Math.round(product.widthMm)} × {Math.round(product.heightMm)} mm
              </td>
            </tr>
            <tr>
              <td>Pieces</td>
              <td>About {product.pieceCount}</td>
            </tr>
            {product.unitsPerItem > 1 && (
              <tr>
                <td>Set</td>
                <td>{product.unitsPerItem}, with the same pattern</td>
              </tr>
            )}
          </tbody>
        </table>
        <div className="row mt-4.5">
          <span className="price">{formatPrice(product.priceCents)}</span>
          <button className="button" onClick={addToCart} disabled={adding}>
            {added ? "Added ✓" : adding ? "Adding…" : "Add to cart"}
          </button>
        </div>
        {addError && <div className="alert-error mt-3">{addError}</div>}
        <p className="muted mt-3.5">
          Each puzzle is generated just for you. The picture shows an example; yours gets its own
          random seed when you add it to the cart, so no two are the same. The cart shows your
          puzzle.
        </p>
      </div>

      <div>
        <div className="preview-frame">
          <PuzzleImage
            refId={product.refId}
            width={1200}
            alt={`Preview of ${product.name}, ${product.pieceCount} pieces`}
          />
        </div>
      </div>
    </div>
  );
}

export default function ProductPage() {
  return (
    <Suspense fallback={<p className="muted">Loading…</p>}>
      <ProductView />
    </Suspense>
  );
}
