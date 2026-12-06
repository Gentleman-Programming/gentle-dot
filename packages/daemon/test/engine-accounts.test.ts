import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cargarClave, guardarClave, loadSecret } from "@nexo/secretos";
import { describe, expect, it } from "vitest";
import { ACCOUNTS_SECRET, openEngineAccounts } from "../src/engine-accounts.ts";
import { tempDir } from "./helpers.ts";

function place() {
	const dataDir = tempDir();
	const agentHome = join(dataDir, "agent");
	mkdirSync(agentHome);
	return { dataDir, agentHome, env: { NEXO_HOME: dataDir } as NodeJS.ProcessEnv };
}

describe("the engine's accounts (auth.json) under the shared Nexo key", () => {
	it("seals a plain auth.json and removes it when the daemon stops", () => {
		const p = place();
		writeFileSync(join(p.agentHome, "auth.json"), '{"openrouter":{"key":"sk-1"}}');
		const accounts = openEngineAccounts(p);
		// While running, the engine reads the plain file, and the sealed copy already exists.
		expect(readFileSync(join(p.agentHome, "auth.json"), "utf8")).toBe('{"openrouter":{"key":"sk-1"}}');
		expect(loadSecret(ACCOUNTS_SECRET, p)).toBe('{"openrouter":{"key":"sk-1"}}');
		// A sign-in while running is what gets sealed at the stop.
		writeFileSync(join(p.agentHome, "auth.json"), '{"openrouter":{"key":"sk-2"}}');
		accounts.close();
		expect(existsSync(join(p.agentHome, "auth.json"))).toBe(false);
		expect(loadSecret(ACCOUNTS_SECRET, p)).toBe('{"openrouter":{"key":"sk-2"}}');
		expect(readFileSync(join(p.dataDir, "secretos", `${ACCOUNTS_SECRET}.json`), "utf8")).not.toContain(
			"sk-2",
		);
	});

	it("opens the sealed accounts for the engine at the next start", () => {
		const p = place();
		writeFileSync(join(p.agentHome, "auth.json"), '{"a":1}');
		openEngineAccounts(p).close();
		openEngineAccounts(p);
		expect(readFileSync(join(p.agentHome, "auth.json"), "utf8")).toBe('{"a":1}');
	});

	it("after a crash, the plain file left behind is the newest and wins", () => {
		const p = place();
		writeFileSync(join(p.agentHome, "auth.json"), '{"a":1}');
		openEngineAccounts(p); // no close: the daemon was killed
		writeFileSync(join(p.agentHome, "auth.json"), '{"a":2}');
		openEngineAccounts(p).close();
		expect(loadSecret(ACCOUNTS_SECRET, p)).toBe('{"a":2}');
	});

	it("an empty auth.json the stopping engine writes after the first seal never replaces the accounts", () => {
		const p = place();
		writeFileSync(join(p.agentHome, "auth.json"), '{"a":1}');
		const accounts = openEngineAccounts(p);
		accounts.close(); // at the start of the shutdown
		writeFileSync(join(p.agentHome, "auth.json"), "{}"); // the engine, still stopping
		accounts.close(); // after the engine stopped
		expect(loadSecret(ACCOUNTS_SECRET, p)).toBe('{"a":1}');
		expect(existsSync(join(p.agentHome, "auth.json"))).toBe(false);
		// A real sign-in written meanwhile is kept.
		writeFileSync(join(p.agentHome, "auth.json"), '{"b":2}');
		accounts.close();
		expect(loadSecret(ACCOUNTS_SECRET, p)).toBe('{"b":2}');
	});

	it("does nothing without accounts, and keeps the plain file when the seal cannot be read", () => {
		const p = place();
		openEngineAccounts(p).close();
		expect(existsSync(join(p.agentHome, "auth.json"))).toBe(false);
		// Another Nexo's key: the sealed accounts stay, untouched, and nothing is deleted.
		writeFileSync(join(p.agentHome, "auth.json"), '{"a":1}');
		openEngineAccounts(p).close();
		writeFileSync(join(p.dataDir, "datos", "llave-nexo"), Buffer.alloc(32, 9));
		const sealed = readFileSync(join(p.dataDir, "secretos", `${ACCOUNTS_SECRET}.json`), "utf8");
		openEngineAccounts(p).close();
		expect(readFileSync(join(p.dataDir, "secretos", `${ACCOUNTS_SECRET}.json`), "utf8")).toBe(sealed);
	});
});

describe("the engine's provider keys follow the shared Nexo keyring (@nexo/secretos)", () => {
	const auth = (p: { agentHome: string }) => JSON.parse(readFileSync(join(p.agentHome, "auth.json"), "utf8"));

	it("gives the engine the shared key, over the one it had", () => {
		const p = place();
		guardarClave(p.dataDir, "openrouter", "comun", p.env);
		writeFileSync(
			join(p.agentHome, "auth.json"),
			'{"openrouter":{"type":"api_key","key":"vieja"},"x":{"type":"oauth"}}',
		);
		openEngineAccounts(p);
		expect(auth(p)).toEqual({ openrouter: { type: "api_key", key: "comun" }, x: { type: "oauth" } });
	});

	it("writes auth.json for the engine when only the keyring has a key", () => {
		const p = place();
		guardarClave(p.dataDir, "groq", "gk", p.env);
		openEngineAccounts(p);
		expect(auth(p)).toEqual({ groq: { type: "api_key", key: "gk" } });
	});

	it("moves Dot's own key to the keyring when the keyring has none", () => {
		const p = place();
		writeFileSync(join(p.agentHome, "auth.json"), '{"openrouter":{"type":"api_key","key":"de-dot"}}');
		openEngineAccounts(p);
		expect(cargarClave(p.dataDir, "openrouter", p.env)).toBe("de-dot");
	});

	it("a key changed in Dot while running becomes the shared one at the stop", () => {
		const p = place();
		guardarClave(p.dataDir, "openrouter", "comun", p.env);
		const accounts = openEngineAccounts(p);
		writeFileSync(join(p.agentHome, "auth.json"), '{"openrouter":{"type":"api_key","key":"nueva"}}');
		accounts.close();
		expect(cargarClave(p.dataDir, "openrouter", p.env)).toBe("nueva");
	});
});
