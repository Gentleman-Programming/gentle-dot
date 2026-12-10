import type { ServerPayload } from "@nexo-dot/protocol";
import { afterEach, describe, expect, it } from "vitest";
import { DotBridge } from "../src/bridge.ts";
import { caraDeEstado, type MascotaSink } from "../src/mascota.ts";
import type { AgentSupervisor } from "../src/supervisor.ts";
import { fakeSupervisor } from "./helpers.ts";

const supervisors: AgentSupervisor[] = [];
afterEach(async () => {
	await Promise.all(supervisors.splice(0).map((s) => s.stop()));
});

function setup() {
	const { supervisor, dataDir } = fakeSupervisor();
	supervisors.push(supervisor);
	const eventos: string[] = [];
	const mascota: MascotaSink = {
		aviso: (texto, cara) => eventos.push(`aviso:${cara ?? "-"}:${texto}`),
		cara: (cara) => eventos.push(`cara:${cara}`),
	};
	const bridge = new DotBridge(supervisor, {
		dataDir,
		log: () => {},
		mascota,
		features: { conversations: true },
	});
	bridge.attach({ send: (_: ServerPayload) => {} });
	return { supervisor, bridge, eventos };
}

describe("Dot to the Mascota (S6, T3)", () => {
	it("maps agent states to faces", () => {
		expect(caraDeEstado("idle")).toBe("contento");
		expect(caraDeEstado("thinking")).toBe("pensando");
		expect(caraDeEstado("working")).toBe("pensando");
		expect(caraDeEstado("needs_you")).toBe("sorpresa");
		expect(caraDeEstado("error")).toBe("neutro");
		expect(caraDeEstado("starting")).toBeUndefined();
		expect(caraDeEstado("restarting")).toBeUndefined();
	});

	it("sends the face when the agent state changes", async () => {
		const { supervisor, eventos } = setup();
		await supervisor.start();
		await supervisor.stop();
		expect(eventos).toEqual(["cara:contento", "cara:neutro"]);
	});

	it("sends warning and error toasts as notices, not info ones", () => {
		const { bridge, eventos } = setup();
		const b = bridge as unknown as { broadcast(p: ServerPayload): void };
		b.broadcast({ type: "toast", level: "info", message: "ok" });
		b.broadcast({ type: "toast", level: "warning", message: "Un conector se apartó" });
		b.broadcast({ type: "toast", level: "error", message: "Falló" });
		expect(eventos).toEqual(["aviso:sorpresa:Un conector se apartó", "aviso:neutro:Falló"]);
	});

	it("a failing Mascota never breaks Dot", async () => {
		const { supervisor, dataDir } = fakeSupervisor();
		supervisors.push(supervisor);
		const boom = () => {
			throw new Error("down");
		};
		const bridge = new DotBridge(supervisor, {
			dataDir,
			log: () => {},
			mascota: { aviso: boom, cara: boom },
		});
		bridge.attach({ send: () => {} });
		await expect(supervisor.start()).resolves.not.toThrow();
	});
});
