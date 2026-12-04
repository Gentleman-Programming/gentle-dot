import { invoke, isTauri } from "@tauri-apps/api/core";

/**
 * How opaque the desktop panel's glass is (Nexo World rule 9), as a percent. The OS blurs the
 * desktop behind the window; this sets how much of the background tint covers it. At 0 the
 * blur goes too, so the panel is fully clear. Kept in this window's storage.
 */
const KEY = "nexo-dot-window-opacity";

export const OPACITY_MIN = 0;
export const OPACITY_MAX = 100;
export const OPACITY_DEFAULT = 45;

export function windowOpacity(): number {
	try {
		const stored = localStorage.getItem(KEY);
		const value = stored === null ? Number.NaN : Number(stored);
		return Number.isFinite(value) && value >= OPACITY_MIN && value <= OPACITY_MAX ? value : OPACITY_DEFAULT;
	} catch {
		return OPACITY_DEFAULT;
	}
}

let clearNow = false;

/** Paints the glass at `percent`: the window tint at that strength, panels a bit lighter. */
export function applyWindowOpacity(percent: number): void {
	const style = document.documentElement.style;
	style.setProperty("--nexo-glass-window", `color-mix(in srgb, var(--nexo-bg) ${percent}%, transparent)`);
	style.setProperty(
		"--nexo-glass-panel",
		`color-mix(in srgb, var(--nexo-surface) ${Math.round(percent * 0.7)}%, transparent)`,
	);
	style.setProperty("--nexo-glass-blur", percent === 0 ? "0px" : "24px");
	const clear = percent === 0;
	if (clear !== clearNow && isTauri() && document.documentElement.dataset.surface === "panel") {
		clearNow = clear;
		invoke("set_panel_clear", { clear }).catch(() => {
			clearNow = !clear;
		});
	}
}

export function setWindowOpacity(percent: number): void {
	applyWindowOpacity(percent);
	try {
		localStorage.setItem(KEY, String(percent));
	} catch {
		// Private browsing: the choice lasts for this window only.
	}
}
