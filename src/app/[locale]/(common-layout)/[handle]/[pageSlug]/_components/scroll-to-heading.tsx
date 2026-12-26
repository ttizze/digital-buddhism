import { useLocation } from "@tanstack/react-router";
import { useEffect } from "react";

/** 合わせ終わった履歴。「戻る」では、読んでいた位置の復元を優先する */
const alignedEntries = new Set<string>();
/** 本文の到着とハイドレーションで、見出しの位置が変わりうる時間 */
const SETTLE_MILLISECONDS = 3000;
const READER_INPUTS = ["wheel", "touchstart", "pointerdown", "keydown"];

/**
 * URL の見出しへ画面を合わせる。本文は後から届いて一度作り直され、画面外の
 * 段落の高さも描くまで決まらないので、ルーターの移動だけでは見出しに届かない。
 * ページが落ち着くまで見出しを追い、読者が操作したらそこでやめる。
 */
export function ScrollToHeading() {
	const hash = useLocation({ select: (location) => location.hash });
	const entry = useLocation({
		select: (location) => location.state.__TSR_key ?? "",
	});

	useEffect(() => {
		if (!hash || alignedEntries.has(entry)) return;
		let request = 0;
		let alignedTop = Number.NaN;
		const follow = () => {
			const heading = document.getElementById(hash);
			const top = heading?.getBoundingClientRect().top ?? alignedTop;
			if (heading && !(Math.abs(top - alignedTop) <= 1)) {
				heading.scrollIntoView();
				alignedTop = heading.getBoundingClientRect().top;
			}
			request = requestAnimationFrame(follow);
		};
		follow();

		const readerInputs = new AbortController();
		const stop = () => {
			cancelAnimationFrame(request);
			clearTimeout(timer);
			readerInputs.abort();
		};
		const finish = () => {
			alignedEntries.add(entry);
			stop();
		};
		const timer = setTimeout(finish, SETTLE_MILLISECONDS);
		for (const input of READER_INPUTS) {
			addEventListener(input, finish, {
				passive: true,
				signal: readerInputs.signal,
			});
		}
		return stop;
	}, [hash, entry]);

	return null;
}
