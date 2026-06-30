"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Hexagon } from "lucide-react";

import { WalletButton } from "@/components/wallet-button";

const LINKS = [
  { href: "/", label: "指挥中心" },
  { href: "/war-room", label: "决策战情室" },
  { href: "/ledger", label: "审计账本" },
];

export function SiteNav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-50">
      <div className="glass border-x-0 border-t-0">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-3">
            <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[var(--color-brand)] to-[var(--color-brand-2)] text-white shadow-lg">
              <Hexagon className="h-5 w-5" strokeWidth={2.5} />
            </span>
            <span className="flex flex-col leading-none">
              <span className="font-display text-lg font-bold tracking-display text-ink glow-text">
                HIVEMIND
              </span>
              <span className="text-[11px] font-medium uppercase tracking-[0.25em] text-haze">
                Autonomous Fund
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-4">
            <nav className="hidden items-center gap-1 sm:flex">
              {LINKS.map((link) => {
                const active =
                  link.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(link.href);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    className={`relative rounded-lg px-3 py-2 text-sm font-semibold transition-colors sm:px-4 ${
                      active
                        ? "text-[var(--color-brand)]"
                        : "text-ink-soft hover:text-ink"
                    }`}
                  >
                    {link.label}
                    {active && (
                      <span className="absolute inset-x-3 -bottom-[1px] h-[2px] rounded-full bg-gradient-to-r from-[var(--color-brand)] to-[var(--color-brand-2)]" />
                    )}
                  </Link>
                );
              })}
            </nav>
            <WalletButton />
          </div>
        </div>
      </div>
    </header>
  );
}
