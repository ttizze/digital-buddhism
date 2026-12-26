import { act, fireEvent, render } from "@testing-library/react";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";

const { location } = vi.hoisted(() => ({
	location: { hash: "sutta", state: { __TSR_key: "" } },
}));
vi.mock("@tanstack/react-router", () => ({
	useLocation: ({ select }: { select: (current: typeof location) => string }) =>
		select(location),
}));

import { ScrollToHeading } from "./scroll-to-heading";

const scrollIntoView = vi.fn();
let headingTop = 0;

/** 見出しを一度合わせ、以後は合わせるたびに画面の上端へ来るものとする */
function renderArticle(entry: string) {
	location.state.__TSR_key = entry;
	headingTop = 900;
	return render(
		<>
			<h2 id="sutta">Sutta</h2>
			<ScrollToHeading />
		</>,
	);
}

function passTime(milliseconds: number) {
	act(() => {
		vi.advanceTimersByTime(milliseconds);
	});
}

describe("URL の見出しへの移動", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		scrollIntoView.mockReset().mockImplementation(() => {
			headingTop = 0;
		});
		Element.prototype.scrollIntoView = scrollIntoView;
		vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
			() => new DOMRect(0, headingTop),
		);
	});
	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it("本文が作り直されて見出しがずれたら、合わせ直す", () => {
		renderArticle("moved");
		expect(scrollIntoView).toHaveBeenCalledTimes(1);

		headingTop = -4500;
		passTime(100);

		expect(scrollIntoView).toHaveBeenCalledTimes(2);
	});

	it("読者が操作した後は、見出しへ引き戻さない", () => {
		renderArticle("reader");
		fireEvent.wheel(window);

		headingTop = -300;
		passTime(100);

		expect(scrollIntoView).toHaveBeenCalledTimes(1);
	});

	it("「戻る」で開き直したときは、読んでいた位置を動かさない", () => {
		const { unmount } = renderArticle("back");
		passTime(3000);
		unmount();
		scrollIntoView.mockClear();

		renderArticle("back");
		passTime(100);

		expect(scrollIntoView).not.toHaveBeenCalled();
	});
});
