/** @type {import('next').NextConfig} */
const nextConfig = {
  // Static export to out/, served by Cloudflare Pages (headers in public/_headers).
  output: "export",
  images: { unoptimized: true },
  // No X-Powered-By header (only matters for `next dev`; Pages serves out/).
  poweredByHeader: false,
};

export default nextConfig;
