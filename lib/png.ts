/**
 * Draws an inline SVG (for example the colored PuzzlePreview) on a canvas and returns a PNG.
 * Everything stays in the browser: the SVG goes through a blob: URL, which the CSP permits
 * (`img-src blob:`), and a same-origin image does not taint the canvas.
 */
export async function svgToPng(svg: SVGSVGElement, widthPx = 2000): Promise<Blob> {
  const [, , vbWidth, vbHeight] = (svg.getAttribute("viewBox") ?? "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  if (!(vbWidth > 0 && vbHeight > 0)) throw new Error("The preview has no size.");
  const width = Math.round(widthPx);
  const height = Math.round((widthPx * vbHeight) / vbWidth);

  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.removeAttribute("class");
  const markup = new XMLSerializer().serializeToString(clone);

  const url = URL.createObjectURL(new Blob([markup], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser cannot draw the image.");
    ctx.drawImage(img, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The image could not be made."))), "image/png"),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
