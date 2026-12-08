"use client";

export type PreviewView = "2d" | "3d";

/** The 2D / 3D switch above a puzzle preview. */
export default function PreviewToggle({
  view,
  onChange,
}: {
  view: PreviewView;
  onChange: (view: PreviewView) => void;
}) {
  return (
    <div className="toggle-group" role="tablist" aria-label="Preview mode">
      {(["2d", "3d"] as const).map((v) => (
        <button
          key={v}
          type="button"
          role="tab"
          aria-selected={view === v}
          onClick={() => onChange(v)}
        >
          {v.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
