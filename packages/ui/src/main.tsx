import { iniciarApariencia, vigilarApariencia } from "@nexo/theme";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./styles.css";
import { almacen } from "./almacen-temas.ts";

// El tema se aplica antes de pintar, para que no se vea un parpadeo de colores. El cristal
// (--nexo-glass-*) lo pinta Dot con su propio control de opacidad: cristalPropio.
await iniciarApariencia("dot", almacen, { cristalPropio: true });
// Si otra app de Nexo World cambia el tema, esta lo sigue.
vigilarApariencia("dot", almacen, undefined, { cristalPropio: true });

const root = document.getElementById("root");
if (root) {
	createRoot(root).render(
		<StrictMode>
			<App />
		</StrictMode>,
	);
}
