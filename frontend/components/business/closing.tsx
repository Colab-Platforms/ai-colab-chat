"use client";

import { useState } from "react";
import Link from "next/link";
import { BUSINESS_FAQ } from "@/lib/business-facts";
import { H2, Ms, SECTION, cx } from "./ui";

export function Faq() {
  const [open, setOpen] = useState(0);

  return (
    <section id="faq" className={cx(SECTION, "border-t border-(--border) bg-(--surface)")}>
      <div className="mx-auto flex max-w-[820px] flex-col gap-8">
        <h2 data-reveal className={cx(H2, "text-center")}>Questions</h2>
        <div className="flex flex-col">
          {BUSINESS_FAQ.map(([q, a], i) => (
            <div key={q} className="border-b border-(--border)">
              <button type="button" onClick={() => setOpen(open === i ? -1 : i)} aria-expanded={open === i} className="flex min-h-16 w-full cursor-pointer items-center gap-4 border-0 bg-transparent py-4 text-left text-[17px] font-medium text-(--text)">
                <span className="flex-1">{q}</span>
                <Ms name="add" className={cx("text-[22px] text-(--muted) transition-transform duration-200", open === i && "rotate-45")} />
              </button>
              {/* Always in the HTML so answers are crawlable. `hidden` only collapses it. */}
              <p hidden={open !== i} className="m-0 pr-10 pb-5 text-[15.5px] leading-[1.6] text-(--muted) text-pretty">{a}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Cta() {
  return (
    <section className="px-[clamp(16px,4vw,32px)] py-[clamp(48px,7vw,80px)]">
      <div data-reveal className="relative mx-auto flex max-w-[1200px] flex-wrap items-center gap-7 overflow-hidden rounded-[28px] border border-(--inv-border) bg-(--inv) px-[clamp(22px,5vw,64px)] py-[clamp(36px,6vw,72px)] text-(--inv-fg)">
        <div className="pointer-events-none absolute -top-[120px] -right-[120px] size-[420px] rounded-full [background:radial-gradient(circle,rgba(150,119,255,.45),rgba(150,119,255,0)_70%)]" />
        <div className="relative flex min-w-[min(100%,320px)] flex-1 flex-col gap-2.5">
          <h2 className="m-0 text-[clamp(28px,4vw,44px)] leading-[1.08] font-semibold tracking-[-.03em] text-balance">Give your team every AI model by next week</h2>
          <p className="m-0 text-base text-(--inv-muted)">Book a 30-minute demo. We&apos;ll tailor the plan to your team.</p>
        </div>
        <a href="#demo" className="relative flex h-[52px] items-center gap-2 rounded-[13px] bg-white px-6 text-base font-medium whitespace-nowrap text-[#18161D] hover:bg-[#EFEAFD]">
          Book a demo<Ms name="arrow_forward" className="text-[19px]" />
        </a>
      </div>
    </section>
  );
}

const FOOTER_LINKS: [string, string][] = [["#features", "Features"], ["#security", "Security"], ["#faq", "FAQ"], ["/login", "Sign in"], ["/privacy-policy", "Privacy Policy"], ["/terms", "Terms"]];

export function BusinessFooter() {
  return (
    <footer className="border-t border-(--border) px-[clamp(16px,4vw,32px)] pt-10 pb-12">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-x-8 gap-y-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/business-site/logos/colab-light.webp" alt="Colab Platforms AI" className="h-10 w-auto dark:hidden" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/business-site/logos/colab-dark.webp" alt="Colab Platforms AI" className="hidden h-10 w-auto dark:block" />
        <div className="flex-1" />
        <nav className="flex flex-wrap gap-x-[22px] text-sm">
          {FOOTER_LINKS.map(([href, label]) => (
            <Link key={href} href={href} className="flex min-h-11 items-center text-(--muted) hover:text-(--text)">{label}</Link>
          ))}
        </nav>
        <span className="w-full text-[13px] text-(--faint)">© 2026 ColabPlatforms. All rights reserved.</span>
      </div>
    </footer>
  );
}
