"use client";

import { useState } from "react";
import Link from "next/link";
import { BUSINESS_PLANS } from "@/lib/business-facts";
import { Ms, SECTION, cx } from "./ui";

// Business per-seat pricing: set these once decided. The price line stays hidden while null.
const ENT_SEAT_PRICE: number | null = null;
const ENT_MIN_SEATS: number | null = null;

const ENT_FEATURES = ["Admin console and usage reports", "Custom roles with per-role limits", "Choose which AI models to allow", "GST invoice for input tax credit", "Data stored in India", "No training on your data", "Admins see usage, not conversations", "Dedicated account manager"];

const TRUST: [string, string][] = [["lock", "Secure payments by Cashfree"], ["event_repeat", "Cancel anytime"], ["receipt_long", "GST invoice with every payment"], ["shield_lock", "No training on your data"]];

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const CHIP = "flex h-6 items-center rounded-full bg-(--accent-soft) px-[9px] text-xs font-semibold text-(--accent-ink)";
const TICK = "flex size-5 shrink-0 items-center justify-center rounded-full bg-(--text) text-(--bg)";

export function Plans() {
  const [yearly, setYearly] = useState(false);

  return (
    <section id="plans" className={cx(SECTION, "border-t border-(--border)")}>
      <div className="mx-auto flex max-w-[1200px] flex-col gap-[clamp(28px,4vw,44px)]">
        <div data-reveal className="flex flex-col items-center gap-[18px] text-center">
          <span className="flex h-11 items-center gap-2.5 rounded-full border border-(--border-strong) bg-(--surface) pr-5 pl-4 text-base font-medium">
            <span className="size-3 rounded-full bg-(--border-strong)" />Pricing
          </span>
          <h2 className="m-0 max-w-[720px] text-[clamp(32px,4.6vw,52px)] leading-[1.1] font-semibold tracking-[-.035em] text-balance">Start free. Upgrade when it pays for itself.</h2>
          <p className="m-0 max-w-[560px] text-[17px] leading-[1.55] text-(--muted) text-pretty">Every AI model, plus project folders, context memory and exports to PDF, Word and Excel. Individual plan prices are shown before 18% GST.</p>
          <div role="tablist" aria-label="Billing period" className="mt-1.5 flex gap-1 rounded-full border border-(--border) bg-(--surface) p-1">
            {[false, true].map((y) => (
              <button
                key={String(y)}
                type="button"
                role="tab"
                aria-selected={yearly === y}
                onClick={() => setYearly(y)}
                className={cx("flex h-10 cursor-pointer items-center gap-2 rounded-full border-0 pl-5 text-[14.5px] font-medium transition-colors", y ? "pr-2" : "pr-5", yearly === y ? "bg-(--text) text-(--bg)" : "bg-transparent text-(--muted)")}
              >
                {y ? "Yearly" : "Monthly"}
                {y && <span className={CHIP}>Up to 20% off</span>}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <div className="absolute inset-x-0 top-8 bottom-8 hidden rounded-[28px] border border-(--border) bg-(--surface) min-[1040px]:block" />
          <div className="cl-noscroll relative grid items-stretch max-[1039px]:-mx-[clamp(16px,4vw,32px)] max-[1039px]:snap-x max-[1039px]:snap-mandatory max-[1039px]:auto-cols-[84%] max-[1039px]:grid-flow-col max-[1039px]:gap-4 max-[1039px]:overflow-x-auto max-[1039px]:scroll-pl-4 max-[1039px]:px-[clamp(16px,4vw,32px)] max-[1039px]:pt-4 max-[1039px]:pb-2 min-[600px]:max-[1039px]:auto-cols-[360px] min-[1040px]:grid-cols-3">
            {BUSINESS_PLANS.map((p) => {
              const showSave = yearly && p.monthly > 0;
              const price = !p.monthly ? "Free" : inr(showSave ? Math.round(p.yearly / 12) : p.monthly);
              const billed = !p.monthly ? "No card needed" : showSave ? `Billed ${inr(p.yearly)} per year, plus GST` : "Billed monthly, plus GST";
              return (
                <div
                  key={p.label}
                  className={cx(
                    "relative flex min-w-0 snap-start flex-col rounded-3xl px-6 py-8",
                    p.featured
                      ? "border-[1.5px] border-(--accent) bg-(--surface) shadow-[0_28px_56px_-28px_color-mix(in_oklch,var(--accent)_45%,transparent),0_2px_8px_rgba(24,22,29,.05)] min-[1040px]:px-10 min-[1040px]:pt-14 min-[1040px]:pb-12"
                      : "border border-(--border) bg-(--surface) min-[1040px]:rounded-none min-[1040px]:border-0 min-[1040px]:bg-transparent min-[1040px]:px-12 min-[1040px]:pt-[88px] min-[1040px]:pb-20",
                  )}
                >
                  {p.featured && (
                    <span className="absolute -top-[13px] left-1/2 flex h-[26px] -translate-x-1/2 items-center gap-1.5 rounded-full border border-(--accent) bg-(--surface) px-3 text-[11.5px] font-semibold tracking-[.06em] whitespace-nowrap text-(--accent) uppercase">
                      <Ms name="auto_awesome" className="text-[14px]" />Most popular
                    </span>
                  )}
                  <h3 className={cx("m-0 text-[12.5px] font-semibold tracking-[.08em] uppercase", p.featured ? "text-(--accent)" : "text-(--muted)")}>{p.label}</h3>
                  <span className="mt-[18px] flex flex-wrap items-baseline gap-1.5">
                    <span className="text-[clamp(40px,4.4vw,50px)] leading-none font-bold tracking-[-.035em] tabular-nums">{price}</span>
                    {p.monthly > 0 && <span className="text-[14.5px] text-(--muted)">/seat/month</span>}
                    {showSave && <s className="text-base text-(--faint) tabular-nums">{inr(p.monthly)}</s>}
                  </span>
                  <span className="mt-2.5 flex min-h-6 flex-wrap items-center gap-2">
                    <span className="text-[13.5px] text-(--muted)">{billed}</span>
                    {showSave && <span className={CHIP}>Save {inr(p.monthly * 12 - p.yearly)} a year</span>}
                  </span>
                  <span className="mt-4 min-h-11 text-[14.5px] leading-normal text-(--muted) text-pretty">{p.desc}</span>
                  <Link href="/login" className={cx("mt-6 flex h-[46px] items-center justify-center rounded-full border text-[14.5px] font-medium hover:opacity-90", p.featured ? "border-(--text) bg-(--text) text-(--bg)" : "border-(--border) bg-(--sunken) text-(--text)")}>
                    {p.cta}
                  </Link>
                  <div className={cx("my-7 h-px min-[1040px]:mt-14", p.featured ? "bg-[color-mix(in_oklch,var(--accent)_30%,transparent)]" : "bg-(--border)")} />
                  <div className="flex flex-col gap-4">
                    {p.features.map((f, i) => (
                      <span key={f} className="flex items-start gap-3">
                        <span className={cx(TICK, "mt-px")}><Ms name="check" className="text-[15px] font-semibold" /></span>
                        <span className={cx("text-[14.5px] leading-[1.4]", i === 0 && "font-semibold")}>{f}</span>
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div data-reveal className="flex flex-wrap items-center gap-x-12 gap-y-7 rounded-[28px] border border-(--border) bg-(--surface) px-[clamp(24px,4vw,48px)] py-[clamp(28px,4vw,44px)]">
          <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-3.5">
            <span className="text-[12.5px] font-semibold tracking-[.08em] text-(--muted) uppercase">Business</span>
            <h3 className="m-0 text-[clamp(32px,3.6vw,42px)] leading-none font-bold tracking-[-.035em]">Per-seat plan</h3>
            {ENT_SEAT_PRICE != null && (
              <span className="text-base font-semibold text-(--accent-ink)">
                Starting at {inr(ENT_SEAT_PRICE)}/seat/month{ENT_MIN_SEATS ? ` · minimum ${ENT_MIN_SEATS} seats` : ""}, plus GST
              </span>
            )}
            <span className="max-w-[560px] text-[15px] leading-[1.55] text-(--muted) text-pretty">Everything in Pro for your whole team, with admin controls, GST invoices for input tax credit and a dedicated account manager.</span>
            <div className="mt-2.5 grid gap-x-12 gap-y-3.5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),max-content))]">
              {ENT_FEATURES.map((f) => (
                <span key={f} className="flex items-center gap-2.5 text-sm leading-[1.4]">
                  <span className={TICK}><Ms name="check" className="text-[15px] font-semibold" /></span>{f}
                </span>
              ))}
            </div>
          </div>
          <div className="flex flex-[0_1_280px] flex-col gap-2.5">
            <a href="#demo" className="flex h-[50px] items-center justify-center gap-2 rounded-full bg-(--text) px-6 text-[15px] font-medium text-(--bg) hover:opacity-90">
              Contact us<Ms name="arrow_forward" className="text-[18px]" />
            </a>
            <span className="text-center text-[13px] text-(--muted)">Tell us about your team and we’ll put a plan together.</span>
          </div>
        </div>

        <div data-reveal className="flex flex-col items-center gap-2.5 text-center">
          <div className="mb-2.5 flex flex-wrap justify-center gap-x-8 gap-y-3">
            {TRUST.map(([icon, text]) => (
              <span key={text} className="flex items-center gap-2 text-[14.5px] font-medium"><Ms name={icon} className="text-[19px] text-(--accent)" />{text}</span>
            ))}
          </div>
          <p className="m-0 max-w-[680px] text-sm leading-[1.65] text-(--muted) text-pretty">
            By subscribing, you agree to our <Link href="/terms" className="text-(--text) underline underline-offset-[3px]">Terms of Use</Link>. Message counts are estimates for an average chat on standard models. Advanced models, images and long documents use more of your monthly allowance, and fair use applies to all plans. See the Terms for full billing details.
          </p>
        </div>
      </div>
    </section>
  );
}
