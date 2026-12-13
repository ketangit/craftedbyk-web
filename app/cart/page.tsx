"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useCart } from "@/components/CartContext";
import PuzzleImage from "@/components/PuzzleImage";
import Turnstile, { type TurnstileHandle } from "@/components/Turnstile";
import { createOrder } from "@/lib/api";
import { MAX_QUANTITY, formatPrice } from "@/lib/cart";
import { MATERIAL_LABELS, type CustomerDetails, type OrderConfirmation } from "@/lib/types";

const EMPTY_FORM: CustomerDetails = {
  customerName: "",
  email: "",
  addressLine: "",
  city: "",
  postalCode: "",
  country: "",
};

export default function CartPage() {
  const { cart, loaded, setQuantity, remove, refresh } = useCart();
  const [form, setForm] = useState<CustomerDetails>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<OrderConfirmation | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const turnstile = useRef<TurnstileHandle>(null);

  const setField = (key: keyof CustomerDetails, value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  const run = (op: Promise<unknown>) => {
    setError(null);
    op.catch((e: Error) => setError(e.message));
  };

  /**
   * The API orders the session's cart (prices recomputed server-side), empties it and rotates
   * the session cookie. The Turnstile token is single-use, so the widget is reset either way.
   */
  const checkout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!turnstileToken) return;
    setSubmitting(true);
    setError(null);
    try {
      const order = await createOrder(form, turnstileToken);
      setConfirmation(order);
      setForm(EMPTY_FORM);
      await refresh().catch(() => undefined);
    } catch (err) {
      setError((err as Error).message);
      await refresh().catch(() => undefined);
    } finally {
      turnstile.current?.reset();
      setSubmitting(false);
    }
  };

  if (confirmation) {
    return (
      <div className="alert-success mx-auto my-10 max-w-[560px]">
        <h2 className="mt-0">Order placed</h2>
        <p>
          Order <strong className="break-all">{confirmation.orderRef}</strong>:{" "}
          {confirmation.itemCount} item(s), <strong>{formatPrice(confirmation.totalCents)}</strong>.
          Status: {confirmation.status}.
        </p>
        <p className="muted">
          There&apos;s no payment provider yet, so your order is recorded as awaiting payment.
          Nothing is charged or sent to the laser cutter until payment is confirmed.
        </p>
        <Link href="/shop" className="button">
          Keep browsing
        </Link>
      </div>
    );
  }

  if (!loaded) {
    return <p className="muted py-15 text-center">Loading your cart…</p>;
  }

  if (cart.items.length === 0) {
    return (
      <div className="py-15 text-center">
        <h1>Your cart is empty</h1>
        <p className="muted">Find something fiendish in the shop, or design your own puzzle.</p>
        {error && <div className="alert-error mx-auto max-w-[480px]">{error}</div>}
        <div className="row justify-center">
          <Link href="/shop" className="button">
            Shop puzzles
          </Link>
          <Link href="/designer" className="button button-secondary">
            Open the designer
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <h1>Cart</h1>
      <div className="designer-layout">
        <div className="card self-start">
          {cart.items.map((item) => (
            <div
              className="flex flex-wrap items-center gap-3.5 border-b border-line py-3"
              key={item.key}
            >
              {item.refId && (
                <div className="preview-frame w-[72px] shrink-0">
                  <PuzzleImage refId={item.refId} width={480} alt={`Preview of ${item.name}`} />
                </div>
              )}
              <div className="min-w-[180px] flex-1">
                <strong className="font-semibold">{item.name}</strong>
                <div className="muted">
                  {MATERIAL_LABELS[item.material]}
                  {item.pieceCount ? ` · ${item.pieceCount} pieces` : ""}
                  {item.unitsPerItem > 1 ? ` · set of ${item.unitsPerItem}` : ""}
                </div>
                {item.kind === "product" && (
                  <div className="muted">Generated just for you: a one-of-a-kind puzzle.</div>
                )}
              </div>
              {item.kind === "product" ? (
                <span className="w-[70px] text-center" aria-label={`Quantity for ${item.name}`}>
                  1
                </span>
              ) : (
                <input
                  className="input w-[70px] px-1.5 py-1.5"
                  type="number"
                  min={0}
                  max={MAX_QUANTITY}
                  defaultValue={item.quantity}
                  key={`${item.key}-${item.quantity}`}
                  aria-label={`Quantity for ${item.name}`}
                  onBlur={(e) => {
                    const q = Number(e.target.value);
                    if (q !== item.quantity) run(setQuantity(item.key, q));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                />
              )}
              <div className="price">{formatPrice(item.unitPriceCents * item.quantity)}</div>
              <button
                type="button"
                className="button button-secondary px-3"
                onClick={() => run(remove(item.key))}
                aria-label={`Remove ${item.name}`}
              >
                ✕
              </button>
            </div>
          ))}
          <div className="row justify-between pt-3.5">
            <strong>Subtotal</strong>
            <span className="price">{formatPrice(cart.subtotalCents)}</span>
          </div>
        </div>

        <form className="card controls" onSubmit={checkout}>
          <h3 className="m-0">Delivery details</h3>
          <label>
            Full name
            <input
              required
              maxLength={200}
              autoComplete="name"
              value={form.customerName}
              onChange={(e) => setField("customerName", e.target.value)}
            />
          </label>
          <label>
            Email
            <input
              required
              type="email"
              maxLength={320}
              autoComplete="email"
              value={form.email}
              onChange={(e) => setField("email", e.target.value)}
            />
          </label>
          <label>
            Address
            <input
              required
              maxLength={500}
              autoComplete="street-address"
              value={form.addressLine}
              onChange={(e) => setField("addressLine", e.target.value)}
            />
          </label>
          <div className="grid grid-cols-[1fr_130px] gap-3">
            <label className="field">
              City
              <input
                className="input"
                required
                maxLength={200}
                autoComplete="address-level2"
                value={form.city}
                onChange={(e) => setField("city", e.target.value)}
              />
            </label>
            <label className="field">
              Postal code
              <input
                className="input"
                required
                maxLength={32}
                autoComplete="postal-code"
                value={form.postalCode}
                onChange={(e) => setField("postalCode", e.target.value)}
              />
            </label>
          </div>
          <label>
            Country
            <input
              required
              maxLength={64}
              autoComplete="country-name"
              value={form.country}
              onChange={(e) => setField("country", e.target.value)}
            />
          </label>
          <Turnstile ref={turnstile} action="order" onToken={setTurnstileToken} />
          {error && (
            <div className="alert-error" role="alert">
              {error}
            </div>
          )}
          <button className="button" type="submit" disabled={submitting || !turnstileToken}>
            {submitting
              ? "Placing order…"
              : !turnstileToken
                ? "Complete the bot check to order"
                : `Place order · ${formatPrice(cart.subtotalCents)}`}
          </button>
          <p className="muted m-0">
            Demo checkout: no payment is taken. Prices are recalculated by the server.
          </p>
        </form>
      </div>
    </>
  );
}
