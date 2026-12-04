import { almacenTauri } from "@nexo/theme/tauri";
import { invoke } from "@tauri-apps/api/core";

/**
 * Temas compartidos en `<raíz de Nexo>/datos/themes`. La carpeta la calcula Rust (`ruta_temas`,
 * en temas.rs), que también la abre a fs; en el navegador, localStorage.
 */
const carpeta = "__TAURI_INTERNALS__" in window ? await invoke<string | null>("ruta_temas") : null;

export const almacen = almacenTauri(carpeta);
