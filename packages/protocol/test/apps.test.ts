import { describe, expect, it } from "vitest";
import { parseClientMessage } from "../src/index.ts";

describe("paired Nexo apps (dot-asistente)", () => {
	it("accepts apps_list and app_revoke with an app id", () => {
		expect(parseClientMessage('{"type":"apps_list"}')).toEqual({ type: "apps_list" });
		expect(parseClientMessage('{"type":"app_revoke","app":"hydra"}')).toEqual({
			type: "app_revoke",
			app: "hydra",
		});
	});

	it("rejects a bad app id", () => {
		for (const app of ['"../x"', '"Hydra"', "1", '""'])
			expect(parseClientMessage(`{"type":"app_revoke","app":${app}}`)).toBeUndefined();
	});
});
