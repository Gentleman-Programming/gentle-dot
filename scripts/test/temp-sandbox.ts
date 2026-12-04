// Global setup: the whole test run gets one temp folder. `os.tmpdir()` in the workers and in every
// child process points there (TMPDIR/TMP/TEMP are set before the workers start), and it is removed
// once every test has ended, so tests leave nothing in the system's %TEMP%.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export default function setup(): () => void {
	const sandbox = mkdtempSync(join(tmpdir(), "nexo-dot-vitest-"));
	for (const name of ["TMPDIR", "TMP", "TEMP"]) process.env[name] = sandbox;
	return () => {
		try {
			rmSync(sandbox, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
		} catch (error) {
			console.warn(`temp-sandbox: could not remove ${sandbox}: ${error}`);
		}
	};
}
