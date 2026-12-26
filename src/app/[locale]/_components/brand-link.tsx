import { Link } from "@tanstack/react-router";

export function BrandLink({
	locale,
	titleClassName,
}: {
	locale: string;
	titleClassName: string;
}) {
	return (
		<Link
			aria-label="Digital Buddhism"
			className="flex items-center gap-2 font-semibold text-xl"
			params={{ locale }}
			to="/$locale"
		>
			<img
				alt=""
				className="size-8 shrink-0 dark:invert"
				src="/brand-icon.svg"
			/>
			<span className={titleClassName}>Digital Buddhism</span>
		</Link>
	);
}
