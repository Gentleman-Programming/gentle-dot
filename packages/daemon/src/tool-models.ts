import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** OpenRouter's public model list: no key needed. */
export const CATALOG_URL = "https://openrouter.ai/api/v1/models";
/** The list is asked again once it is older than this. */
export const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const CURRENT = "openrouter-tool-models.json";
const BACKUP = "openrouter-tool-models.bak.json";
const ASK_MS = 15_000;

interface Saved {
	at: number;
	models: string[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

function read(file: string): Saved | undefined {
	try {
		const raw = JSON.parse(readFileSync(file, "utf8")) as unknown;
		if (!isRecord(raw) || typeof raw.at !== "number" || !Array.isArray(raw.models)) return undefined;
		return { at: raw.at, models: raw.models.filter((id): id is string => typeof id === "string") };
	} catch {
		return undefined;
	}
}

/** Free (zero price) models that accept tools, from OpenRouter's catalog. */
function freeWithTools(catalog: unknown): string[] {
	const data = isRecord(catalog) && Array.isArray(catalog.data) ? catalog.data : [];
	return data.flatMap((raw) => {
		if (!isRecord(raw) || typeof raw.id !== "string" || !isRecord(raw.pricing)) return [];
		const free = Number(raw.pricing.prompt) === 0 && Number(raw.pricing.completion) === 0;
		const tools = Array.isArray(raw.supported_parameters) && raw.supported_parameters.includes("tools");
		return free && tools ? [raw.id] : [];
	});
}

/**
 * Which free OpenRouter models can use tools (L24): when the chat's model fails, Dot only moves on to
 * one of these, so the next model can still read the apps. Two files in Dot's data folder, the list
 * in use and the previous one as backup, renewed at most once a day.
 */
export class ToolModels {
	private readonly current: string;
	private readonly backup: string;
	private readonly dir: string;
	private readonly fetch: typeof globalThis.fetch;
	private readonly now: () => number;

	constructor(dir: string, options: { fetch?: typeof globalThis.fetch; now?: () => number } = {}) {
		this.dir = dir;
		this.current = join(dir, CURRENT);
		this.backup = join(dir, BACKUP);
		this.fetch = options.fetch ?? globalThis.fetch;
		this.now = options.now ?? Date.now;
	}

	/** "openrouter/<id>" keys, or undefined when there is no list yet (then nothing is filtered). */
	known(): Set<string> | undefined {
		const saved = read(this.current) ?? read(this.backup);
		return saved ? new Set(saved.models.map((id) => `openrouter/${id}`)) : undefined;
	}

	/** Asks OpenRouter when the list is missing or a day old. A failure keeps the files as they are. */
	async refresh(): Promise<void> {
		const saved = read(this.current);
		if (saved && this.now() - saved.at < MAX_AGE_MS) return;
		let models: string[];
		try {
			const res = await this.fetch(CATALOG_URL, { signal: AbortSignal.timeout(ASK_MS) });
			if (!res.ok) return;
			models = freeWithTools(await res.json());
		} catch {
			return;
		}
		if (models.length === 0) return;
		mkdirSync(this.dir, { recursive: true });
		const next = `${this.current}.tmp`;
		writeFileSync(next, JSON.stringify({ at: this.now(), models } satisfies Saved));
		// Only a good list becomes the backup: a broken file is replaced, never kept.
		if (saved && existsSync(this.current)) renameSync(this.current, this.backup);
		renameSync(next, this.current);
	}
}

/** Leaves out the OpenRouter models not on the list; other providers (subscriptions) pass. */
export function withTools<M extends { provider: string; id: string }>(
	models: M[],
	known: Set<string> | undefined,
): M[] {
	if (!known) return models;
	return models.filter((m) => m.provider !== "openrouter" || known.has(`${m.provider}/${m.id}`));
}
