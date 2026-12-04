/**
 * Secrets (API keys, account tokens) encrypted inside `datos/secretos/` with the shared Nexo key:
 * the «llave común Nexo», the same format in every Nexo app (nexo-core `reglas/stack.md`, «Datos»).
 * A port of nexo-wave's `secretos.py`; `test/nexo-secrets.test.ts` opens a secret that one wrote.
 *
 * AES-256-GCM with a 32-byte random key in `<Nexo root>/datos/llave-nexo` (the app's own `datos/`
 * when there is no Nexo root), made once and exclusively. One file per secret,
 * `<data dir>/secretos/<name>.json`: `{"v":1,"alg":"AES-256-GCM","nonce":<base64, 12 bytes>,
 * "data":<base64 of ciphertext and tag>}`, with the secret's name as the associated data, so a file
 * cannot pass for another secret. It travels with the Nexo folder; whoever copies the whole folder,
 * key included, can read it (a master password protecting the key is for later, common to all apps).
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

export const KEY_NAME = "llave-nexo";
const ALG = "AES-256-GCM";
const TAG_BYTES = 16;

export interface SecretPlace {
	/** The app's own data dir (`datos/`). */
	dataDir: string;
	env?: NodeJS.ProcessEnv;
}

function isDir(path: string): boolean {
	try {
		return statSync(path).isDirectory();
	} catch {
		return false;
	}
}

/** `NEXO_HOME`, else the first folder from `start` up with `nexo.root` or with `datos/` and `proyectos/`. */
export function nexoRoot(start: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
	if (env.NEXO_HOME) return env.NEXO_HOME;
	let folder = resolve(start);
	for (;;) {
		if (
			existsSync(join(folder, "nexo.root")) ||
			(isDir(join(folder, "datos")) && isDir(join(folder, "proyectos")))
		)
			return folder;
		const parent = dirname(folder);
		if (parent === folder) return undefined;
		folder = parent;
	}
}

export function keyPath({ dataDir, env = process.env }: SecretPlace): string {
	const root = nexoRoot(dataDir, env);
	return join(root === undefined ? dataDir : join(root, "datos"), KEY_NAME);
}

function readKey(place: SecretPlace, create: boolean): Buffer | undefined {
	const path = keyPath(place);
	if (create && !existsSync(path)) {
		mkdirSync(dirname(path), { recursive: true });
		try {
			// Exclusive: two apps starting together never make two keys.
			writeFileSync(path, randomBytes(32), { flag: "wx" });
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
		}
	}
	try {
		const key = readFileSync(path);
		return key.length === 32 ? key : undefined;
	} catch {
		return undefined;
	}
}

function secretPath(name: string, dataDir: string): string {
	if (!/^[\p{L}\p{N}_-]+$/u.test(name)) throw new Error(`bad secret name ${JSON.stringify(name)}`);
	return join(dataDir, "secretos", `${name}.json`);
}

export function saveSecret(name: string, value: string, place: SecretPlace): void {
	const path = secretPath(name, place.dataDir);
	const key = readKey(place, true);
	if (!key) throw new Error(`the Nexo key at ${keyPath(place)} is unreadable or damaged`);
	const nonce = randomBytes(12);
	const cipher = createCipheriv("aes-256-gcm", key, nonce);
	cipher.setAAD(Buffer.from(name, "utf8"));
	const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final(), cipher.getAuthTag()]);
	const doc = { v: 1, alg: ALG, nonce: nonce.toString("base64"), data: data.toString("base64") };
	mkdirSync(dirname(path), { recursive: true });
	const tmp = `${path}.tmp`;
	writeFileSync(tmp, JSON.stringify(doc), "utf8");
	renameSync(tmp, path);
}

/** The secret, or undefined when there is none or it cannot be read (another Nexo's key, a damaged file). */
export function loadSecret(name: string, place: SecretPlace): string | undefined {
	const path = secretPath(name, place.dataDir);
	if (!existsSync(path)) return undefined;
	try {
		const key = readKey(place, false);
		const doc = JSON.parse(readFileSync(path, "utf8"));
		if (!key || doc.v !== 1 || doc.alg !== ALG) throw new Error("unknown format or no key");
		const nonce = Buffer.from(doc.nonce, "base64");
		const data = Buffer.from(doc.data, "base64");
		if (nonce.length !== 12 || data.length < TAG_BYTES) throw new Error("damaged");
		const decipher = createDecipheriv("aes-256-gcm", key, nonce);
		decipher.setAAD(Buffer.from(name, "utf8"));
		decipher.setAuthTag(data.subarray(data.length - TAG_BYTES));
		return Buffer.concat([
			decipher.update(data.subarray(0, data.length - TAG_BYTES)),
			decipher.final(),
		]).toString("utf8");
	} catch {
		console.error(`nexo-dot: the secret ${JSON.stringify(name)} cannot be read with this Nexo's key`);
		return undefined;
	}
}

export function deleteSecret(name: string, place: SecretPlace): boolean {
	const path = secretPath(name, place.dataDir);
	if (!existsSync(path)) return false;
	rmSync(path);
	return true;
}
