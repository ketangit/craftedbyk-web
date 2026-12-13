"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { useCart } from "@/components/CartContext";
import PuzzleImage from "@/components/PuzzleImage";
import { generatePuzzle } from "@/lib/api";
import { formatPrice } from "@/lib/cart";
import { choiceFromQuery, normalizeChoice } from "@/lib/deeplink";
import {
  DIFFICULTIES,
  MATERIALS,
  MATERIAL_SHORT,
  MAX_SEED,
  SHAPES,
  SIZES,
  difficultiesFor,
  type GenerateResponse,
  type Material,
  type PuzzleChoice,
} from "@/lib/types";

/** Wait after a change before the API call, so fast changes (typing a seed) make one call. */
const DEBOUNCE_MS = 250;

export default function DesignerPage() {
  return (
    <Suspense fallback={<p className="muted">Loading the designer…</p>}>
      <Designer />
    </Suspense>
  );
}

/** A random seed from 0 to MAX_SEED. */
function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] % (MAX_SEED + 1);
}

function Designer() {
  // Deep link: /designer?shape=square&size=large&difficulty=hard&seed=4242. useSearchParams makes
  // this part client-rendered in the static export, so the first state comes from the URL.
  const search = useSearchParams();
  const [choice, setChoice] = useState<PuzzleChoice>(() => choiceFromQuery(search.toString()));
  const [seedText, setSeedText] = useState(() => String(choice.seed));
  const [result, setResult] = useState<GenerateResponse | null>(null);
  const [busy, setBusy] = useState(true); // the first generation starts on mount
  const [error, setError] = useState<string | null>(null);
  const [material, setMaterial] = useState<Material>("BIRCH_PLY_COLORED");
  const [added, setAdded] = useState(false);
  const [adding, setAdding] = useState(false);
  const cart = useCart();
  const generationRef = useRef(0);
  const firstRef = useRef(true);

  // Generate after each change. A newer request (a higher ticket) wins.
  useEffect(() => {
    const ticket = ++generationRef.current;
    const delay = firstRef.current ? 0 : DEBOUNCE_MS;
    firstRef.current = false;
    const timer = setTimeout(() => {
      setBusy(true);
      setError(null);
      generatePuzzle(choice)
        .then((res) => {
          if (ticket === generationRef.current) setResult(res);
        })
        .catch((e: Error) => {
          if (ticket === generationRef.current) setError(e.message);
        })
        .finally(() => {
          if (ticket === generationRef.current) setBusy(false);
        });
    }, delay);
    return () => clearTimeout(timer);
  }, [choice]);

  const update = (patch: Partial<PuzzleChoice>) => {
    setChoice((c) => normalizeChoice({ ...c, ...patch }));
  };

  const setSeed = (seed: number) => {
    setSeedText(String(seed));
    update({ seed });
  };

  const onSeedText = (text: string) => {
    setSeedText(text);
    if (/^\d{1,8}$/.test(text)) update({ seed: Number(text) });
  };

  /**
   * The API names the line and prices it. The cart gets the choice of the shown result (with its
   * seed), not a change that is not generated yet.
   */
  const addToCart = async () => {
    if (!result) return;
    setAdding(true);
    setError(null);
    try {
      await cart.add({
        customPuzzle: {
          shape: result.shape,
          size: result.size,
          difficulty: result.difficulty,
          seed: result.seedUsed,
        },
        material,
        quantity: 1,
      });
      setAdded(true);
      setTimeout(() => setAdded(false), 1800);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setAdding(false);
    }
  };

  const levels = difficultiesFor(choice.shape);
  const isCoaster = choice.shape === "COASTER";
  const price = result ? result.priceCentsByMaterial[material] : null;
  const size = result
    ? isCoaster
      ? `Ø${Math.round(result.widthMm)} mm`
      : `${Math.round(result.widthMm)} × ${Math.round(result.heightMm)} mm`
    : null;

  return (
    <>
      <h1>Puzzle designer</h1>
      <p className="muted">Pick a shape, a size and a difficulty. Shuffle until you like the pattern.</p>
      <div className="designer-layout">
        <div className="card controls">
          <fieldset className="field">
            <legend>Shape</legend>
            <div className="row">
              {SHAPES.map(({ shape, label }) => (
                <button
                  key={shape}
                  type="button"
                  className={shape === choice.shape ? "button" : "button button-secondary"}
                  aria-pressed={shape === choice.shape}
                  onClick={() => update({ shape })}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          <label>
            Size
            <select
              className="input"
              value={choice.size ?? ""}
              disabled={isCoaster}
              onChange={(e) => update({ size: e.target.value as PuzzleChoice["size"] })}
            >
              {SIZES[choice.shape].map(({ size: s, label }) => (
                <option key={s ?? "one"} value={s ?? ""}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <fieldset className="field">
            <legend>Difficulty</legend>
            {isCoaster ? (
              <p className="muted m-0">Expert · small pieces. Coasters come as a set of 2 with the same pattern.</p>
            ) : (
              <div className="row">
                {DIFFICULTIES.filter((d) => levels.includes(d.difficulty)).map(({ difficulty, label, hint }) => (
                  <button
                    key={difficulty}
                    type="button"
                    title={hint}
                    className={difficulty === choice.difficulty ? "button" : "button button-secondary"}
                    aria-pressed={difficulty === choice.difficulty}
                    onClick={() => update({ difficulty })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </fieldset>

          <fieldset className="field">
            <legend>Pattern</legend>
            <div className="row">
              <button type="button" className="button" onClick={() => setSeed(randomSeed())}>
                🎲 Shuffle
              </button>
              <label className="flex-1">
                Seed code
                <input
                  className="input"
                  inputMode="numeric"
                  maxLength={8}
                  value={seedText}
                  onChange={(e) => onSeedText(e.target.value.trim())}
                />
              </label>
            </div>
            <p className="muted m-0">The same seed code always gives the same pattern.</p>
          </fieldset>
        </div>

        <div>
          <div className="row mb-2.5 justify-between">
            <div className="muted" aria-live="polite">
              {result && size && price !== null && (
                <>
                  {size} · {result.pieceCount} pieces · {MATERIAL_SHORT[material]} · {formatPrice(price)}
                  {busy && " · updating…"}
                </>
              )}
            </div>
          </div>

          {error && <div className="alert-error mb-2.5" role="alert">{error}</div>}

          <div className="preview-frame">
            {!result && <div className="preview-placeholder">{busy ? "Generating…" : "No preview"}</div>}
            {result && (
              <PuzzleImage
                refId={result.refId}
                width={1200}
                alt={`Preview of the puzzle with ${result.pieceCount} pieces`}
              />
            )}
          </div>

          {result && (
            <div className="card mt-4">
              <h3>Order this puzzle</h3>
              <fieldset className="field">
                <legend>Material: 3 mm birch plywood</legend>
                <div className="row">
                  {MATERIALS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={m === material ? "button" : "button button-secondary"}
                      aria-pressed={m === material}
                      onClick={() => setMaterial(m)}
                    >
                      {MATERIAL_SHORT[m]} · {formatPrice(result.priceCentsByMaterial[m])}
                    </button>
                  ))}
                </div>
                {material === "BIRCH_PLY" && (
                  <p className="muted m-0">
                    Natural: the pieces are not painted. The preview shows the colors only to show
                    the pieces.
                  </p>
                )}
              </fieldset>
              <div className="row mt-3">
                <button className="button" onClick={addToCart} disabled={adding || busy}>
                  {added
                    ? "Added ✓"
                    : adding
                      ? "Adding…"
                      : `Add to cart · ${formatPrice(result.priceCentsByMaterial[material])}`}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
