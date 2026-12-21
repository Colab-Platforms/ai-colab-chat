"use client";

import { useState } from "react";
import { H2, LogoDot, Ms, SECTION, cx } from "./ui";

type Card = [icon: string, tool: string, prompt: string, model: string, logo: string];

const DEPARTMENTS: { icon: string; label: string; cards: Card[] }[] = [
  { icon: "campaign", label: "Sales & Marketing", cards: [
    ["mail", "Chat", "Write five cold emails for CFOs at mid-size logistics firms, each under 90 words.", "Claude Opus 5", "anthropic"],
    ["image", "Image Studio", "Create four Instagram visuals for our Diwali sale in our brand colours.", "GPT Image 1.5", "openai"],
    ["movie", "Video Studio", "Turn this product photo into a 5-second rotating hero clip.", "Kling", "kling"],
  ] },
  { icon: "code", label: "Product & Tech", cards: [
    ["view_column", "Compare", "Review this API design and list breaking changes. Compare GPT and DeepSeek.", "DeepSeek V4 Pro", "deepseek"],
    ["description", "Documents", "Write a PRD for bulk invoice upload from these call notes.", "GPT-5.4", "openai"],
    ["travel_explore", "Web search", "What changed in the latest RBI payment aggregator guidelines?", "Perplexity Sonar", "perplexity"],
  ] },
  { icon: "account_balance", label: "Finance & Ops", cards: [
    ["table_chart", "Documents", "Build an XLSX cash-flow forecast for the next two quarters from this ledger.", "GPT-5.4", "openai"],
    ["gavel", "Assistant", "Flag risky clauses in this vendor contract and suggest safer wording.", "Claude Opus 5", "anthropic"],
    ["slideshow", "Documents", "Make a 10-slide monthly ops review from these three reports.", "Gemini 3.8 Flash", "gemini"],
  ] },
  { icon: "support_agent", label: "HR & Support", cards: [
    ["badge", "Chat", "Draft a remote-work policy for a 60-person team in Bengaluru.", "Claude Opus 5", "anthropic"],
    ["forum", "Assistant", "Reply to this angry customer email in our support tone, offering a refund.", "GPT-5.4", "openai"],
    ["translate", "Chat", "Translate our onboarding guide into Hindi and Tamil.", "Gemini 3.8 Flash", "gemini"],
  ] },
];

export function UseCases() {
  const [dept, setDept] = useState(0);

  return (
    <section id="usecases" className={cx(SECTION, "border-y border-(--border) bg-(--surface)")}>
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8">
        <h2 data-reveal className={cx(H2, "mx-auto max-w-[760px] text-center")}>What your teams will do with it on day one</h2>

        <div role="tablist" className="cl-noscroll -mx-4 flex gap-1.5 overflow-x-auto px-4 py-0.5 min-[860px]:justify-center">
          {DEPARTMENTS.map((d, i) => (
            <button
              key={d.label}
              type="button"
              role="tab"
              aria-selected={i === dept}
              onClick={() => setDept(i)}
              className={cx("flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-all", i === dept ? "border-(--text) bg-(--text) text-(--bg)" : "border-(--border) bg-(--surface) text-(--text)")}
            >
              <Ms name={d.icon} className="text-[18px]" />{d.label}
            </button>
          ))}
        </div>

        {/* Every department stays in the HTML so all examples are crawlable. */}
        {DEPARTMENTS.map((d, i) => (
          <div key={d.label} hidden={i !== dept}>
            <div className="biz-car grid gap-3 min-[600px]:max-[899px]:grid-cols-1 min-[900px]:grid-cols-3">
              {d.cards.map(([icon, tool, prompt, model, lg]) => (
                <div key={prompt} className="flex flex-col gap-4 rounded-[18px] border border-(--border) bg-(--bg) p-5 transition hover:-translate-y-0.5 hover:border-(--border-strong)">
                  <span className="flex items-center gap-2 text-xs font-semibold text-(--muted)">
                    <span className="flex size-7 items-center justify-center rounded-lg bg-(--accent-soft) text-(--accent)"><Ms name={icon} className="text-[16px]" /></span>
                    {tool}
                  </span>
                  <span className="flex-1 text-[15.5px] leading-normal text-pretty">“{prompt}”</span>
                  <span className="flex items-center gap-1.5 text-xs text-(--faint)"><LogoDot k={lg} size={18} icon={10} />{model}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
