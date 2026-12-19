"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import { BookOpen, ChevronDown, Coins, Droplets, MapPin, UserRound } from "lucide-react";
import { Tour } from "@/components/neraca/tour";
import { ROLE_LABELS, ROLE_PEOPLE, useRole, type Role } from "@/components/neraca/role-context";
import { cn } from "@/components/neraca/ui";

const TABS = [
  { key: "accounts", label: "Accounts", href: "/accounts", icon: Coins },
  { key: "leads", label: "Leads", href: "/leads", icon: MapPin },
  { key: "pipes", label: "Pipes", href: "/pipes", icon: Droplets },
  { key: "methods", label: "Methods", href: "/methods", icon: BookOpen },
] as const;

type Scope = "jawa" | "semarang" | "asean";

function scopeForPath(pathname: string): Scope {
  if (pathname.startsWith("/accounts/asean")) return "asean";
  if (pathname.startsWith("/leads") || pathname.startsWith("/pipes")) return "semarang";
  return "jawa";
}

function activeTab(pathname: string): string {
  if (pathname.startsWith("/leads")) return "leads";
  if (pathname.startsWith("/pipes")) return "pipes";
  if (pathname.startsWith("/methods")) return "methods";
  return "accounts";
}

const SCOPE_COPY: Record<Scope, { title: string; meta: string }> = {
  jawa: { title: "Central Java", meta: "35 regencies and cities · 2023" },
  semarang: { title: "Semarang–Demak", meta: "CAT zone map 2022" },
  asean: { title: "ASEAN cities", meta: "Accounts only · where totals exist" },
};

/** A button with a panel under it. Closes on Escape, on a click outside and after a choice. */
function Menu({
  label,
  trigger,
  className,
  panelClassName,
  children,
}: {
  label: string;
  trigger: ReactNode;
  className?: string;
  panelClassName: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <div
      className="relative min-w-0"
      onBlur={(event: FocusEvent<HTMLDivElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onKeyDown={(event: KeyboardEvent) => event.key === "Escape" && close()}
    >
      <button type="button" aria-label={label} aria-expanded={open} onClick={() => setOpen((value) => !value)} className={className}>
        {trigger}
      </button>
      {open && (
        // tabIndex keeps focus inside when the panel itself is clicked (Safari does not focus buttons)
        <div
          tabIndex={-1}
          className={cn(
            "absolute top-[calc(100%+8px)] z-50 max-w-[calc(100vw-24px)] rounded-lg border border-line bg-surface p-1.5 text-ink shadow-pop outline-none",
            panelClassName,
          )}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}

const OPTION = "flex min-h-11 w-full flex-col justify-center rounded-md px-3 py-2 text-left hover:bg-bg";

export function TopBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { role, setRole } = useRole();
  const scope = scopeForPath(pathname);
  const person = ROLE_PEOPLE[role];
  const tab = activeTab(pathname);

  const goScope = (next: Scope) => {
    if (next === "jawa") router.push("/accounts");
    else if (next === "asean") router.push("/accounts/asean");
    else router.push(tab === "pipes" ? "/pipes" : "/leads");
  };

  return (
    <>
      <header className="no-print sticky top-0 z-30 flex h-[var(--bar-h)] w-full items-stretch bg-navy-900 text-white">
        <Link href="/" className="flex shrink-0 items-center bg-surface px-3 md:px-5">
          <Image src="/AquiFair_logo_for_light_bg.png" alt="AquiFair home" width={108} height={28} preload className="max-md:w-[92px]" />
        </Link>

        <div className="flex min-w-0 items-center pl-1 md:pl-3">
          <Menu
            label={`Area: ${SCOPE_COPY[scope].title}. Change area`}
            panelClassName="left-0 w-[280px]"
            className="flex h-11 max-w-full items-center gap-2 rounded-md px-2.5 text-left hover:bg-navy-800"
            trigger={
              <>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[15px] font-semibold leading-[18px]">{SCOPE_COPY[scope].title}</span>
                  <span className="truncate text-[13px] leading-4 text-blue-200 max-lg:hidden">{SCOPE_COPY[scope].meta}</span>
                </span>
                <ChevronDown size={18} className="shrink-0 text-blue-200" />
              </>
            }
          >
            {(close) =>
              (Object.keys(SCOPE_COPY) as Scope[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-current={key === scope || undefined}
                  onClick={() => {
                    close();
                    goScope(key);
                  }}
                  className={cn(OPTION, key === scope && "bg-blue-50")}
                >
                  <span className="text-[15px] font-semibold leading-5">{SCOPE_COPY[key].title}</span>
                  <span className="text-[13px] leading-[18px] text-ink-3">{SCOPE_COPY[key].meta}</span>
                </button>
              ))
            }
          </Menu>
        </div>

        <nav aria-label="Main" className="ml-2 hidden items-stretch md:flex lg:ml-4">
          {TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 px-3 text-[16px] font-semibold transition-colors lg:px-4",
                  active ? "bg-blue-700 text-white" : "text-blue-100 hover:bg-navy-800",
                )}
              >
                <Icon size={18} className="max-lg:hidden" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex shrink-0 items-center pr-2 md:pr-3">
          <Tour />
          <Menu
            label={`Viewing as ${person.name}, ${person.org}. Change role`}
            panelClassName="right-0 w-[300px]"
            className="flex h-11 items-center gap-2.5 rounded-md px-2 hover:bg-navy-800"
            trigger={
              <>
                <span className="flex size-8 items-center justify-center rounded-full bg-blue-100 text-[14px] font-semibold text-navy-900">
                  {person.initials}
                </span>
                <span className="hidden flex-col text-left lg:flex">
                  <span className="text-[15px] font-semibold leading-[18px]">{person.name}</span>
                  <span className="text-[13px] leading-4 text-blue-200">{person.org}</span>
                </span>
                <ChevronDown size={18} className="text-blue-200 max-md:hidden" />
              </>
            }
          >
            {(close) => (
              <>
                <p className="px-3 pb-1 pt-1.5 text-[14px] font-semibold text-ink-2">View as</p>
                {(Object.keys(ROLE_LABELS) as Role[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-current={key === role || undefined}
                    onClick={() => {
                      setRole(key);
                      close();
                    }}
                    className={cn(OPTION, "flex-row items-start justify-start gap-2.5", key === role && "bg-blue-50")}
                  >
                    <UserRound size={18} className="mt-px shrink-0 text-ink-3" />
                    <span>
                      <span className="block text-[15px] font-semibold leading-5">{ROLE_LABELS[key]}</span>
                      <span className="block text-[13px] leading-[18px] text-ink-3">
                        {ROLE_PEOPLE[key].name} · {ROLE_PEOPLE[key].org}
                      </span>
                    </span>
                  </button>
                ))}
                <div className="my-1 h-px bg-line" />
                <Link href="/sign-in" className={cn(OPTION, "text-[15px] font-semibold text-blue-700")} onClick={close}>
                  Choose a role or continue as public
                </Link>
              </>
            )}
          </Menu>
        </div>
      </header>

      <nav
        aria-label="Main"
        className="app-tabs no-print fixed inset-x-0 bottom-0 z-30 grid h-[var(--tabs-h)] grid-cols-4 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 text-[13px] font-semibold leading-4",
                active ? "bg-blue-700 text-white" : "text-ink-2",
              )}
            >
              <Icon size={22} />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
