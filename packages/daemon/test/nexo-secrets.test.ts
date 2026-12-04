import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { deleteSecret, keyPath, loadSecret, nexoRoot, saveSecret } from "../src/nexo-secrets.ts";
import { tempDir } from "./helpers.ts";

/** A Nexo folder: `<root>/datos` (the shared key) and `<root>/proyectos/dot/datos` (the app's own). */
function nexo() {
	const root = tempDir();
	mkdirSync(join(root, "datos"), { recursive: true });
	const dataDir = join(root, "proyectos", "dot", "datos");
	mkdirSync(dataDir, { recursive: true });
	return { root, dataDir, env: {} as NodeJS.ProcessEnv };
}

describe("llave común Nexo", () => {
	it("opens a secret written by nexo-wave's Python secretos.py", () => {
		const { root, dataDir, env } = nexo();
		writeFileSync(join(root, "datos", "llave-nexo"), Buffer.from(Array.from({ length: 32 }, (_, i) => i)));
		mkdirSync(join(dataDir, "secretos"));
		// AESGCM(bytes(range(32))).encrypt(bytes(range(100, 112)), "sk-prueba-ñ", b"openrouter"), from Python.
		writeFileSync(
			join(dataDir, "secretos", "openrouter.json"),
			'{"v": 1, "alg": "AES-256-GCM", "nonce": "ZGVmZ2hpamtsbW5v", "data": "O3DzFgucM/xfT5xZkvUJhUJbDfc4LLItFRmABg=="}',
		);
		expect(loadSecret("openrouter", { dataDir, env })).toBe("sk-prueba-ñ");
		// The name is the associated data: the same file under another name does not open.
		writeFileSync(
			join(dataDir, "secretos", "otro.json"),
			readFileSync(join(dataDir, "secretos", "openrouter.json")),
		);
		expect(loadSecret("otro", { dataDir, env })).toBeUndefined();
	});

	it("saves, loads and deletes, making the key once in the shared datos", () => {
		const { root, dataDir, env } = nexo();
		expect(keyPath({ dataDir, env })).toBe(join(root, "datos", "llave-nexo"));
		saveSecret("cuenta-1", "token secreto", { dataDir, env });
		const key = readFileSync(join(root, "datos", "llave-nexo"));
		expect(key.length).toBe(32);
		const doc = JSON.parse(readFileSync(join(dataDir, "secretos", "cuenta-1.json"), "utf8"));
		expect(doc).toMatchObject({ v: 1, alg: "AES-256-GCM" });
		expect(JSON.stringify(doc)).not.toContain("token secreto");
		expect(loadSecret("cuenta-1", { dataDir, env })).toBe("token secreto");
		saveSecret("cuenta-2", "otro", { dataDir, env });
		expect(readFileSync(join(root, "datos", "llave-nexo"))).toEqual(key);
		expect(deleteSecret("cuenta-1", { dataDir, env })).toBe(true);
		expect(loadSecret("cuenta-1", { dataDir, env })).toBeUndefined();
	});

	it("does not open a secret with another Nexo's key", () => {
		const { root, dataDir, env } = nexo();
		saveSecret("x", "v", { dataDir, env });
		writeFileSync(join(root, "datos", "llave-nexo"), Buffer.alloc(32, 7));
		expect(loadSecret("x", { dataDir, env })).toBeUndefined();
	});

	it("finds the root by NEXO_HOME, nexo.root, or datos + proyectos, else uses the app's datos", () => {
		const { root, dataDir } = nexo();
		expect(nexoRoot(dataDir, {})).toBe(root);
		expect(nexoRoot(dataDir, { NEXO_HOME: "/otra" })).toBe("/otra");
		const lone = join(tempDir(), "app", "datos");
		mkdirSync(lone, { recursive: true });
		expect(nexoRoot(lone, {})).toBeUndefined();
		expect(keyPath({ dataDir: lone, env: {} })).toBe(join(lone, "llave-nexo"));
		writeFileSync(join(lone, "..", "nexo.root"), "");
		expect(nexoRoot(lone, {})).toBe(join(lone, ".."));
	});

	it("refuses names that are not plain", () => {
		const { dataDir, env } = nexo();
		expect(() => saveSecret("../x", "v", { dataDir, env })).toThrow();
	});
});
