# Tarea: datos portables (regla «Datos» de nexo-core/reglas/stack.md)

Objetivo: todo lo de Dot en `datos/` junto al ejecutable; nada en `~`, `%APPDATA%`, `%LOCALAPPDATA%` ni `%TEMP%`.

## Decisiones
- Ruta: una función, `config::portable_data_dir` (Rust). Versión publicada: `<carpeta del exe>\datos`.
  Desarrollo (compilación debug): `nexo-dot\datos\` en la raíz del repo (en .gitignore).
  `NEXO_DOT_DATA_DIR` sigue mandando (Docker/VPS/tests). El shell la fija en su entorno y el daemon la hereda;
  el daemon solo, sin ella, usa la misma regla de desarrollo.
- WebView2: `data_directory` = `datos\webview`. Modelos de voz: `datos\models`.
- Cifrado: llave común Nexo (`D:\NexoWorld\datos\llave-nexo`, AES-256-GCM), igual que Wave.
- Migración (Rust, al arrancar, antes de ventanas y daemon): si `datos\.migrado-v1` no existe,
  copia de seguridad de conversaciones en `datos\copia-migracion\`, copia a `datos\.migrando\`,
  verificación (tamaños y contenido), y solo entonces se mueve a su sitio y se escribe la marca.
  Lo antiguo no se toca; se borra solo cuando Oscar apruebe la lista de limpieza.
  Si el daemon antiguo sigue vivo, no migra y lo dice.
- Tests: carpeta temporal por ejecución (`scripts/test/temp-sandbox.ts`).

## Falta
- [x] Ruta única + WebView2 + voz (`config.rs`, `shell.rs`, `computer/app.rs`, `voice/app.rs`; daemon `config.ts`)
- [x] Migración con tests (`migrate.rs`, 7 tests) — falta probarla de verdad cerrando Dot
- [x] Formato común «llave común Nexo» (no contraseña propia; decisión de Oscar en stack.md):
      `packages/daemon/src/nexo-secrets.ts`, port de `nexo-wave/src/nexo_wave/secretos.py`, con test de compatibilidad.
- [x] Cuentas del motor: `engine-accounts.ts` sella `agent\auth.json` como `datos\secretos\motor-auth.json`;
      en claro solo mientras Dot corre (se abre al arrancar el daemon y se borra al pararlo). Falta probarlo con Dot real.
- [ ] (Ya no aplica a auth.json) Usarlo: `datos\agent\auth.json` y `mcp-auth.json` del motor (cifrados en reposo, en claro solo mientras
      Dot corre) y secretos de conectores (hoy DPAPI en `%LOCALAPPDATA%`, `secure_store/windows.rs`, vacío ahora).
      La contraseña maestra que proteja la llave será común a todas las apps, más adelante.
- [x] Temas: Dot ya usa `D:\NexoWorld\datos\themes` (`temas.rs`); nada que ajustar
- [x] entorno.md
- [x] Limpieza aprobada por Oscar y hecha (2026-12-04): `~\.nexo-dot` (borrado), AppData de Dot (papelera),
      restos de tests en %TEMP% (10.526). Se conservan `datos\copia-migracion\` y `%LOCALAPPDATA%\dev.jenpay.nexo-dot.connectors\`.
- [x] Secretos de conectores en Windows: `nexo-secret-source.ts` (`datos\secretos\conector-<id base64url>.json`),
      activado por `cli.ts` en win32 (`NEXO_DOT_SECRET_STORE=app` vuelve al almacén de la app). La clave de
      integridad de `connectors.json` se crea nueva: el primer arranque aparta el `connectors.json` firmado antes.
- [ ] Tras probarlo, borrar `%LOCALAPPDATA%\dev.jenpay.nexo-dot.connectors\` (aprobación de Oscar).
- [x] Al salir con Quit desaparece `datos\agent\auth.json` (comprobado 2026-12-04). En Windows la app corta el daemon
      a los 5 s («exact-Job fallback»), por eso se sella al principio del cierre. Si se mata el proceso, queda en
      claro hasta el siguiente arranque, que lo vuelve a sellar.
