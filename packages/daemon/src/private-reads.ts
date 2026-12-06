import type { Registro } from "@nexo/apps";
import { SUBSCRIPTION_PROVIDERS } from "./apps-service.ts";

/** Shown to the model, which tells the user what to do. */
export const PRIVATE_REFUSAL =
	"This reading can hold paths, keys or code, so Nexo Dot only gives it to a model of the user's own " +
	"account (a subscription such as GitHub Copilot), never to a free one. Nothing was read. Tell the user " +
	"to switch the chat to a model of their account and ask again.";

/**
 * L26: in the chat, an app's private readings (`privada` in apps.json, Hydra's error, diff and log) only
 * reach a model of a subscription the user signed in to. Returns the refusal, or undefined to let it run.
 */
export async function privateReadRefusal(options: {
	registro: () => Registro;
	connectorId: string;
	tool: string;
	args: Record<string, unknown>;
	/** The provider of the chat's current model. */
	provider: () => string | undefined | Promise<string | undefined>;
}): Promise<string | undefined> {
	if (options.connectorId !== "nexo-apps" || options.tool !== "inspect_app") return undefined;
	let privada: boolean;
	try {
		const app = options.registro().apps.find((a) => a.id === options.args.id);
		const tool = app?.inspeccion?.herramientas.find((h) => h.id === options.args.herramienta);
		privada = tool?.privada === true;
	} catch {
		// Without the registry it cannot be told apart: refuse rather than let private data through.
		privada = true;
	}
	if (!privada) return undefined;
	const provider = await options.provider();
	return provider && SUBSCRIPTION_PROVIDERS.has(provider) ? undefined : PRIVATE_REFUSAL;
}
