import { render, screen } from "@testing-library/react";
import { IntlProvider } from "use-intl";
import { describe, expect, it, vi } from "vite-plus/test";
import { getMessages } from "@/app/_constants/messages.server";
import { Footer } from "./footer";

vi.mock("@tanstack/react-router", () => ({ Link: () => null }));

describe("公式SNSへのリンク", () => {
	it.each([
		["ja", "digitalbuddhismjp", "digibuddhismjp"],
		["en", "digitalbuddhism", "digitalbuddhism"],
		["es", "digitalbuddhism", "digitalbuddhism"],
	])("%s の読者を対応するアカウントに案内する", (locale, handle, xHandle) => {
		render(
			<IntlProvider locale={locale} messages={getMessages(locale)}>
				<Footer />
			</IntlProvider>,
		);

		expect(screen.getByRole("link", { name: "Instagram" })).toHaveAttribute(
			"href",
			`https://www.instagram.com/${handle}/`,
		);
		expect(screen.getByRole("link", { name: "X" })).toHaveAttribute(
			"href",
			`https://x.com/${xHandle}`,
		);
		expect(screen.getByRole("link", { name: "YouTube" })).toHaveAttribute(
			"href",
			`https://www.youtube.com/@${handle}`,
		);
	});
});
