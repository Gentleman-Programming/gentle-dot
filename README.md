<div align="center">

<img src="docs/brand/nexo-dot-source.png" width="128" alt="Icono de Nexo Dot: una ventana de terminal con el símbolo >_ en ámbar" />

<h1>Nexo Dot</h1>

<p><strong>Un asistente personal que vive en tu escritorio, recuerda lo importante y puede usar tu ordenador por ti.</strong></p>

<p><em>Parte de <strong>Nexo World</strong> · by Jenpay</em></p>

</div>

> [!WARNING]
> **Versión temprana.** Nexo Dot puede ver tu pantalla y controlar tu equipo cuando
> se lo permites, y ejecuta un agente de IA con acceso a una terminal. Úsalo en un
> equipo y con cuentas en los que te parezca bien que un asistente actúe.

## Qué es

- **Siempre a mano.** Un icono `>_` flota en el escritorio. Un clic, un atajo
  (`Ctrl+Alt+Space` en Windows) o el icono de la bandeja abren el chat encima de lo
  que estés haciendo. El mismo chat funciona en el navegador.
- **Una sola conversación, con memoria.** Un chat continuo, sin hilos que gestionar.
  Recuerda con [engram](https://github.com/Gentleman-Programming/engram): guarda en
  su propio proyecto, `nexo-dot`, y consulta todo lo que tengas en tu memoria.
- **Trabaja de verdad.** Lee y edita archivos, ejecuta tareas, usa conectores MCP y,
  si se lo permites, controla el ratón y el teclado, siempre con aprobación para las
  acciones de riesgo y una parada de emergencia (`Alt+Shift+Esc`).
- **Voz.** Puedes hablarle y te responde en voz alta (en Windows, la entrada por voz
  aún no está disponible).

## Arquitectura

```
App de escritorio (Tauri 2, Rust) ─┐
                                   ├─ WebSocket + token ─► daemon (Node 24)
Navegador (misma UI React) ────────┘                         │ JSONL (stdin/stdout)
                                                             ▼
                                               motor de agente (gentle-pi) + engram
```

| Carpeta | Contenido |
|---|---|
| `packages/protocol` | Tipos TypeScript del protocolo cliente ↔ daemon |
| `packages/daemon` | Supervisor del agente, pasarela, proxy MCP, CLI `nexo-dot` |
| `packages/ui` | Interfaz React + Vite (la sirve el daemon y la incrusta Tauri) |
| `apps/desktop` | App de escritorio Tauri 2 (Rust): Dot flotante, bandeja, atajos, control del equipo |
| `docs/` | Diseño técnico (`design.md`), instalación y pruebas por plataforma |

Los estilos usan los tokens comunes de Nexo World (`packages/ui/src/nexo-tokens.css`):
cada app comparte la base y tiene su propio acento. El de Nexo Dot es ámbar.

## Desarrollo en Windows

Requisitos: Node 24, Rust (`cargo`), y Go ≥ 1.25 si quieres instalar con scripts
(el motor compila su componente gentle-ai al instalarse).

```powershell
corepack pnpm install --frozen-lockfile    # añade --ignore-scripts si no tienes Go
corepack pnpm dev                          # compila la UI y arranca el daemon
corepack pnpm --filter @nexo-dot/desktop dev   # app de escritorio
```

Comprobaciones:

```powershell
corepack pnpm test       # tests de JS (vitest)
corepack pnpm lint       # biome
corepack pnpm typecheck  # tsc
cargo test --lib         # en apps/desktop/src-tauri
```

Sin el addon nativo de Windows (instalación con `--ignore-scripts`), 23 tests del
canal de la app fallan con «Windows app channel requires validated production
ownership». Es lo esperado. Más detalles en [docs/windows-testing.md](docs/windows-testing.md).

Iconos: `node apps/desktop/scripts/make-icon.mjs` y después `tauri icon`
(ver [apps/desktop/README.md](apps/desktop/README.md)).

## Origen y licencia

Nexo Dot es un fork de
[gentle-dot](https://github.com/Gentleman-Programming/gentle-dot), de Gentleman
Programming, publicado bajo licencia MIT. El aviso original se conserva en
[LICENSE](LICENSE). Nexo Dot no está afiliado ni respaldado por Gentleman
Programming. Nombre, marca, iconos e interfaz son propios de Nexo World (Jenpay).
