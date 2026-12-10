// A server of the user's own can be used in "Read only" with the read tools the user approved
// (Risk: security). The rule stays "the server says readOnlyHint AND the user's list names the tool".
// The list is saved per connector, covered by the connectors.json MAC, and only the app can set it.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isAppCommand, isPinCommand, parseClientMessage } from "@nexo-dot/protocol";
import { afterEach, describe, expect, it } from "vitest";
import {
	ConnectorManager,
	ConnectorStore,
	type CustomConnector,
	SET_ASIDE_NOTICE,
} from "../src/connectors.ts";
import { isReadOnlyCall, isReadOnlyTool } from "../src/extensions/approval-guard.ts";
import { MemorySecretSource } from "../src/secret-source.ts";
import { tempDir } from "./helpers.ts";

const FILES: CustomConnector = {
	name: "Files",
	description: "",
	origin: "Imported",
	server: { command: "npx", args: ["-y", "files-mcp"] },
	fields: [],
	oauth: false,
};

const stores: ConnectorStore[] = [];
afterEach(() => {
	for (const store of stores.splice(0)) store.close();
});

async function open(dataDir: string, secrets: MemorySecretSource) {
	const store = new ConnectorStore({ dataDir, agentHome: join(dataDir, "agent"), secrets, log: () => {} });
	stores.push(store);
	const notices: string[] = [];
	store.onSetAside = (notice) => notices.push(notice);
	await store.checkIntegrity();
	store.enforce(false);
	const manager = new ConnectorManager({ store });
	return { store, manager, notices };
}

async function withFiles(custom: CustomConnector = FILES) {
	const dataDir = tempDir();
	const secrets = new MemorySecretSource();
	const opened = await open(dataDir, secrets);
	opened.store.update((state) => {
		state.connectors.files = { enabled: true, mode: "read_only", custom };
	});
	return { dataDir, secrets, ...opened };
}

describe("the read-only rule is hint AND the user's list", () => {
	const list = ["read_file"];
	it("shows a tool only when the server says it reads and the list names it", () => {
		expect(isReadOnlyTool("read_file", true, list)).toBe(true);
		expect(isReadOnlyTool("read_file", undefined, list)).toBe(false);
		expect(isReadOnlyTool("read_file", false, list)).toBe(false);
		expect(isReadOnlyTool("list_dir", true, list)).toBe(false);
		expect(isReadOnlyTool("read_file", true, [])).toBe(false);
		expect(isReadOnlyCall("files", "mcp__files__read_file", true, list)).toBe(true);
		expect(isReadOnlyCall("files", "mcp__files__write_file", true, list)).toBe(false);
	});
});

describe("a custom connector's curated list", () => {
	it("is empty by default: read only exposes no tool, as before", async () => {
		const { store } = await withFiles();
		expect(store.proxyView("files")).toMatchObject({ mode: "read_only", readOnlyTools: [] });
		expect(store.policy().connectors?.files).toMatchObject({ readOnlyTools: [] });
	});

	it("is set by the user, and the proxy view and the guard's policy follow it", async () => {
		const { store, manager } = await withFiles();
		expect(manager.setReadOnlyTools("files", ["read_file", "list_dir"])).toBeUndefined();
		expect(store.proxyView("files")?.readOnlyTools).toEqual(["read_file", "list_dir"]);
		expect(store.policy().connectors?.files?.readOnlyTools).toEqual(["read_file", "list_dir"]);
		expect(manager.setReadOnlyTools("files", [])).toBeUndefined();
		expect(store.proxyView("files")?.readOnlyTools).toEqual([]);
	});

	it("keeps clean names only: no duplicates, no blanks, no non-strings", async () => {
		const { store, manager } = await withFiles();
		expect(manager.setReadOnlyTools("files", ["a", "a", "", "  ", "b"])).toBeUndefined();
		expect(store.proxyView("files")?.readOnlyTools).toEqual(["a", "b"]);
		expect(manager.setReadOnlyTools("files", [1, null] as never)).toBeUndefined();
		expect(store.proxyView("files")?.readOnlyTools).toEqual([]);
	});

	it("is refused for catalog connectors (their lists are curated in code) and unknown ones", async () => {
		const { store, manager } = await withFiles();
		store.update((state) => {
			state.connectors.notion = { enabled: true, mode: "read_only" };
		});
		expect(manager.setReadOnlyTools("notion", ["notion-fetch"])).toMatchObject({
			code: "connector_no_custom",
		});
		expect(manager.setReadOnlyTools("nope", ["x"])).toMatchObject({ code: "unknown_connector" });
		expect(manager.setReadOnlyTools("slack", ["x"])).toMatchObject({ code: "connector_not_added" });
	});

	it("survives a restart through the signed file", async () => {
		const { dataDir, secrets, manager, store } = await withFiles();
		manager.setReadOnlyTools("files", ["read_file"]);
		store.close();
		const again = await open(dataDir, secrets);
		expect(again.notices).toEqual([]);
		expect(again.store.proxyView("files")?.readOnlyTools).toEqual(["read_file"]);
	});

	it("is covered by the MAC: a list edited in the file while down is refused", async () => {
		const { dataDir, secrets, manager, store } = await withFiles();
		manager.setReadOnlyTools("files", ["read_file"]);
		store.close();
		const file = join(dataDir, "connectors.json");
		const record = JSON.parse(readFileSync(file, "utf8"));
		record.connectors.files.custom.readOnlyTools = ["read_file", "write_file"];
		writeFileSync(file, JSON.stringify(record));
		const again = await open(dataDir, secrets);
		expect(again.notices).toEqual([SET_ASIDE_NOTICE]);
		expect(again.store.state().connectors).toEqual({});
	});
});

describe("only the app can set the list", () => {
	const message = { type: "connector_read_tools", connectorId: "files", tools: ["read_file"] };
	it("is an app-only command that a web PIN may also confirm", () => {
		const parsed = parseClientMessage(JSON.stringify(message));
		expect(parsed).toEqual(message);
		if (!parsed) throw new Error("not parsed");
		expect(isAppCommand(parsed)).toBe(true);
		expect(isPinCommand(parsed)).toBe(true);
	});

	it("is rejected when malformed", () => {
		for (const bad of [
			{ ...message, tools: "read_file" },
			{ ...message, tools: [1] },
			{ ...message, tools: Array.from({ length: 501 }, (_, i) => `t${i}`) },
			{ ...message, tools: ["x".repeat(201)] },
			{ type: "connector_read_tools", tools: [] },
		])
			expect(parseClientMessage(JSON.stringify(bad)), JSON.stringify(bad)).toBeUndefined();
	});
});
