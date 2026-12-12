"use client";

import { useState } from "react";
import { previewUrl } from "@/lib/api";
import type { PreviewWidth } from "@/lib/types";

interface Props {
  refId: string;
  width: PreviewWidth;
  alt: string;
}

/**
 * The watermarked preview PNG from the API. Customers see only this picture: the browser never
 * gets the piece geometry.
 */
export default function PuzzleImage({ refId, width, alt }: Props) {
  const src = previewUrl(refId, width);
  const [state, setState] = useState<{ src: string; status: "loading" | "ready" | "failed" }>({
    src,
    status: "loading",
  });
  const status = state.src === src ? state.status : "loading";
  return (
    <div className="relative">
      {/* eslint-disable-next-line @next/next/no-img-element -- static export: no image optimizer */}
      <img
        key={src}
        src={src}
        alt={alt}
        width={width}
        height={width}
        className="block h-auto w-full"
        hidden={status !== "ready"}
        onLoad={() => setState({ src, status: "ready" })}
        onError={() => setState({ src, status: "failed" })}
      />
      {status !== "ready" && (
        <div className="preview-placeholder">
          {status === "failed" ? "The picture did not load. Reload the page." : "Drawing…"}
        </div>
      )}
    </div>
  );
}
