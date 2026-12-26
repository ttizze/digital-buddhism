import { describe, expect, it } from "vite-plus/test";
import { getRouter } from "./router";

const router = getRouter();

function expectRouteToMatch(pathname: string, routeId: string) {
	const matchedRouteIds = router
		.matchRoutes(pathname)
		.map((match) => match.routeId);

	expect(matchedRouteIds).toContain(routeId);
}

describe("TanStack StartのAPIルート登録", () => {
	it("/api/locale-info が実際のルートツリーでマッチする", () => {
		expectRouteToMatch("/api/locale-info", "/api/locale-info");
	});

	it("/api/og が実際のルートツリーでマッチする", () => {
		expectRouteToMatch("/api/og", "/api/og");
	});
});

describe("TanStack Startの認証ルート登録", () => {
	it("/auth/login がマッチする", () => {
		expectRouteToMatch("/auth/login", "/auth/login");
	});
});

describe("公式トップと経典一覧のルート登録", () => {
	it.each(["en", "ja"])(
		"/%s から公式トップと経典一覧を別々に開ける",
		(locale) => {
			expectRouteToMatch(`/${locale}`, "/$locale/");
			expectRouteToMatch(`/${locale}/tipitaka`, "/$locale/_common/tipitaka");
		},
	);
});
