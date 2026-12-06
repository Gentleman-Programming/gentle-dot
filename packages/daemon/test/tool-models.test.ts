import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MAX_AGE_MS, ToolModels, withTools } from "../src/tool-models.ts";
import { tempDir } from "./helpers.ts";

const catalog = (ids: string[]) => ({
	data: [
		...ids.map((id) => ({ id, pricing: { prompt: "0", completion: "0" }, supported_parameters: ["tools"] })),
		{ id: "free/no-tools", pricing: { prompt: "0", completion: "0" }, supported_parameters: ["temperature"] },
		{
			id: "paid/tools",
			pricing: { prompt: "0.000001", completion: "0.000002" },
			supported_parameters: ["tools"],
		},
	],
});

const fetchOf = (body: unknown, calls: string[] = []) =>
	(async (url: string) => {
		calls.push(url);
		return new Response(JSON.stringify(body), { status: 200 });
	}) as unknown as typeof fetch;

describe("free OpenRouter models that use tools", () => {
	it("keeps only the free models that accept tools", async () => {
		const dir = tempDir();
		const list = new ToolModels(dir, { fetch: fetchOf(catalog(["a/one:free", "b/two:free"])) });
		await list.refresh();
		expect([...(list.known() ?? [])].sort()).toEqual(["openrouter/a/one:free", "openrouter/b/two:free"]);
	});

	it("keeps two files only: the current list and the previous one as backup", async () => {
		const dir = tempDir();
		let now = 0;
		const first = new ToolModels(dir, { fetch: fetchOf(catalog(["a/one:free"])), now: () => now });
		await first.refresh();
		now += MAX_AGE_MS + 1;
		const second = new ToolModels(dir, { fetch: fetchOf(catalog(["b/two:free"])), now: () => now });
		await second.refresh();
		now += MAX_AGE_MS + 1;
		const third = new ToolModels(dir, { fetch: fetchOf(catalog(["c/three:free"])), now: () => now });
		await third.refresh();
		const current = JSON.parse(readFileSync(join(dir, "openrouter-tool-models.json"), "utf8"));
		const backup = JSON.parse(readFileSync(join(dir, "openrouter-tool-models.bak.json"), "utf8"));
		expect(current.models).toEqual(["c/three:free"]);
		expect(backup.models).toEqual(["b/two:free"]);
	});

	it("does not ask again while the list is less than a day old", async () => {
		const dir = tempDir();
		const calls: string[] = [];
		let now = 0;
		await new ToolModels(dir, { fetch: fetchOf(catalog(["a/one:free"]), calls), now: () => now }).refresh();
		now += MAX_AGE_MS - 1;
		await new ToolModels(dir, { fetch: fetchOf(catalog(["b/two:free"]), calls), now: () => now }).refresh();
		expect(calls).toHaveLength(1);
	});

	it("uses the backup when the current file is broken, and keeps the files when OpenRouter fails", async () => {
		const dir = tempDir();
		let now = 0;
		await new ToolModels(dir, { fetch: fetchOf(catalog(["a/one:free"])), now: () => now }).refresh();
		now += MAX_AGE_MS + 1;
		await new ToolModels(dir, { fetch: fetchOf(catalog(["b/two:free"])), now: () => now }).refresh();
		writeFileSync(join(dir, "openrouter-tool-models.json"), "{broken");
		const down = (async () => {
			throw new TypeError("fetch failed");
		}) as unknown as typeof fetch;
		const list = new ToolModels(dir, { fetch: down, now: () => now + MAX_AGE_MS + 1 });
		await list.refresh();
		expect([...(list.known() ?? [])]).toEqual(["openrouter/a/one:free"]);
		expect(existsSync(join(dir, "openrouter-tool-models.bak.json"))).toBe(true);
	});

	it("knows nothing before the first list, so nothing is filtered", () => {
		expect(new ToolModels(tempDir(), { fetch: fetchOf(catalog([])) }).known()).toBeUndefined();
	});
});

describe("withTools", () => {
	const models = [
		{ provider: "openrouter", id: "a/one:free" },
		{ provider: "openrouter", id: "x/silent:free" },
		{ provider: "github-copilot", id: "gpt" },
	];

	it("leaves out OpenRouter models that do not use tools, keeping other providers", () => {
		expect(withTools(models, new Set(["openrouter/a/one:free"]))).toEqual([models[0], models[2]]);
	});

	it("filters nothing when the list is unknown", () => {
		expect(withTools(models, undefined)).toEqual(models);
	});
});
