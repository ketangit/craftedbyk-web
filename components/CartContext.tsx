"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  clearCart,
  getCart,
  putCartItem,
  removeCartItem,
  setCartQuantity,
} from "@/lib/api";
import { clampQuantity, withAddedQuantity } from "@/lib/cart";
import { EMPTY_CART, type CartItemRequest, type CartView } from "@/lib/types";

interface CartApi {
  cart: CartView;
  /** False until the first GET /api/cart has answered. */
  loaded: boolean;
  /** Adds `request.quantity` to the line (or creates it). Resolves to the new cart. */
  add: (request: CartItemRequest) => Promise<CartView>;
  setQuantity: (key: string, quantity: number) => Promise<CartView>;
  remove: (key: string) => Promise<CartView>;
  clear: () => Promise<CartView>;
  /** Re-reads the cart from the API (for example after an order, which empties it). */
  refresh: () => Promise<CartView>;
}

const CartContext = createContext<CartApi | null>(null);

/**
 * The server is the source of truth: every change is one API call, and the context shows the
 * cart the API returns. Nothing is kept in localStorage.
 */
export function CartProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartView>(EMPTY_CART);
  const [loaded, setLoaded] = useState(false);
  // Mutations run one at a time, so "add" always reads the quantity the previous call produced.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef<CartView>(EMPTY_CART);

  const apply = useCallback((view: CartView) => {
    latest.current = view;
    setCart(view);
    return view;
  }, []);

  const enqueue = useCallback(
    (op: () => Promise<CartView>): Promise<CartView> => {
      const run = queue.current.then(op, op).then(apply);
      queue.current = run.catch(() => undefined);
      return run;
    },
    [apply],
  );

  const refresh = useCallback(() => enqueue(getCart), [enqueue]);

  useEffect(() => {
    refresh()
      .catch(() => undefined) // the cart page shows API errors; the nav badge just stays empty
      .finally(() => setLoaded(true));
  }, [refresh]);

  const api = useMemo<CartApi>(
    () => ({
      cart,
      loaded,
      add: (request) => enqueue(() => putCartItem(withAddedQuantity(latest.current, request))),
      setQuantity: (key, quantity) => {
        const q = clampQuantity(quantity);
        return enqueue(() => (q === 0 ? removeCartItem(key) : setCartQuantity(key, q)));
      },
      remove: (key) => enqueue(() => removeCartItem(key)),
      clear: () => enqueue(clearCart),
      refresh,
    }),
    [cart, loaded, enqueue, refresh],
  );

  return <CartContext.Provider value={api}>{children}</CartContext.Provider>;
}

export function useCart(): CartApi {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
