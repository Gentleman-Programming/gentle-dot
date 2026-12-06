/**
 * The «llave común Nexo» lives in nexo-core's shared package `@nexo/secretos` (one copy for every Node
 * app; nexo-core `reglas/stack.md`, «Datos»). Re-exported here so Dot's modules keep their import.
 */
export {
	deleteSecret,
	KEY_NAME,
	keyPath,
	loadSecret,
	nexoRoot,
	type SecretPlace,
	saveSecret,
} from "@nexo/secretos";
