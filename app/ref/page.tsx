"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import PuzzleImage from "@/components/PuzzleImage";
import { ApiError, downloadBlob, getRefInfo, previewBlob } from "@/lib/api";
import { refIdFromLocation } from "@/lib/deeplink";
import type { RefInfo } from "@/lib/types";

type State =
  | { status: "loading" }
  | { status: "invalid" }
  | { status: "error"; message: string }
  | { status: "ready"; id: string; info: RefInfo };

/**
 * `/ref?<id>`: the page that the QR code on the back of a puzzle opens. Only the API can read the
 * ID. The page shows the sizes (`GET /api/puzzle/ref/{id}`) and the watermarked picture
 * (`GET /api/puzzle/preview/{id}.png`). No database.
 */
export default function RefPage() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const id = refIdFromLocation(window.location.search, window.location.hash);
    (id ? getRefInfo(id) : Promise.reject(new ApiError(400, "invalid_ref", "")))
      .then((info) => {
        if (live) setState({ status: "ready", id, info });
      })
      .catch((e: Error) => {
        if (!live) return;
        if (e instanceof ApiError && e.code === "invalid_ref") setState({ status: "invalid" });
        else setState({ status: "error", message: e.message });
      });
    return () => {
      live = false;
    };
  }, []);

  const ready = state.status === "ready" ? state : null;

  const save = async () => {
    if (!ready) return;
    setSaving(true);
    setSaveError(null);
    try {
      downloadBlob(await previewBlob(ready.id), `craftedbyk-puzzle-${ready.id}.png`);
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-[760px]">
      <h1>Your puzzle</h1>

      {state.status === "loading" && <p className="muted">Getting the picture of your puzzle…</p>}

      {state.status === "invalid" && (
        <div className="alert-error" role="alert">
          This puzzle link isn&apos;t valid. Scan the QR code on the back of the puzzle again, or
          check that the full link was copied.
        </div>
      )}

      {state.status === "error" && (
        <div className="alert-error" role="alert">
          {state.message}
        </div>
      )}

      {ready && (
        <>
          <p className="muted">
            {ready.info.pieceCount} pieces ·{" "}
            {ready.info.panelShape === "CIRCLE"
              ? `Ø${Math.round(ready.info.widthMm)} mm round`
              : `${Math.round(ready.info.widthMm)} × ${Math.round(ready.info.heightMm)} mm`}
          </p>
          <p className="muted">
            This is the finished picture. Use it as a guide when you solve the puzzle.
          </p>

          <div className="preview-frame">
            <PuzzleImage
              refId={ready.id}
              width={1200}
              alt={`Picture of the finished puzzle with ${ready.info.pieceCount} pieces`}
            />
          </div>

          {saveError && (
            <div className="alert-error mt-4" role="alert">
              {saveError}
            </div>
          )}

          <div className="row mt-4">
            <button className="button" disabled={saving} onClick={save}>
              {saving ? "Saving…" : "Save image"}
            </button>
            <Link href="/designer" className="button button-secondary">
              Design your own
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
