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
  Hydra aparte, e idea de torre).
- Iconos de Nexo Dot hechos: `docs/brand/nexo-dot-source.png` (recortado de la
  imagen y escalado a 1024; algo blando, sustituir si llega un original
  grande), `docs/brand/nexo-dot-glyph.svg` (glifo `>_` para bandeja y favicon,
  en ámbar). `apps/desktop/scripts/make-icon.mjs` usa ambos. Regenerar:
  `node scripts/make-icon.mjs` y `tauri icon` (ver README de apps/desktop).
- La rosa del Dot flotante sustituida por el glifo `>_` en
  `packages/ui/src/rose/strokes.ts` (mismas animaciones). Los nombres internos
  `Rose`, `rose-*` se renombran en la fase 2. `docs/brand/rose-*` sigue en el
  repo hasta la fase 5.

## Tests en Windows (para saber qué es normal)

- Instalar con `corepack pnpm install --frozen-lockfile --ignore-scripts`: sin
  `--ignore-scripts` falla porque `gentle-pi` compila gentle-ai y pide Go ≥ 1.25.
- `pnpm test`: 23 fallos ajenos al renombrado, todos «Windows app channel
  requires validated production ownership» (falta el addon nativo de Windows).
  Uno más si `ENGRAM_DATA_DIR` está definido (el test espera `~/.engram`).

## Falta

- [x] Rama `nexo-dot/renombrado`.
- [x] Iconos de Nexo Dot integrados; rosa sustituida por `>_`.
- [x] Dot flotante comprobado en el navegador (todos los estados animan).
- [x] Fase 2: paquetes `@nexo-dot/*`, raíz `nexo-dot`, crate `nexo-dot` /
  `nexo_dot_lib` (ejecutable `nexo-dot.exe`), id `dev.jenpay.nexo-dot`,
  namespace C++ `nexo_dot`, y la rosa interna → glifo (`Glyph`, `glyph-*`,
  `packages/ui/src/glyph/`, comandos Tauri `*_glyph_hidden`, menú «Hide/Show
  the Dot», icono de cabecera `DotGlyph` con `>_`). Tests: Rust 622/622, JS
  solo los 23 conocidos, biome y tsc limpios.
  Los eventos internos `dot://…` se quedan (Dot sigue siendo el nombre).
- [x] Fase 3: `GENTLE_DOT_*` → `NEXO_DOT_*`, `.gentle-dot` → `.nexo-dot`, CLI
  `nexo-dot`, proyecto de engram `nexo-dot`, nombres de tuberías, registros y
  claves HMAC (`nexo-dot-stop-v1`, `nexo-dot/connectors.json/v1`…), Docker,
  empaquetado Linux/Arch y archivos `nexo-dot.{conf,lua}`. Fuera de `docs/`,
  `odd/` y los `.md` (salvo `identity.md`) no queda ningún «gentle-dot».
  Tests: Rust 622/622, JS solo los 23 conocidos, biome y tsc limpios.
  Ojo: el addon nativo C++ no se compila aquí (falta Go/toolchain); su nombre
  de tubería y versión cambiaron a la par que el TS y el Rust.
- [x] Fase 4: `packages/ui/src/nexo-tokens.css` (copia de
  `D:\NexoWorld\diseno\tokens.css` + acento de Nexo Dot) importado en
  `styles.css`; las variables de la UI apuntan a `--nexo-*` y los rosas fijos
  pasan a `color-mix()` sobre `--accent`/`--neon`. Dot, acento y brillo en
  ámbar. Comprobado en el navegador.
- [x] «Te necesita» (borde y insignia) en el cian de Nexo World (`--call`).
- [x] Fase 5: README propio en español (Nexo Dot, by Jenpay, origen MIT);
  borrados `odd/`, la marca de la rosa (`docs/brand/rose-*`, sus herramientas
  y `docs/assets/`); docs técnicos y READMEs de paquetes renombrados (los
  enlaces a issues del repo original se mantienen).

**Renombrado terminado** y fusionado en `main` (PR #1). La app de escritorio
arranca en Windows con `tauri dev` (2026-12-02): daemon en `ok`, agente `idle`.
Pendiente: decidir cuándo dejar de traer cambios de `upstream`.

### Arrancar en Windows (lo que hizo falta)

- `pnpm` en el PATH (`corepack enable`): `tauri.conf.json` lo llama directamente.
- Addon nativo: cabeceras y `node.lib` de Node en `D:\NexoWorld\tools\node-v24.21.0`;
  compilar desde un entorno MSVC (`vcvars64.bat`) con
  `node packages/daemon/scripts/build-windows-stop.mjs --compiler <cl.exe>
  --headers <...\include\node> --node-lib <...\node.lib>`.
- `gentle-ai`: en Windows se compila con Go (portable en `D:\NexoWorld\tools\go`):
  con Go en el PATH, `node scripts/install-gentle-ai.mjs` dentro del paquete gentle-pi.
- Tras mover la carpeta: reinstalar dependencias y `cargo clean` (rutas antiguas en caché).
- [ ] Decidir backend: Node actual vs Java/Spring (ver ecosistema.md).
