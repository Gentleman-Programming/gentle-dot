import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NexoSecretSource } from "../src/nexo-secret-source.ts";
import { loadSecret } from "../src/nexo-secrets.ts";
import { tempDir } from "./helpers.ts";

describe("connector secrets under the shared Nexo key", () => {
	it("stores, lists, reads and deletes ids the app's store accepts, one common-format file each", async () => {
		const dataDir = tempDir();
		const place = { dataDir, env: { NEXO_HOME: dataDir } as NodeJS.ProcessEnv };
		const source = new NexoSecretSource(place);
		expect(source.available).toBe(true);
		expect(await source.list()).toEqual([]);
		await source.put("connector:notion/oauth@v1", "tok-1");
		await source.put("integrity-key", "k");
		expect((await source.list()).sort()).toEqual(["connector:notion/oauth@v1", "integrity-key"]);
		expect(await source.get("connector:notion/oauth@v1")).toBe("tok-1");
		expect(await source.get("missing")).toBeUndefined();
		const files = readdirSync(join(dataDir, "secretos"));
		expect(files).toHaveLength(2);
		for (const file of files)
			expect(readFileSync(join(dataDir, "secretos", file), "utf8")).not.toContain("tok-1");
		// The common format: any Nexo app can open it by its file name.
		const name =
			files.find((f) => f !== `${source.nameOf("integrity-key")}.json`)?.replace(/\.json$/, "") ?? "";
		expect(loadSecret(name, place)).toBe("tok-1");
		expect(await source.delete("connector:notion/oauth@v1")).toBe(true);
		expect(await source.delete("connector:notion/oauth@v1")).toBe(false);
		expect(await source.list()).toEqual(["integrity-key"]);
	});

	it("refuses ids the app's store would refuse", async () => {
		const dataDir = tempDir();
		const source = new NexoSecretSource({ dataDir, env: { NEXO_HOME: dataDir } });
		await expect(source.put("bad id", "x")).rejects.toThrow();
	});
});
