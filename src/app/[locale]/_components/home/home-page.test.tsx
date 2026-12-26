import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import { IntlProvider } from "use-intl";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";
import { getMessages } from "@/app/_constants/messages.server";

vi.mock("@tanstack/react-router", () => ({
	ClientOnly: ({ fallback }: { fallback: ReactNode }) => fallback,
	Link: ({
		children,
		hash,
		onPointerLeave,
		onPointerMove,
		params,
		to,
		ref,
	}: Pick<ComponentProps<"a">, "onPointerLeave" | "onPointerMove" | "ref"> & {
		children: ReactNode;
		hash?: string;
		params: { locale: string; pageSlug?: string };
		to: string;
	}) => (
		<a
			href={`${to
				.replace("$locale", params.locale)
				.replace("$pageSlug", params.pageSlug ?? "")}${hash ? `#${hash}` : ""}`}
			onPointerLeave={onPointerLeave}
			onPointerMove={onPointerMove}
			ref={ref}
		>
			{children}
		</a>
	),
	linkOptions: <T,>(options: T) => options,
}));
vi.mock("@/routes/$locale/-page-detail-data", () => ({
	getHeadingTranslations: vi.fn(),
}));
// jsdom には WebGL がないので、どこを指しても同じ場所を返す法輪に替える
vi.mock("./canon-wheel/wheel-animation", () => ({
	startWheelAnimation: () => ({
		placeAt: () => 300,
		redraw: vi.fn(),
		show: vi.fn(),
		stop: vi.fn(),
	}),
}));

import { HomePage } from "./home-page";

const title = "殺人鬼が全力疾走しても、歩くブッダに追いつけない";

function renderHome(locale: string) {
	render(
		<IntlProvider locale={locale} messages={getMessages(locale)} timeZone="UTC">
			<HomePage />
		</IntlProvider>,
	);
}

describe("公式トップ", () => {
	beforeEach(() => {
		vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
			Object.create(null),
		);
		vi.useFakeTimers({ shouldAdvanceTime: true });
	});
	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("作品にマウスを乗せると出典を読めるようになり、離れてしばらくすると閉じる", () => {
		renderHome("ja");
		const source = screen.getByText("中部86 アングリマーラ経");
		expect(source.closest(".invisible")).not.toBeNull();

		fireEvent.pointerEnter(screen.getByText(title), { pointerType: "mouse" });

		expect(source.closest(".invisible")).toBeNull();
		expect(source).toHaveAttribute(
			"href",
			"/ja/tipitaka/tipitaka-s0202m-mul3-xml#6-aṅgulimālasuttaṃ",
		);

		fireEvent.pointerLeave(
			screen.getByText("動画").parentElement ?? document.body,
			{
				pointerType: "mouse",
			},
		);
		expect(source.closest(".invisible")).toBeNull();
		act(() => {
			vi.advanceTimersByTime(500);
		});
		expect(source.closest(".invisible")).not.toBeNull();
	});

	it("指では一度目で出典が開き、二度目で動画へ進む", () => {
		renderHome("ja");
		const link = screen.getByText(title);
		const tap = () => {
			fireEvent.pointerDown(link, { pointerType: "touch" });
			return fireEvent.click(link);
		};

		expect(tap()).toBe(false);
		expect(
			screen.getByText("中部86 アングリマーラ経").closest(".invisible"),
		).toBeNull();
		expect(tap()).toBe(true);
	});

	it("法輪の線を選ぶと出るお経の名前は、線か名前にマウスがある間は消えない", async () => {
		renderHome("ja");
		const mouse = { pointerType: "mouse" };
		const passSecond = () => {
			act(() => {
				vi.advanceTimersByTime(1000);
			});
		};
		const wheel = document.querySelector("canvas") ?? document.body;
		fireEvent.pointerMove(wheel, mouse);
		const name = await screen.findByText("6. Aṅgulimālasuttaṃ");
		expect(name.closest("a")).toHaveAttribute(
			"href",
			"/ja/tipitaka/tipitaka-s0202m-mul3-xml#6-aṅgulimālasuttaṃ",
		);

		fireEvent.pointerLeave(wheel, mouse);
		fireEvent.pointerEnter(name, mouse);
		passSecond();
		expect(name).toBeInTheDocument();

		fireEvent.pointerLeave(name, mouse);
		fireEvent.pointerMove(wheel, mouse);
		passSecond();
		expect(name).toBeInTheDocument();

		fireEvent.pointerLeave(wheel, mouse);
		passSecond();
		expect(name).not.toBeInTheDocument();
	});

	it("日本語以外では、英語の動画と公式SNSを案内する", () => {
		renderHome("ko");

		expect(
			screen.getByText("The Killer Who Could Not Catch the Buddha"),
		).toHaveAttribute("href", "https://www.youtube.com/shorts/ia6HmWG_Uv4");
		expect(screen.getByRole("link", { name: "YouTube" })).toHaveAttribute(
			"href",
			"https://www.youtube.com/@digitalbuddhism",
		);
	});
});
