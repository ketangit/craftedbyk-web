export type TileShape = "CIRCULAR" | "OCTAGONAL" | "SQUARE";

/** Overall outline of the finished puzzle. */
export type PanelShape = "SQUARE" | "CIRCLE";

export type Material = "BIRCH_PLY" | "WALNUT" | "ACRYLIC_CLEAR" | "ACRYLIC_BLACK";

export const MATERIAL_LABELS: Record<Material, string> = {
  BIRCH_PLY: "Birch plywood 3mm",
  WALNUT: "Walnut hardwood 4mm",
  ACRYLIC_CLEAR: "Clear acrylic 3mm",
  ACRYLIC_BLACK: "Black acrylic 3mm",
};

export interface PuzzleParams {
  seed: number;
  nonDeterministic: boolean;
  ncols: number;
  nrows: number;
  tileRadius: number;
  frame: number;
  frameCorner: number;
  minPieceSize: number;
  maxPieceSize: number;
  shape: TileShape;
  panelShape: PanelShape;
  /** Disc diameter in mm; only used when panelShape === "CIRCLE". */
  panelDiameter: number;
}

/**
 * POST /api/puzzle/generate. No piece geometry: the picture is the watermarked PNG
 * `GET /api/puzzle/preview/{refId}.png`.
 */
export interface GenerateResponse {
  seedUsed: number;
  widthMm: number;
  heightMm: number;
  pieceCount: number;
  /** Ref ID v2 of the shown puzzle. Only the API can read it. */
  refId: string;
  priceCentsByMaterial: Record<Material, number>;
}

/** GET /api/puzzle/ref/{refId}: what the /ref page shows next to the picture. */
export interface RefInfo {
  pieceCount: number;
  widthMm: number;
  heightMm: number;
  panelShape: PanelShape;
}

/** The two widths of the preview PNG. */
export type PreviewWidth = 480 | 1200;

/**
 * GET /api/ops/me: the signed-in laser operator. `expiresAt` is the fixed end of the 1-hour
 * session (ISO time); it is null only when the API's `local` profile opens /api/ops/*.
 */
export interface OpsMe {
  email: string;
  expiresAt: string | null;
}

/** GET /api/ops/ref/{refId}: the parameters of a ref ID (laser operator only). */
export interface OpsRef {
  refId: string;
  refUrl: string;
  params: PuzzleParams;
}

/** POST /api/ops/puzzle/geometry: the operator preview (no watermark on /ops). */
export interface OpsGeometry {
  refId: string;
  refUrl: string;
  widthMm: number;
  heightMm: number;
  pieceCount: number;
  piecePaths: string[];
  /** One hex colour per piece, in the order of `piecePaths`. The palette is only in the API. */
  pieceColors: string[];
  framePath: string;
  /** The frame colour (Bark Brown). */
  frameColor: string;
}

/** GET /api/ops/orders/{ref}: one line of an order, for the laser operator. */
export interface OpsLine {
  name: string;
  material: Material;
  quantity: number;
  params: PuzzleParams;
  refId: string;
  refUrl: string;
}

/** What the laser operator sees of an order (no email or postal address). */
export interface OpsOrder {
  orderRef: string;
  status: string;
  createdAt: string;
  customerName: string;
  items: OpsLine[];
}

export interface Product {
  id: number;
  slug: string;
  name: string;
  description: string;
  material: Material;
  priceCents: number;
  seed: number;
  ncols: number;
  nrows: number;
  tileRadius: number;
  frame: number;
  frameCorner: number;
  minPieceSize: number;
  maxPieceSize: number;
  shape: TileShape;
}

/** PUT /api/cart/items: a catalog product, or a custom puzzle with its material. No prices. */
export type CartItemRequest =
  | { productId: number; quantity: number }
  | { customSpec: PuzzleParams; material: Material; quantity: number };

/** One line of the server cart (GET /api/cart). Prices are computed by the API on read. */
export interface CartLine {
  key: string;
  kind: "product" | "custom";
  productId: number | null;
  name: string;
  material: Material;
  quantity: number;
  unitPriceCents: number;
  customSpec: PuzzleParams | null;
  pieceCount: number | null;
}

export interface CartView {
  items: CartLine[];
  itemCount: number;
  subtotalCents: number;
}

export const EMPTY_CART: CartView = { items: [], itemCount: 0, subtotalCents: 0 };

/** POST /api/orders body: only who and where. The API orders the session's cart. */
export interface CustomerDetails {
  customerName: string;
  email: string;
  addressLine: string;
  city: string;
  postalCode: string;
  country: string;
}

export interface OrderConfirmation {
  orderRef: string;
  status: string;
  totalCents: number;
  itemCount: number;
}

/** Default coaster diameter (mm) when a circular panel is selected. */
export const DEFAULT_PANEL_DIAMETER = 110;

export const DEFAULT_PARAMS: PuzzleParams = {
  seed: 4242,
  nonDeterministic: false,
  ncols: 20,
  nrows: 20,
  tileRadius: 6.0,
  frame: 6.0,
  frameCorner: 4.0,
  minPieceSize: 4,
  maxPieceSize: 50,
  shape: "CIRCULAR",
  panelShape: "SQUARE",
  panelDiameter: DEFAULT_PANEL_DIAMETER,
};

export function productToParams(p: Product): PuzzleParams {
  return {
    seed: p.seed,
    nonDeterministic: false,
    ncols: p.ncols,
    nrows: p.nrows,
    tileRadius: p.tileRadius,
    frame: p.frame,
    frameCorner: p.frameCorner,
    minPieceSize: p.minPieceSize,
    maxPieceSize: p.maxPieceSize,
    shape: p.shape,
    // Catalogue products are square trays; circular panels are designer-only.
    panelShape: "SQUARE",
    panelDiameter: DEFAULT_PANEL_DIAMETER,
  };
}
