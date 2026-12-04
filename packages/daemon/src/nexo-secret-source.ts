/**
 * Connector secrets on the Windows desktop, kept with the shared Nexo key (`nexo-secrets.ts`,
 * nexo-core `reglas/stack.md` «Datos») inside Dot's own `datos/secretos/`, so they travel with the
 * Nexo folder instead of staying in a per-user Windows store (DPAPI in `%LOCALAPPDATA%`).
 *
 * Each secret is one common-format file, `conector-<id in base64url>.json`: the ids the app's store
 * accepts (`A-Za-z0-9._:@/-`) do not all fit a secret name, and base64url only uses letters, digits,
 * `-` and `_`, so the name round-trips and stays a valid one.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { deleteSecret, loadSecret, type SecretPlace, saveSecret } from "./nexo-secrets.ts";
import type { SecretSource } from "./secret-source.ts";

const PREFIX = "conector-";
const ID = /^[A-Za-z0-9._:@/-]{1,200}$/;

export class NexoSecretSource implements SecretSource {
	readonly available = true;
	private readonly place: SecretPlace;

	constructor(place: SecretPlace) {
		this.place = place;
	}

	/** The secret's file name (without `.json`) for an id. */
	nameOf(id: string): string {
		if (!ID.test(id)) throw new Error("That secret id is not valid.");
		return PREFIX + Buffer.from(id, "utf8").toString("base64url");
	}

	async get(id: string): Promise<string | undefined> {
		return loadSecret(this.nameOf(id), this.place);
	}

	async put(id: string, secret: string): Promise<void> {
		saveSecret(this.nameOf(id), secret, this.place);
	}

	async delete(id: string): Promise<boolean> {
		return deleteSecret(this.nameOf(id), this.place);
	}

	async list(): Promise<string[]> {
		let files: string[];
		try {
			files = readdirSync(join(this.place.dataDir, "secretos"));
		} catch {
			return [];
		}
		return files
			.filter((file) => file.startsWith(PREFIX) && file.endsWith(".json"))
			.map((file) => Buffer.from(file.slice(PREFIX.length, -".json".length), "base64url").toString("utf8"))
			.filter((id) => ID.test(id))
			.sort();
	}
}
