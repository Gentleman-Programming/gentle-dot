/**
 * The engine's accounts (`<agent home>/auth.json`: model API keys and sign-ins) kept sealed with
 * the shared Nexo key (`nexo-secrets.ts`, nexo-core `reglas/stack.md` «Datos») while Dot is closed.
 *
 * The engine only reads a plain `auth.json`, so the daemon opens it before the engine starts and
 * seals it again when it stops, removing the plain file. It is sealed at the start too, so a crash
 * never leaves the newest accounts only in plain text without a sealed copy; and a plain file found
 * at the start (a crash, or the first run) is always the newest, so it wins over the seal.
 * Nothing is ever deleted unless the sealed copy was written and read back identical.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadSecret, type SecretPlace, saveSecret } from "./nexo-secrets.ts";

export const ACCOUNTS_SECRET = "motor-auth";

export interface EngineAccountsPlace extends SecretPlace {
	agentHome: string;
}

export interface EngineAccounts {
	/** Seals the accounts and removes the plain file; call after the engine has stopped. */
	close(): void;
}

function seal(text: string, place: SecretPlace): boolean {
	try {
		saveSecret(ACCOUNTS_SECRET, text, place);
		return loadSecret(ACCOUNTS_SECRET, place) === text;
	} catch (error) {
		console.error(`nexo-dot: the engine's accounts could not be sealed: ${error}`);
		return false;
	}
}

export function openEngineAccounts(
	place: EngineAccountsPlace,
	log: (line: string) => void = () => {},
): EngineAccounts {
	const file = join(place.agentHome, "auth.json");
	if (existsSync(file)) {
		if (seal(readFileSync(file, "utf8"), place)) log("engine accounts sealed with the Nexo key");
	} else {
		const text = loadSecret(ACCOUNTS_SECRET, place);
		if (text !== undefined) writeFileSync(file, text, { encoding: "utf8", mode: 0o600 });
	}
	let closedOnce = false;
	return {
		close() {
			if (!existsSync(file)) return;
			const text = readFileSync(file, "utf8");
			// Once sealed, an empty file is the engine recreating a missing auth.json while it stops,
			// not the user signing out: drop it and keep the accounts already sealed.
			if (closedOnce && isEmptyAccounts(text)) rmSync(file, { force: true });
			else if (seal(text, place)) rmSync(file, { force: true });
			closedOnce = true;
		},
	};
}

function isEmptyAccounts(text: string): boolean {
	try {
		const value = JSON.parse(text);
		return typeof value === "object" && value !== null && Object.keys(value).length === 0;
	} catch {
		return text.trim() === "";
	}
}
