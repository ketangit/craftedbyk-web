"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";
import PuzzlePreview from "@/components/PuzzlePreview";
import { downloadBlob, getOpsOrder, getOpsRef, opsGeometry, opsPuzzleSvg } from "@/lib/api";
import { parseOpsInput } from "@/lib/deeplink";
import { circleGeometry } from "@/lib/geometry";
import { assignPieceColors } from "@/lib/palette";
import { MATERIAL_LABELS, type OpsGeometry, type OpsOrder, type PuzzleParams } from "@/lib/types";

interface Job {
  key: string;
  title: string;
  detail?: string;
  params: PuzzleParams;
}

type Loaded = { kind: "order"; order: OpsOrder; jobs: Job[] } | { kind: "puzzle"; jobs: Job[] };

/**
 * `/ops`: the laser operator's page. Cloudflare Access protects it and `/api/ops/*`. The operator
 * enters an order number (or a puzzle link) and downloads one LightBurn-ready SVG for each puzzle.
 * Not linked from the navigation.
 */
export default function OpsPage() {
  const [input, setInput] = useState("");
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const open = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoaded(null);
    const parsed = parseOpsInput(input);
    if (!parsed) {
      setError("Enter an order number, a puzzle link (…/ref?…), a ref ID or a designer link.");
      return;
    }
    if (parsed.kind === "designer") {
      setLoaded({
        kind: "puzzle",
        jobs: [{ key: "designer", title: "Puzzle from a designer link", params: parsed.params }],
      });
      return;
    }
    setBusy(true);
    try {
      if (parsed.kind === "ref") {
        const ref = await getOpsRef(parsed.refId);
        setLoaded({
          kind: "puzzle",
          jobs: [{ key: ref.refId, title: "Puzzle from a ref ID", params: ref.params }],
        });
        return;
      }
      const order = await getOpsOrder(parsed.orderRef);
      const jobs = order.items.map((item, i) => ({
        key: `${i}-${item.refId}`,
        title: item.name,
        detail: `${MATERIAL_LABELS[item.material] ?? item.material} · quantity ${item.quantity}`,
        params: item.params,
      }));
      setLoaded({ kind: "order", order, jobs });
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "The API did not answer. If your operator sign-in expired, reload this page."
          : (err as Error).message,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h1>Laser operator</h1>
      <p className="muted">
        Enter an order number to get one LightBurn file for each puzzle. A puzzle link or ref ID
        (from the QR code), or a designer link, also works.
      </p>

      <form className="card row" onSubmit={open}>
        <input
          className="input min-w-[260px] flex-1"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Order number or puzzle link"
          aria-label="Order number or puzzle link"
          autoComplete="off"
          spellCheck={false}
        />
        <button className="button" type="submit" disabled={busy}>
          {busy ? "Opening…" : "Open"}
        </button>
      </form>

      {error && (
        <div className="alert-error mt-4" role="alert">
          {error}
        </div>
      )}

      {loaded?.kind === "order" && (
        <p className="muted mt-4">
          Order <code>{loaded.order.orderRef}</code> · {loaded.order.customerName} ·{" "}
          {loaded.order.status} · {new Date(loaded.order.createdAt).toLocaleString()}
        </p>
      )}

      {loaded && (
        <div className="mt-4 grid gap-4">
          {loaded.jobs.map((job) => (
            <OpsJob key={job.key} job={job} />
          ))}
        </div>
      )}

      <div className="card mt-6">
        <h3>LightBurn</h3>
        <ol className="m-0 grid gap-1 pl-5">
          <li>Open the SVG. The size is in millimetres. Each color is one layer.</li>
          <li>
            Black: cut. Blue (<code>#0000FF</code>): the QR code, fill-engrave. The piece colors:
            set them to &ldquo;Output off&rdquo; (or use them to print).
          </li>
          <li>
            Engrave the QR code first, with only the blue layer on. Then flip the board left to
            right on the same jig, and cut with only the black layer on. The QR code is mirrored in
            the file, so it reads correctly on the back.
          </li>
        </ol>
      </div>
    </>
  );
}

function OpsJob({ job }: { job: Job }) {
  const [preview, setPreview] = useState<OpsGeometry | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let live = true;
    opsGeometry(job.params)
      .then((r) => {
        if (live) setPreview(r);
      })
      .catch((e: Error) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [job.params]);

  const circle = useMemo(() => circleGeometry(job.params), [job.params]);
  const colors = useMemo(() => (preview ? assignPieceColors(preview.piecePaths) : []), [preview]);

  const download = async () => {
    setDownloading(true);
    setError(null);
    try {
      const name = preview ? preview.refId : `seed-${job.params.seed}`;
      downloadBlob(await opsPuzzleSvg(job.params), `craftedbyk-${name}.svg`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="card row items-start">
      <div className="w-[140px] shrink-0">
        {preview ? (
          <PuzzlePreview
            widthMm={preview.widthMm}
            heightMm={preview.heightMm}
            piecePaths={preview.piecePaths}
            framePath={preview.framePath}
            viewBox={circle?.viewBox}
            clipPathD={circle?.clipPathD}
            pieceColors={colors}
          />
        ) : (
          <div className="muted">{error ? "No preview" : "…"}</div>
        )}
      </div>
      <div className="min-w-[220px] flex-1">
        <strong>{job.title}</strong>
        {job.detail && <div className="muted">{job.detail}</div>}
        {preview && (
          <div className="muted">
            {preview.pieceCount} pieces · seed {job.params.seed} ·{" "}
            {job.params.panelShape === "CIRCLE"
              ? `Ø${Math.round(preview.widthMm)} mm`
              : `${Math.round(preview.widthMm)} × ${Math.round(preview.heightMm)} mm`}
          </div>
        )}
        {preview && (
          <div className="muted break-all">
            QR link:{" "}
            <a href={preview.refUrl} target="_blank" rel="noreferrer">
              {preview.refUrl}
            </a>
          </div>
        )}
        {error && (
          <div className="alert-error mt-2" role="alert">
            {error}
          </div>
        )}
      </div>
      <button className="button" onClick={download} disabled={downloading}>
        {downloading ? "Preparing…" : "Download SVG"}
      </button>
    </div>
  );
}
