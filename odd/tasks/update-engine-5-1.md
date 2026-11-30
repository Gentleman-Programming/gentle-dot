# Update the bundled engine to Gentle Shell 5.1.0 and the app to 0.2.0
Branch: `chore/update-engine-5-1`, from `main` at `f97d56d`. Delivery: work-unit commits on the feature branch; push, PR and release stay separate human decisions.
Checks: pnpm 11.5.0, Vitest, TypeScript, UI build, runtime staging; independent verification. Risk: item 5 (runtime dependencies, packaged runtime and installers).

## Specs
S1. "actualiaz motor y app de Gentle Dot"
S2. "gentle-pi 5.1.0 + Pi SDK 1.7.0" — accepted option: move the whole engine set to the published stable versions instead of keeping Pi 1.5.0.
S3. "Subir a 0.2.0 en todo" — accepted option: a new product SemVer synchronised across the installers' manifests.

## Tasks
T1 | S1,S2 | inline pin, lockfile and runtime expectations | in_progress | Engine pin and generated resolutions moved together.
T2 | S1,S2 | inline compatibility | pending | Whatever 1.7.0 breaks has to be fixed here, not skipped.
T3 | S1,S3 | inline product version sync | pending | 0.2.0 in every place an installer or the app reads.
T4 | S1-S3 | inline checks | pending | Frozen install, typecheck, tests, UI build, runtime staging.
T5 | S1-S3 | independent verification + native review | pending | Item 5 needs an outside view before this is called done.

## Log
L1. Original request: "actualiaz motor y app de Gentle Dot"
L2. Explored: the daemon pins `gentle-pi` 4.7.0 and the Pi set 1.5.0 in `packages/daemon/package.json:13-21`; npm latest is gentle-pi 5.1.0 (published 2026-11-27T10:23Z) and Pi 1.7.0 (2026-11-27T16:53-16:58Z).
L3. Human picked S2 and S3 through the structured question, so this is an authorised version move, not a bare dependency refresh.
L4. The 1.7.0 packages still export what the daemon imports (`ModelRuntime`, `SettingsManager`, `pi-ai/utils/oauth-page`, `pi-mcp/oauth`, `uuidv7`), checked against the installed 5.1.0/1.7.0 tree.
L5. `gentle-pi@5.1.0` is older than pnpm's 24-hour release-age window, so the exact `minimumReleaseAgeExclude` entry and the two CI copies pinned for 4.7.0 are removed instead of retargeted; the supply-chain exception shrinks rather than moves.
