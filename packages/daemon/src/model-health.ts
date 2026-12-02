import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/** How long a model that did not answer is set aside. */
export const SET_ASIDE_MS = 6 * 60 * 60 * 1000;

interface Saved {
	failed: Record<string, string>;
	lastGood?: string;
}

/**
 * Which models failed to answer lately and which one answered last, kept in a file so a restart
 * does not walk the whole list again. Keys are "provider/id".
 */
export class ModelHealth {
	private readonly file: string;
	private readonly now: () => number;
	private saved: Saved = { failed: {} };

	constructor(file: string, now: () => number = Date.now) {
		this.file = file;
		this.now = now;
		try {
			if (existsSync(file)) {
				const raw = JSON.parse(readFileSync(file, "utf8")) as Partial<Saved>;
				this.saved = {
					failed: typeof raw.failed === "object" && raw.failed ? raw.failed : {},
					...(typeof raw.lastGood === "string" ? { lastGood: raw.lastGood } : {}),
				};
			}
		} catch {
			// A damaged file only loses the memory.
		}
	}

	get lastGood(): string | undefined {
		return this.saved.lastGood;
	}

	/** When the model failed, while it is still set aside. */
	failedAt(key: string): string | undefined {
		const at = this.saved.failed[key];
		if (!at) return undefined;
		return this.now() - Date.parse(at) < SET_ASIDE_MS ? at : undefined;
	}

	failed(key: string): void {
		this.saved.failed[key] = new Date(this.now()).toISOString();
		if (this.saved.lastGood === key) delete this.saved.lastGood;
		this.save();
	}

	answered(key: string): void {
		if (this.saved.lastGood === key && !this.saved.failed[key]) return;
		delete this.saved.failed[key];
		this.saved.lastGood = key;
		this.save();
	}

	/**
	 * The order to try models in after `current` failed: the one that answered last, then the
	 * others in list order from after `current`, and the ones set aside at the end.
	 */
	order<T extends { provider: string; id: string }>(models: T[], current?: string): T[] {
		const key = (m: T) => `${m.provider}/${m.id}`;
		const start = current ? models.findIndex((m) => key(m) === current) + 1 : 0;
		const rotated = [...models.slice(start), ...models.slice(0, start)];
		const good = rotated.filter((m) => key(m) === this.saved.lastGood);
		const fresh = rotated.filter((m) => key(m) !== this.saved.lastGood && !this.failedAt(key(m)));
		const aside = rotated.filter((m) => key(m) !== this.saved.lastGood && this.failedAt(key(m)));
		return [...good, ...fresh, ...aside];
	}

	private save(): void {
		try {
			mkdirSync(dirname(this.file), { recursive: true });
			writeFileSync(this.file, JSON.stringify(this.saved, null, 2));
		} catch {
			// Not being able to save only loses the memory.
		}
	}
}
