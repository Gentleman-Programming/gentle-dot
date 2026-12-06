import type { Registro } from "@nexo/apps";
import { describe, expect, it } from "vitest";
import { PRIVATE_REFUSAL, privateReadRefusal } from "../src/private-reads.ts";

const registro = {
	version: 1,
	raicesPermitidas: {},
	apps: [
		{
			id: "hydra",
			nombre: "Nexo Hydra",
			descripcion: "",
			estado: "disponible",
			inspeccion: {
				puerto: 4327,
				herramientas: [
					{ id: "ultimo_error", descripcion: "", privada: true },
					{ id: "abierta", descripcion: "" },
				],
			},
		},
	],
} as unknown as Registro;

const ask = (
	provider: string | undefined,
	args: Record<string, unknown>,
	tool = "inspect_app",
	id = "nexo-apps",
) => privateReadRefusal({ registro: () => registro, connectorId: id, tool, args, provider: () => provider });

describe("private app data in the chat (L26)", () => {
	it("refuses a private reading when the chat's model is not of the user's own account", async () => {
		expect(await ask("openrouter", { id: "hydra", herramienta: "ultimo_error" })).toBe(PRIVATE_REFUSAL);
		expect(await ask(undefined, { id: "hydra", herramienta: "ultimo_error" })).toBe(PRIVATE_REFUSAL);
	});

	it("lets a subscription model read it", async () => {
		expect(await ask("github-copilot", { id: "hydra", herramienta: "ultimo_error" })).toBeUndefined();
	});

	it("does not stop readings that are not private, nor other tools and connectors", async () => {
		expect(await ask("openrouter", { id: "hydra", herramienta: "abierta" })).toBeUndefined();
		expect(await ask("openrouter", { id: "hydra" }, "list_apps")).toBeUndefined();
		expect(
			await ask("openrouter", { id: "hydra", herramienta: "ultimo_error" }, "inspect_app", "notion"),
		).toBeUndefined();
	});

	it("refuses when the registry cannot be read, rather than letting private data through", async () => {
		const broken = await privateReadRefusal({
			registro: () => {
				throw new Error("no registry");
			},
			connectorId: "nexo-apps",
			tool: "inspect_app",
			args: { id: "hydra", herramienta: "ultimo_error" },
			provider: () => "openrouter",
		});
		expect(broken).toBe(PRIVATE_REFUSAL);
	});
});
