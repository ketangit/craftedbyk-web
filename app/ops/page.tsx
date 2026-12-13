"use client";

import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import PuzzlePreview from "@/components/PuzzlePreview";
import {
  downloadBlob,
  generatePuzzle,
  getOpsMe,
  getOpsOrder,
  getOpsRef,
  isOpsSignIn,
  opsGeometry,
  opsLoginUrl,
  opsLogout,
  opsPuzzleSvg,
} from "@/lib/api";
import { parseOpsInput } from "@/lib/deeplink";
import { circleGeometry } from "@/lib/geometry";
import {
  MATERIAL_LABELS,
  type OpsGeometry,
  type OpsMe,
  type OpsOrder,
  type PuzzleParams,
} from "@/lib/types";

interface Job {
  key: string;
  title: string;
  detail?: string;
  params: PuzzleParams;
}

type Loaded = { kind: "order"; order: OpsOrder; jobs: Job[] } | { kind: "puzzle"; jobs: Job[] };

/** Signed-out reasons that the page shows above the "Sign in with Google" button. */
type SignedOut = { kind: "signed-out"; reason: "none" | "failed" | "expired" };
type Auth = { kind: "loading" } | { kind: "error"; message: string } | SignedOut | { kind: "in"; me: OpsMe };

const SIGNED_OUT_TEXT: Record<SignedOut["reason"], string | null> = {
  none: null,
  failed:
    "The sign-in failed. Use your craftedbyk.com operator account, and start the sign-in again from this page.",
  expired: "Your operator sign-in ended (it lasts 1 hour). Sign in again.",
};

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/**
 * `/ops`: the laser operator's page. The operator signs in with Google (the API sets a 1-hour
 * session cookie); the API checks each `/api/ops/*` request. The operator enters an order number
 * (or a puzzle link) and downloads one LightBurn-ready SVG for each puzzle. Not linked from the
 * navigation. The page itself is public; it has no data until the API accepts the session.
 */
export default function OpsPage() {
  const [auth, setAuth] = useState<Auth>({ kind: "loading" });

  useEffect(() => {
    const failed = new URLSearchParams(window.location.search).get("signin") === "failed";
    if (failed) window.history.replaceState(null, "", window.location.pathname);
    let live = true;
    getOpsMe()
      .then((me) => {
        if (!live) return;
        setAuth(me ? { kind: "in", me } : { kind: "signed-out", reason: failed ? "failed" : "none" });
      })
      .catch((err: unknown) => {
        if (!live) return;
        setAuth({
          kind: "error",
          message: err instanceof TypeError ? "The API did not answer. Reload this page." : (err as Error).message,
        });
      });
    return () => {
      live = false;
    };
  }, []);

  const expired = useCallback(() => setAuth({ kind: "signed-out", reason: "expired" }), []);

  const signOut = async () => {
    try {
      await opsLogout();
    } finally {
      setAuth({ kind: "signed-out", reason: "none" });
    }
  };

  return (
    <>
      <h1>Laser operator</h1>
      {auth.kind === "loading" && <p className="muted">Checking your sign-in…</p>}
      {auth.kind === "error" && (
        <div className="alert-error" role="alert">
          {auth.message}
        </div>
      )}
      {auth.kind === "signed-out" && <SignIn reason={auth.reason} />}
      {auth.kind === "in" && (
        <>
          <div className="row muted items-center">
            <span className="flex-1">
              Signed in as <strong>{auth.me.email}</strong>
              {auth.me.expiresAt && <> · until {timeOf(auth.me.expiresAt)}</>}
            </span>
            <button className="button" type="button" onClick={signOut}>
              Sign out
            </button>
          </div>
          <OpsWork onExpired={expired} />
        </>
      )}
    </>
  );
}

function SignIn({ reason }: { reason: SignedOut["reason"] }) {
  const text = SIGNED_OUT_TEXT[reason];
  return (
    <div className="card">
      {text && (
        <div className="alert-error mb-4" role="alert">
          {text}
        </div>
      )}
      <p className="muted">Only the laser operator can use this page. Sign in with the craftedbyk.com Google account.</p>
      <a className="button" href={opsLoginUrl()}>
        Sign in with Google
      </a>
    </div>
  );
}

function OpsWork({ onExpired }: { onExpired: () => void }) {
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
    if (parsed.kind === "preset") {
      // A preset link: the public API makes the puzzle and its ref ID; the ops API reads the
      // parameters of that ID.
      setBusy(true);
      try {
        const generated = await generatePuzzle(parsed.choice);
        const ref = await getOpsRef(generated.refId);
        setLoaded({
          kind: "puzzle",
          jobs: [{ key: ref.refId, title: "Puzzle from a designer link", params: ref.params }],
        });
      } catch (err) {
        if (isOpsSignIn(err)) {
          onExpired();
          return;
        }
        setError(err instanceof TypeError ? "The API did not answer. Try again." : (err as Error).message);
      } finally {
        setBusy(false);
      }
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
        detail:
          `${MATERIAL_LABELS[item.material] ?? item.material} · quantity ${item.quantity}` +
          (item.unitsPerItem > 1
            ? ` · set of ${item.unitsPerItem}: cut the file ${item.quantity * item.unitsPerItem} times`
            : ""),
        params: item.params,
      }));
      setLoaded({ kind: "order", order, jobs });
    } catch (err) {
      if (isOpsSignIn(err)) {
        onExpired();
        return;
      }
      setError(err instanceof TypeError ? "The API did not answer. Try again." : (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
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
            <OpsJob key={job.key} job={job} onExpired={onExpired} />
          ))}
        </div>
      )}

      <div className="card mt-6">
        <h3>LightBurn</h3>
        <ol className="m-0 grid gap-1 pl-5">
          <li>
            Open the SVG. The size is in millimetres. Each color is one layer. The file has two
            parts side by side: the bottom part (left) and the puzzle (right).
          </li>
          <li>
            Black: cut (both outlines and the puzzle). Blue (<code>#0000FF</code>): fill-engrave on
            the bottom part (QR code, K mark, craftedbyk.com). The piece colors: set them to
            &ldquo;Output off&rdquo; (or use them to print).
          </li>
          <li>
            Run the blue layer first, then the black layer. Nothing is mirrored, and the board is
            not flipped.
          </li>
        </ol>
      </div>
    </>
  );
}

function OpsJob({ job, onExpired }: { job: Job; onExpired: () => void }) {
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
        if (!live) return;
        if (isOpsSignIn(e)) onExpired();
        else setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [job.params, onExpired]);

  const circle = useMemo(() => circleGeometry(job.params), [job.params]);

  const download = async () => {
    setDownloading(true);
    setError(null);
    try {
      const name = preview?.refId ?? `seed-${job.params.seed}`;
      downloadBlob(await opsPuzzleSvg(job.params), `craftedbyk-${name}.svg`);
    } catch (e) {
      if (isOpsSignIn(e)) onExpired();
      else setError((e as Error).message);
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
            pieceColors={preview.pieceColors}
            frameColor={preview.frameColor}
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
        {preview?.refUrl ? (
          <div className="muted break-all">
            QR link:{" "}
            <a href={preview.refUrl} target="_blank" rel="noreferrer">
              {preview.refUrl}
            </a>
          </div>
        ) : (
          preview && <div className="muted">Not a preset: the laser file has no QR code.</div>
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
