import { describe, expect, it } from "vitest";
import { shimSafeArgs } from "../src/mcp-proxy.ts";

// Measured on Windows: `npx` is a `.cmd` shim, and through it `D:\NexoWorld\proyectos` reached the
// server as `D:NexoWorldproyectos`, so a filesystem connector found no folder and never answered.
describe("stdio connector arguments on Windows", () => {
	it("hands absolute Windows paths over with forward slashes", () => {
		expect(shimSafeArgs(["-y", "pkg@1", "D:\\NexoWorld\\proyectos"], "win32")).toEqual([
			"-y",
			"pkg@1",
			"D:/NexoWorld/proyectos",
		]);
	});

	it("also fixes UNC paths and a path after an equals sign", () => {
		expect(shimSafeArgs(["\\\\host\\share\\x", "--root=C:\\a\\b"], "win32")).toEqual([
			"//host/share/x",
			"--root=C:/a/b",
		]);
	});

	it("leaves everything else alone", () => {
		const args = ["-y", "@scope/pkg@1.2.3", "--flag", "plain text\\with backslash", "C:/already/fine"];
		expect(shimSafeArgs(args, "win32")).toEqual(args);
	});

	it("changes nothing off Windows", () => {
		expect(shimSafeArgs(["D:\\a\\b"], "linux")).toEqual(["D:\\a\\b"]);
	});
});
