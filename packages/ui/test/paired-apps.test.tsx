import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PairedApps } from "../src/components/ConnectorsPanel.tsx";
import { initialState, reduce } from "../src/store.ts";

describe("PairedApps", () => {
	it("lists the paired apps and revokes one", async () => {
		const revoke = vi.fn();
		render(<PairedApps apps={["hydra", "wave"]} revoke={revoke} />);
		expect(screen.getByText("Nexo hydra")).toBeTruthy();
		await userEvent.click(screen.getByRole("button", { name: "Revoke Nexo wave" }));
		expect(revoke).toHaveBeenCalledWith("wave");
	});

	it("shows nothing without paired apps", () => {
		const { container } = render(<PairedApps apps={[]} revoke={() => {}} />);
		expect(container.textContent).toBe("");
	});

	it("keeps the daemon's list in the store", () => {
		const state = reduce(initialState, {
			type: "server",
			message: { type: "apps", apps: ["hydra"], seq: 1 },
		});
		expect(state.connectors.apps).toEqual(["hydra"]);
	});
});
