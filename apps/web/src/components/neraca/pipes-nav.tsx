"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/neraca/ui";

const VIEWS = [
  ["/pipes", "Priority map"],
  ["/pipes/block", "Sinking block"],
  ["/pipes/section", "Cut the city"],
];

/** Switches between the three map screens of the Pipes tab. */
export function PipesNav() {
  const pathname = usePathname();
  return (
    <nav data-tour="views" aria-label="Pipes views" className="mt-3 flex max-w-[360px] rounded-md border border-line-strong">
      {VIEWS.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={pathname === href ? "page" : undefined}
          className={cn(
            "flex min-h-11 flex-1 items-center justify-center px-1 text-center text-[14px] font-semibold leading-[18px] first:rounded-l-[3px] last:rounded-r-[3px] xl:min-h-9",
            pathname === href ? "bg-blue-700 text-white" : "text-ink-2 hover:bg-bg",
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
