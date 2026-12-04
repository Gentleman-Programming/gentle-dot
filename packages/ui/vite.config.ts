import { existsSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Tokens comunes de Nexo World: nexo-core está junto a nexo-dot en proyectos/.
const diseno = fileURLToPath(new URL("../../../nexo-core/diseno/", import.meta.url));
if (!existsSync(`${diseno}tokens.css`))
	throw new Error(`No encuentro ${diseno}tokens.css: nexo-core debe estar junto a nexo-dot.`);

export default defineConfig({
	plugins: [react()],
	base: "./",
	// @nexo/theme llega enlazado (link:): dedupe hace que use el React de la app, y fs.allow deja
	// a Vite servir sus archivos, que están fuera de esta carpeta.
	resolve: { alias: { "@nexo/tokens.css": `${diseno}tokens.css` }, dedupe: ["react", "react-dom"] },
	server: {
		fs: { allow: [".", diseno, realpathSync(new URL("node_modules/@nexo/theme", import.meta.url))] },
	},
	build: { outDir: "dist/app", emptyOutDir: true },
	test: {
		name: "ui",
		environment: "jsdom",
		include: ["test/**/*.test.tsx", "test/**/*.test.ts"],
		setupFiles: ["test/setup.ts"],
	},
});
