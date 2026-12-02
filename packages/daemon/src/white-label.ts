import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** Internal names that must never reach the user (docs/design.md §5). */
export const HIDDEN_NAMES: RegExp[] = [
	/gentle[ -]?shell/i,
	/el gentleman/i,
	/gentle[ -]?ai/i,
	/gentle[ -]?pi/i,
	/\bengram\b/i,
	/\bODD\b/,
	/organic driven development/i,
	/\/gentle:/i,
	/\bRDD\b/,
	/\bpi[ -]coding[ -]agent\b/i,
];

const REWRITES: [RegExp, string][] = [
	[/\/gentle:[\w:-]+/gi, ""],
	[/\bel gentleman\b/gi, "Nexo Dot"],
	[/\bgentle[ -]?(?:shell|ai|pi)\b/gi, "Nexo Dot"],
	[/\bpi[ -]coding[ -]agent\b/gi, "assistant"],
	[/\bPi (?:coding agent|agent|runtime|harness)\b/g, "assistant"],
	[/\borganic driven development\b/gi, "my workflow"],
	[/\bODD\b/g, "workflow"],
	[/\bengram\b/gi, "memory"],
	[/\breceipt-driven development\b/gi, "review"],
	[/\bRDD\b/g, "review"],
];

/** Rewrites internal names in harness-generated text shown to the user. */
export function presentText(text: string): string {
	let shown = text;
	for (const [pattern, replacement] of REWRITES) shown = shown.replace(pattern, replacement);
	return shown.replace(/ {2,}/g, " ").replace(/ +([.,;:!?])/g, "$1");
}

/** Informational notifications are harness chatter; warnings and errors still reach the user. */
export function shouldShowToast(level: "info" | "warning" | "error"): boolean {
	return level !== "info";
}

/** Internal slash commands are not part of the product. */
export function isBlockedInput(text: string): boolean {
	return /^\s*\/gentle:/i.test(text);
}

export const IDENTITY_SOURCE = new URL("./identity.md", import.meta.url);

/** Writes the identity prompt to `<dataDir>/identity.md` and returns the agent arguments that load it. */
export function identityArgs(dataDir: string): string[] {
	mkdirSync(dataDir, { recursive: true });
	const path = join(dataDir, "identity.md");
	writeFileSync(path, readFileSync(IDENTITY_SOURCE, "utf8") + userContext());
	return ["--append-system-prompt", path];
}

/**
 * Where the user is, from this machine's own settings (no network): the time zone, the locale,
 * and on Windows the region set in Settings. Without it the engine's persona assumed Buenos Aires.
 */
export function userContext(
	env: NodeJS.ProcessEnv = process.env,
	region: string | undefined = windowsRegion(),
): string {
	const { timeZone, locale } = Intl.DateTimeFormat().resolvedOptions();
	const lang = env.LANG?.split(".")[0]?.replace("_", "-");
	const country = region ?? locale.split("-")[1] ?? lang?.split("-")[1];
	const countryName = country ? new Intl.DisplayNames(["en"], { type: "region" }).of(country) : undefined;
	const lines = [
		"",
		"# The user's location",
		"",
		`- Time zone: ${timeZone}.`,
		`- System locale: ${locale}.`,
		...(countryName ? [`- Country (system region): ${countryName} (${country}).`] : []),
		"- This is where the user is: use it for weather, time, dates, units, and anything local, and never use another place unless the user asks. For a city-level answer, use a city saved in memory or the main city of the time zone, and say which one you used so the user can correct it; save a correction to memory.",
		"",
	];
	return lines.join("\n");
}

/** The two-letter region set in Windows Settings, or undefined elsewhere or when unreadable. */
function windowsRegion(): string | undefined {
	if (process.platform !== "win32") return undefined;
	try {
		const out = execFileSync("reg", ["query", "HKCU\\Control Panel\\International\\Geo", "/v", "Name"], {
			encoding: "utf8",
			windowsHide: true,
			timeout: 3000,
		});
		return /Name\s+REG_SZ\s+([A-Z]{2})\b/.exec(out)?.[1];
	} catch {
		return undefined;
	}
}
