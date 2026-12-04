import { realpathSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
	plugins: [react()],
	base: "./",
	// @nexo/theme llega enlazado (link:): dedupe hace que use el React de la app, y fs.allow deja
	// a Vite servir sus archivos, que están fuera de esta carpeta.
	resolve: { dedupe: ["react", "react-dom"] },
	server: { fs: { allow: [".", realpathSync(new URL("node_modules/@nexo/theme", import.meta.url))] } },
	build: { outDir: "dist/app", emptyOutDir: true },
	test: {
		name: "ui",
		environment: "jsdom",
		include: ["test/**/*.test.tsx", "test/**/*.test.ts"],
		setupFiles: ["test/setup.ts"],
	},
});
