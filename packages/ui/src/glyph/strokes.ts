// Nexo Dot glyph: a terminal window with a `>_` prompt, drawn as neon strokes.
// Hand-written (Nexo World, by Jenpay); coordinates in a 1000 × 1000 source square.

/** A stroke of the glyph; `length` is in source pixels. */
export interface GlyphStroke {
	length: number;
	d: string;
}

/** The crop that holds the whole glyph, in source pixels. */
export const GLYPH_VIEWBOX = "160 240 680 520";

/** Every stroke, longest first. */
export const GLYPH_STROKES: readonly GlyphStroke[] = [
	// Window frame with rounded corners.
	{
		length: 2172,
		d: "M220 260L780 260Q820 260 820 300L820 700Q820 740 780 740L220 740Q180 740 180 700L180 300Q180 260 220 260",
	},
	// Title bar.
	{ length: 640, d: "M180 340L820 340" },
	// Prompt chevron `>`.
	{ length: 256, d: "M320 440L420 520L320 600" },
	// Cursor `_`.
	{ length: 140, d: "M470 600L610 600" },
];

/** Sparkles as [cx, cy, r]: the window's three title-bar dots and a few twinkles around it. */
export const GLYPH_SPARKLES: readonly (readonly [number, number, number])[] = [
	[230, 300, 10],
	[270, 300, 10],
	[310, 300, 10],
	[840, 230, 8],
	[150, 770, 6],
	[850, 770, 5],
];
