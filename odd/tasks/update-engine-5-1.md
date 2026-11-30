# Update the bundled engine to Gentle Shell 5.1.0 and the app to 0.2.0
Branch: `chore/update-engine-5-1`, from `main` at `f97d56d`. Delivery: work-unit commits on the feature branch; push, PR and release stay separate human decisions.
Checks: pnpm 11.5.0, Vitest, TypeScript, UI build, runtime staging; independent verification. Risk: item 5 (runtime dependencies, packaged runtime and installers).

## Specs
S1. "actualiaz motor y app de Gentle Dot"
S2. "gentle-pi 5.1.0 + Pi SDK 1.7.0" — accepted option: move the whole engine set to the published stable versions instead of keeping Pi 1.5.0.
S3. "Subir a 0.2.0 en todo" — accepted option: a new product SemVer synchronised across the installers' manifests.

## Tasks
T1 | S1,S2 | inline pin, lockfile and runtime expectations | done | 5bc101e: pin and lockfile moved together; the overrides the packager derives are still exactly pi-agent-core/pi-codemode/pi-schema/pi-telemetry, now at 1.7.0.
T2 | S1,S2 | inline compatibility | done | 523c16f keeps the engine's 5.1 `controlledEngineering` opt-in; 97bd2fb fixes an own-property lookup that a 5.1 organic-only map would have exposed.
T3 | S1,S3 | inline product version sync | done | 5e96111: 0.2.0 in tauri.conf.json, both package.json layers, both Rust crates with their locks and the PKGBUILD.
T4 | S1-S3 | inline checks | done | Frozen install, `tsc -b`, UI build, full Vitest (99 files, 1154 tests passed, 24 skipped), linux-x64 staging (375.8 MB, engram-guard 0.2.0) and the read-only runtime smoke (`smoke: ok`, 0 runtime files changed).
T5 | S1-S3 | independent verification + native review | in_progress | The verifier refuted my first claim 2 and 3 and found the shadowed-name bug; both are fixed and re-pinned. A second pass is needed on the new range.

## Log
L1. Original request: "actualiaz motor y app de Gentle Dot"
L2. Explored: the daemon pins `gentle-pi` 4.7.0 and the Pi set 1.5.0 in `packages/daemon/package.json:13-21`; npm latest is gentle-pi 5.1.0 (published 2026-11-27T10:23Z) and Pi 1.7.0 (2026-11-27T16:53-16:58Z).
L3. Human picked S2 and S3 through the structured question, so this is an authorised version move, not a bare dependency refresh.
L4. The 1.7.0 packages still export what the daemon imports (`ModelRuntime`, `SettingsManager`, `pi-ai/utils/oauth-page`, `pi-mcp/oauth`, `uuidv7`), checked against the installed 5.1.0/1.7.0 tree.
L5. `gentle-pi@5.1.0` is older than pnpm's 24-hour release-age window, so the exact `minimumReleaseAgeExclude` entry and the two CI copies pinned for 4.7.0 are removed instead of retargeted; the supply-chain exception shrinks rather than moves.
L6. `pnpm install` resolved the 5.1.0 set and ran gentle-pi's postinstall, which installed its bundled Gentle AI v5.1.0.
L7. `tsc -b`, the UI build and the full Vitest suite passed (99 files, 1154 tests, 24 skipped). `stage-runtime.mjs --target linux-x64` produced a 375.8 MB runtime, and `smoke-runtime.mjs --read-only` reported `smoke: ok` with zero runtime files changed by the run.
L8. An independent verifier confirmed the pin/lock/override consistency, the 0.2.0 sync and the safety of dropping the release-age exception (5.1.0 was 4,836 minutes old against a 1,440-minute window), and found two gaps: Dot's duplicate and rename reached `Object.prototype` entries for a profile named `toString`, and nothing pinned an import that differs only by the option. Both are now tests (RED observed on the shadowed name, GREEN after the own-property lookup) and the fix is commit 97bd2fb.
L9. Its own execution attempt was blocked by this clone being a shallow, shared history; the verdicts above are source inspection plus the checks the parent ran, not the verifier's own run.
