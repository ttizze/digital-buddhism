import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import * as v from "valibot";
import { Button } from "@/components/ui/button";
import { analyticsConsentStorageKey } from "./analytics-consent-storage";

const analyticsConsentStates = ["accepted", "rejected"] as const;
type AnalyticsConsentState = (typeof analyticsConsentStates)[number];
const analyticsConsentSchema = v.picklist(analyticsConsentStates);

export function AnalyticsConsent({
	gaTrackingId,
	locale,
	message,
}: {
	gaTrackingId: string;
	locale: string;
	message: {
		title: string;
		description: string;
		accept: string;
		decline: string;
		privacyLink: string;
	};
}) {
	const [consent, setConsent] = useState<AnalyticsConsentState | null>(null);

	useEffect(() => {
		const saved = window.localStorage.getItem(analyticsConsentStorageKey);
		const parsed = v.safeParse(analyticsConsentSchema, saved);
		setConsent(parsed.success ? parsed.output : null);
	}, []);

	useEffect(() => {
		if (consent !== "accepted" || !gaTrackingId) return;

		const externalScript = document.createElement("script");
		externalScript.async = true;
		externalScript.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaTrackingId)}`;
		const configScript = document.createElement("script");
		configScript.textContent = `window.dataLayer=window.dataLayer||[];window.gtag=function(){window.dataLayer.push(arguments)};window.gtag('js',new Date());window.gtag('config',${JSON.stringify(gaTrackingId).replaceAll("<", "\\u003c")});`;

		document.head.append(externalScript, configScript);
		return () => {
			externalScript.remove();
			configScript.remove();
		};
	}, [consent, gaTrackingId]);

	const handleAccept = () => {
		window.localStorage.setItem(analyticsConsentStorageKey, "accepted");
		setConsent("accepted");
	};

	const handleDecline = () => {
		window.localStorage.setItem(analyticsConsentStorageKey, "rejected");
		setConsent("rejected");
	};

	if (consent !== null) return null;
	return (
		<section
			aria-label={message.title}
			className="fixed inset-x-0 bottom-0 z-50 flex min-h-(--consent-bar-height) items-center justify-between gap-x-4 border-t bg-background/95 px-5 py-2 backdrop-blur lg:px-10"
			data-analytics-consent-banner
		>
			<p className="text-muted-foreground text-xs/normal md:text-[13px]/normal">
				<span className="font-semibold text-foreground">{message.title}</span>{" "}
				{message.description}{" "}
				<Link className="underline" params={{ locale }} to="/$locale/privacy">
					{message.privacyLink}
				</Link>
			</p>
			<div className="flex shrink-0 gap-2">
				<Button
					onClick={handleDecline}
					size="sm"
					type="button"
					variant="outline"
				>
					{message.decline}
				</Button>
				<Button onClick={handleAccept} size="sm" type="button">
					{message.accept}
				</Button>
			</div>
		</section>
	);
}
