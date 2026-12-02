# Tarea: gentle-dot → Nexo Dot

Documento para retomar la tarea entre sesiones. Plan general en
`D:\NexoWorld\ecosistema.md`.

## Objetivo

Convertir el fork en **Nexo Dot** (Nexo World, by Jenpay): nombre, identidad,
iconos y textos propios, sin romper la app ni la posibilidad de traer cambios
de `upstream` mientras convenga.

## Decisiones

- Nombre: **Nexo Dot**. Firma: by Jenpay. Logo e iconos: los aporta Oscar.
- Licencia: el código heredado sigue siendo MIT y su aviso **se conserva**
  (`LICENSE`, copyright Gentleman Programming). Es la única obligación. El
  código nuevo es nuestro y puede ir con nuestra licencia; las partes que se
  reescriban desde cero dejan de depender del original. Ver «Hacerlo nuestro».
- El motor sigue siendo `gentle-pi` (dependencia npm, no se renombra: es
  nominativo y su marca prohíbe usarlo como nombre propio, no mencionarlo).

## Inventario (2026-12-02, commit f97d56d)

| Patrón | Archivos | Apariciones |
|---|---|---|
| `gentle-dot` | 189 | 687 |
| `Gentle Dot` | 108 | 449 |
| `GENTLE_DOT_` (variables de entorno) | 65 | 508 |
| `.gentle-dot` (carpeta de datos) | 24 | 127 |
| `dev.gentleman` (ids de app/Keychain) | 11 | 33 |
| `gentle_dot` (crate Rust) | 13 | 23 |
| `dot://` (esquema de URL) | 10 | 26 |

Por zona: `packages/daemon` 396, `apps/desktop` 348, `scripts/package` 90,
`packages/ui` 81, docs (~230), `odd/tasks` 71, Docker/packaging ~50.

Puntos clave:
- `apps/desktop/src-tauri/tauri.conf.json`: `productName` «Gentle Dot»,
  `identifier` `dev.gentleman.gentle-dot`.
- `apps/desktop/src-tauri/Cargo.toml`: crate `gentle-dot` / `gentle_dot_lib`.
- `package.json` raíz y `@gentle-dot/{daemon,protocol,ui,desktop}`.
- Iconos: `apps/desktop/src-tauri/icons/` (+ `tray/`), `packages/ui/public/favicon.*`.
- Marca visual: la rosa (`packages/ui/src/rose/`, `docs/brand/rose-*`).
  Es el logo de Gentle: hay que sustituirla por el logo de Nexo Dot.
- Tokens de estilo: `packages/ui/src/styles.css` → `--nexo-*` de `D:\NexoWorld\diseno`.

## Fases

1. **Identidad visible**: productName, textos de UI, favicon, iconos, logo
   (sustituir la rosa), README. Bajo riesgo.
2. **Identificadores**: paquetes npm `@nexo-dot/*`, crate Rust, `identifier`
   (`dev.jenpay.nexo-dot`), esquema `nexo-dot://`. Rompe instalaciones previas
   (no hay ninguna nuestra).
3. **Datos y entorno**: `.gentle-dot` → `.nexo-dot`, `GENTLE_DOT_*` →
   `NEXO_DOT_*`, servicio del almacén seguro. Muchos tests dependen de esto.
4. **Estilo**: pasar `styles.css` a los tokens `--nexo-*`.
5. **Docs y tareas heredadas**: reescribir docs propios; decidir si `odd/` y
   docs de macOS/Linux/VPS se quedan.

Tras cada fase: `pnpm test` y arrancar la app en Windows.

## Hacerlo nuestro

- Cada fase que reescribe en lugar de renombrar reduce lo heredado.
- Cuanto más se reescriba, más difícil traer cambios de `upstream`: decidir
  cuándo cortar con él.

## Progreso

- Fase 1 (en curso): «Gentle Dot» → «Nexo Dot» en código y tests de
  `packages/`, `apps/`, `e2e/`, `scripts/` (87 archivos), incluido
  `productName` y la identidad del asistente (`packages/daemon/src/identity.md`).
  Docs y README quedan para la fase 5.
- Logos recibidos en `D:\NexoWorld\diseno\marca\` (Dot y Forge en una imagen,
  Hydra aparte, e idea de torre). Hay que recortarlos y generar `.ico`/PNG.

## Tests en Windows (para saber qué es normal)

- Instalar con `corepack pnpm install --frozen-lockfile --ignore-scripts`: sin
  `--ignore-scripts` falla porque `gentle-pi` compila gentle-ai y pide Go ≥ 1.25.
- `pnpm test`: 23 fallos ajenos al renombrado, todos «Windows app channel
  requires validated production ownership» (falta el addon nativo de Windows).
  Uno más si `ENGRAM_DATA_DIR` está definido (el test espera `~/.engram`).

## Falta

- [x] Rama `nexo-dot/renombrado`.
- [ ] Iconos de Nexo Dot recortados e integrados; sustituir la rosa.
- [ ] Fases 2–5.
- [ ] Decidir backend: Node actual vs Java/Spring (ver ecosistema.md).
