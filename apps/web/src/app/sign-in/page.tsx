"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Droplets, Landmark, MapPin } from "lucide-react";
import { useRole, type Role } from "@/components/neraca/role-context";
import { Badge, Button } from "@/components/neraca/ui";

const ROLES: { key: Role; title: string; sub: string; icon: typeof Landmark }[] = [
  {
    key: "regulator",
    title: "Revenue agency · city council",
    sub: "Groundwater accounts · Tax gap, NPA, first tax check",
    icon: Landmark,
  },
  {
    key: "inspector",
    title: "ESDM office inspector",
    sub: "Inspection leads · Lead list, field results, permit registry",
    icon: MapPin,
  },
  {
    key: "planner",
    title: "Water utility · planning · public works",
    sub: "Pipes instead of pumps · Priority map, SPAM test",
    icon: Droplets,
  },
];

export default function SignInPage() {
  const router = useRouter();
  const { role, setRole } = useRole();

  const choose = (next: Role) => {
    setRole(next);
    router.push("/accounts");
  };

  // Phones: headline, role choice, then the notes. From lg the headline and notes share the navy panel on the left.
  return (
    <div className="grid min-h-screen grid-rows-[auto_1fr_auto] bg-bg lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[auto_1fr]">
      <header className="bg-navy-900 text-white">
        <Link href="/" className="flex h-[var(--bar-h)] w-fit items-center bg-surface px-4 md:px-8">
          <Image src="/AquiFair_logo_for_light_bg.png" alt="AquiFair home" width={108} height={28} preload />
        </Link>
        <h1 className="max-w-[17em] text-balance px-4 py-6 text-[26px] font-bold leading-[1.1] tracking-[-0.01em] md:px-8 md:py-10 md:text-[36px] lg:pb-6 lg:pt-[12vh] lg:text-[clamp(38px,3.6vw,56px)]">
          Groundwater accounts for tax offices, inspectors and water planners
        </h1>
      </header>

      <main className="flex justify-center px-4 py-6 md:px-8 md:py-12 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:items-center">
        <div className="w-full max-w-[560px]">
          <h2 className="text-[24px] font-semibold leading-8 text-ink md:text-[30px] md:leading-9">Sign in</h2>
          <p className="mt-1 text-[15px] leading-[22px] text-ink-2">
            Choose a role to set what you see. This is a demo, so there is no login.
          </p>

          <fieldset className="mt-5 divide-y divide-line overflow-hidden rounded-lg border border-line-strong bg-surface">
            <legend className="sr-only">Role</legend>
            {ROLES.map(({ key, title, sub, icon: Icon }) => (
              <label
                key={key}
                className="flex cursor-pointer items-start gap-3.5 px-4 py-3.5 transition-colors hover:bg-bg has-checked:bg-blue-100 has-focus-visible:outline-3 has-focus-visible:-outline-offset-3 has-focus-visible:outline-blue-400"
              >
                <input
                  type="radio"
                  name="role"
                  checked={role === key}
                  onChange={() => setRole(key)}
                  className="mt-0.5 size-5 shrink-0 accent-blue-700 outline-none"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-semibold leading-6 text-ink">{title}</span>
                  <span className="block text-[14px] leading-5 text-ink-2">{sub}</span>
                </span>
                <Icon size={22} className="mt-0.5 shrink-0 text-blue-700" />
              </label>
            ))}
          </fieldset>

          <Button
            variant="primary"
            size="md"
            className="mt-4 h-12 w-full text-[16px]"
            onClick={() => choose(role === "public" ? "regulator" : role)}
          >
            Continue as {role === "public" ? "regulator" : role}
            <ArrowRight size={18} />
          </Button>

          <button
            type="button"
            onClick={() => choose("public")}
            className="mt-6 flex w-full items-center gap-4 border-y border-line-strong py-4 text-left hover:bg-subtle"
          >
            <span className="flex-1">
              <span className="block text-[16px] font-semibold leading-6 text-blue-700">Or continue as public viewer</span>
              <span className="block text-[14px] leading-5 text-ink-2">
                Accounts and pipes by area, as ranges. Permits, wells and lead locations are hidden.
              </span>
            </span>
            <ArrowRight size={20} className="shrink-0 text-blue-700" />
          </button>

          <Link href="/accounts" className="mt-2 inline-flex min-h-11 items-center text-[15px] font-semibold text-blue-700 underline-offset-4 hover:underline">
            Skip to accounts
          </Link>
        </div>
      </main>

      <aside className="flex flex-col justify-between gap-8 bg-navy-900 px-4 py-8 text-white md:px-8 lg:pb-12 lg:pt-0">
        <p className="max-w-[56ch] text-[16px] leading-6 text-blue-100 lg:text-[17px] lg:leading-[26px]">
          Each role sees the tool it needs. Permit and well records stay with the ESDM office; public views show areas,
          ranges and land-use classes only.
        </p>
        <ul className="space-y-3 text-[15px] leading-6 text-blue-100">
          <li className="flex items-center gap-3">
            <Badge tone="blue" className="w-[104px] shrink-0 justify-center">Validated</Badge> passed a test with its pass mark set in advance
          </li>
          <li className="flex items-center gap-3">
            <Badge tone="amber" className="w-[104px] shrink-0 justify-center">Not validated</Badge> our estimate, with no independent check yet
          </li>
        </ul>
      </aside>
    </div>
  );
}
