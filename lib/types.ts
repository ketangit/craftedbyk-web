export type TileShape = "CIRCULAR" | "OCTAGONAL" | "SQUARE";

/** Overall outline of the finished puzzle. */
export type PanelShape = "SQUARE" | "CIRCLE";

/** 3 mm birch plywood, with natural (unpainted) or colored (painted) pieces. */
export type Material = "BIRCH_PLY_COLORED" | "BIRCH_PLY";

export const MATERIALS: readonly Material[] = ["BIRCH_PLY_COLORED", "BIRCH_PLY"];

export const MATERIAL_LABELS: Record<Material, string> = {
  BIRCH_PLY_COLORED: "3 mm birch plywood, colored pieces",
  BIRCH_PLY: "3 mm birch plywood, natural pieces",
};

/** Short names for the material choice in the designer. */
export const MATERIAL_SHORT: Record<Material, string> = {
  BIRCH_PLY_COLORED: "Colored",
  BIRCH_PLY: "Natural",
};

// Presets (PLAN.md section 8.19). The API owns the table: the grids, tile ranges and prices. The
// website has only the names and the sizes to show.

export type PresetShape = "SQUARE" | "RECTANGLE" | "COASTER";
export type PresetSize = "SMALL" | "MEDIUM" | "LARGE";
export type Difficulty = "EASY" | "HARD" | "EXPERT";

export const SHAPES: ReadonlyArray<{ shape: PresetShape; label: string }> = [
  { shape: "SQUARE", label: "Square" },
  { shape: "RECTANGLE", label: "Rectangle" },
  { shape: "COASTER", label: "Coaster" },
];

/** The sizes of each shape. The coaster has one size and no size value. */
export const SIZES: Record<PresetShape, ReadonlyArray<{ size: PresetSize | null; label: string }>> = {
  SQUARE: [
    { size: "SMALL", label: "Small · 142 × 142 mm" },
    { size: "MEDIUM", label: "Medium · 168 × 168 mm" },
    { size: "LARGE", label: "Large · 240 × 240 mm" },
  ],
  RECTANGLE: [
    { size: "MEDIUM", label: "Medium · 140 × 240 mm" },
    { size: "LARGE", label: "Large · 290 × 240 mm" },
  ],
  COASTER: [{ size: null, label: "Ø120 mm · set of 2" }],
};

export const DIFFICULTIES: ReadonlyArray<{ difficulty: Difficulty; label: string; hint: string }> = [
  { difficulty: "EASY", label: "Easy", hint: "Large pieces" },
  { difficulty: "HARD", label: "Hard", hint: "Medium pieces" },
  { difficulty: "EXPERT", label: "Expert", hint: "Small pieces" },
];

/** The coaster has only Expert. */
export function difficultiesFor(shape: PresetShape): Difficulty[] {
  return shape === "COASTER" ? ["EXPERT"] : ["EASY", "HARD", "EXPERT"];
}

/** A custom puzzle as the customer picks it. The API makes the generator input from it. */
export interface PuzzleChoice {
  shape: PresetShape;
  size: PresetSize | null;
  difficulty: Difficulty;
  seed: number;
}

export const DEFAULT_CHOICE: PuzzleChoice = {
  shape: "SQUARE",
  size: "LARGE",
  difficulty: "HARD",
  seed: 4242,
};

/** Seeds that the Shuffle button draws: 0 to 99,999,999 (the same range as the API). */
export const MAX_SEED = 99_999_999;

/** Raw generator parameters. Only the laser-operator endpoints (/api/ops/*) accept them. */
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
 * POST /api/puzzle/generate (body: a `PuzzleChoice`). No piece geometry: the picture is the
 * watermarked PNG `GET /api/puzzle/preview/{refId}.png`. The prices are fixed for each preset,
 * difficulty and material; they are for the whole item (`unitsPerItem` 2 is the coaster set).
 */
export interface GenerateResponse {
  shape: PresetShape;
  size: PresetSize | null;
  difficulty: Difficulty;
  seedUsed: number;
  widthMm: number;
  heightMm: number;
  pieceCount: number;
  unitsPerItem: number;
  /** Ref ID of the shown puzzle (26 characters). Only the API can read it. */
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

/** GET /api/ops/ref/{refId}: the puzzle of a ref ID (laser operator only). */
export interface OpsRef {
  refId: string;
  /** The QR link, `HTTPS://CRAFTEDBYK.COM/R/<id>`. */
  refUrl: string;
  material: Material;
  params: PuzzleParams;
}

/**
 * POST /api/ops/puzzle/geometry: the operator preview (no watermark on /ops). `refId` and `refUrl`
 * are null when the parameters are not a preset: then the laser file has no QR code.
 */
export interface OpsGeometry {
  refId: string | null;
  refUrl: string | null;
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
  /** 2 for the coaster set: cut the file two times for each item. */
  unitsPerItem: number;
  params: PuzzleParams;
  /** Null for a line that is not a preset. */
  refId: string | null;
  refUrl: string | null;
}

/** What the laser operator sees of an order (no email or postal address). */
export interface OpsOrder {
  orderRef: string;
  status: string;
  createdAt: string;
  customerName: string;
  items: OpsLine[];
}

/** GET /api/products: a catalog product with its preview ref ID. No generator parameters. */
export interface Product {
  id: number;
  slug: string;
  name: string;
  description: string;
  material: Material;
  priceCents: number;
  widthMm: number;
  heightMm: number;
  pieceCount: number;
  /** 2 for Twin Coasters (a set of 2 coasters with the same pattern). */
  unitsPerItem: number;
  /** The showcase picture. Each unit that a customer orders gets its own random seed. */
  refId: string;
}

/**
 * PUT /api/cart/items: a catalog product, or a custom puzzle with its material. No prices. For a
 * catalog product, `quantity` is the number of units to add: each unit is a new line with its own
 * random seed. For a custom puzzle, `quantity` is the quantity to set.
 */
export type CartItemRequest =
  | { productId: number; quantity: number }
  | { customPuzzle: PuzzleChoice; material: Material; quantity: number };

/** One line of the server cart (GET /api/cart). Prices are computed by the API on read. */
export interface CartLine {
  key: string;
  kind: "product" | "custom";
  productId: number | null;
  name: string;
  material: Material;
  quantity: number;
  unitPriceCents: number;
  /**
   * The preset choice with its seed (no generator parameters). A product line is one unit with its
   * own random seed.
   */
  customPuzzle: (PuzzleChoice & { nonDeterministic?: boolean }) | null;
  pieceCount: number | null;
  /** 2 for the coaster set. */
  unitsPerItem: number;
  /** The preview of this line's puzzle (`PuzzleImage`). */
  refId: string | null;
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

/** Defaults for old raw-parameter designer links, which only the /ops page still reads. */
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
