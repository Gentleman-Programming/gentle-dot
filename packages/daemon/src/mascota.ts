import { avisar, type Cara, cambiarCara } from "@nexo/mascota-cliente";
import type { AgentState } from "@nexo-dot/protocol";

/** Where Dot sends what the Mascota shows. Both calls are fire-and-forget and never throw. */
export interface MascotaSink {
	aviso(texto: string, cara?: Cara): void;
	cara(cara: Cara): void;
}

/** The Mascota is Dot's face: idle is happy, working is thinking. Transient states keep the last face. */
export function caraDeEstado(state: AgentState): Cara | undefined {
	switch (state) {
		case "idle":
			return "contento";
		case "thinking":
		case "working":
			return "pensando";
		case "needs_you":
			return "sorpresa";
		case "error":
			return "neutro";
		default:
			return undefined;
	}
}

/** Talks to the real Mascota over 127.0.0.1 (port in `<Nexo root>/datos/mascota-puerto.json`). Silent if it is not running. */
export function mascotaReal(): MascotaSink {
	return {
		aviso: (texto, cara) =>
			void avisar({ texto: texto.slice(0, 240), ...(cara ? { cara } : {}) }).catch(() => {}),
		cara: (cara) => void cambiarCara(cara).catch(() => {}),
	};
}
