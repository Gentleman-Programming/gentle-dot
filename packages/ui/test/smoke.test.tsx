import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("ui test environment", () => {
	it("renders React into jsdom", () => {
		render(<p>Nexo Dot</p>);
		expect(screen.getByText("Nexo Dot")).toBeInTheDocument();
	});
});
