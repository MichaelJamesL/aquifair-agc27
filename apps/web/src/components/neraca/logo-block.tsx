import Image from "next/image";
import Link from "next/link";

/** The white logo block at the left of every header. One component, so it stays put from page to page. */
export function LogoBlock() {
  return (
    <Link href="/" className="flex h-[var(--bar-h)] w-fit shrink-0 items-center bg-surface px-3 md:px-5">
      <Image src="/AquiFair_logo_for_light_bg.png" alt="AquiFair home" width={108} height={28} preload className="max-md:w-[92px]" />
    </Link>
  );
}
