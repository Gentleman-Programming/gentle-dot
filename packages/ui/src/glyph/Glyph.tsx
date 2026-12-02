import type { CSSProperties } from "react";
import { GLYPH_SPARKLES, GLYPH_STROKES } from "./strokes.ts";

/** How the Nexo Dot glyph looks in each agent state. */
export type GlyphMood = "idle" | "thinking" | "working" | "needs" | "restarting" | "offline" | "control";

/**
 * The square crop that frames the glyph in the Dot's circle: centered on the
 * glyph (center 500, 500; its farthest point is 442 source px away) with a
 * small gap to the rim.
 */
export const GLYPH_DISC_VIEWBOX = "40 40 920 920";

/** Strokes that carry the traveling light: all of them, the glyph is simple. */
export const DOT_LIGHT_STROKES = GLYPH_STROKES.length;

const outline = GLYPH_STROKES.map(({ d }) => <path key={d} d={d} />);

const lights = GLYPH_STROKES.slice(0, DOT_LIGHT_STROKES).map(({ d, length }, i) => {
	// Longer strokes take longer to travel, so the light moves at a similar speed everywhere.
	const duration = Math.min(4.2, Math.max(1.1, length / 120)).toFixed(2);
	const style = { "--i": i, "--d": `${duration}s` } as CSSProperties;
	return <path key={d} d={d} pathLength={1} style={style} />;
});

const sparkles = GLYPH_SPARKLES.map(([cx, cy, r], i) => (
	<circle key={`${cx},${cy}`} cx={cx} cy={cy} r={r} style={{ "--i": i } as CSSProperties} />
));

/**
 * The neon Nexo Dot glyph: a glowing outline, a light layer, and sparkles, stacked as
 * three inline SVGs. Each layer is its own SVG root because WebKit (the macOS
 * webview) ignores CSS filters on elements inside an SVG, so the glow must
 * sit on an outer `<svg>` box.
 */
export function Glyph({ mood }: { mood: GlyphMood }) {
	return (
		<span className={`glyph glyph-${mood}`} aria-hidden="true">
			<svg className="glyph-base" viewBox={GLYPH_DISC_VIEWBOX} aria-hidden="true" focusable="false">
				{outline}
			</svg>
			<svg className="glyph-light" viewBox={GLYPH_DISC_VIEWBOX} aria-hidden="true" focusable="false">
				{lights}
			</svg>
			<svg className="glyph-sparkles" viewBox={GLYPH_DISC_VIEWBOX} aria-hidden="true" focusable="false">
				{sparkles}
			</svg>
		</span>
	);
}
