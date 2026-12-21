"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { LogoDot, Ms, cx } from "./ui";

const NAV: { icon: string; label: string; on?: boolean; chevron?: boolean; badge?: "New" | "Beta" }[] = [
  { icon: "folder", label: "Projects" },
  { icon: "support_agent", label: "Specialists", chevron: true },
  { icon: "smart_toy", label: "Agents", chevron: true },
  { icon: "description", label: "Documents" },
  { icon: "image", label: "Image Studio", on: true },
  { icon: "movie", label: "Video Studio", badge: "New" },
  { icon: "inventory_2", label: "Assets" },
  { icon: "star", label: "Starred" },
  { icon: "graphic_eq", label: "Voice chats", badge: "Beta" },
];

const MARQUEE: [string, string][] = [
  ["openai", "OpenAI"], ["anthropic", "Anthropic"], ["gemini", "Gemini"], ["deepseek", "DeepSeek"], ["mistral", "Mistral"], ["qwen", "Qwen"],
  ["perplexity", "Perplexity"], ["nvidia", "NVIDIA"], ["moonshot", "Kimi"], ["cohere", "Cohere"], ["zhipu", "GLM"], ["gemma", "Gemma"],
  ["flux", "Flux"], ["ideogram", "Ideogram"], ["recraft", "Recraft"], ["kling", "Kling"], ["hailuo", "Hailuo"], ["minimax", "MiniMax"],
];

/** A static picture of the product, drawn in HTML. Decorative, so hidden from screen readers. */
function ProductMock() {
  const ref = useRef<HTMLDivElement>(null);

  // Tilt back at the top of the page and flatten as it scrolls into view.
  useEffect(() => {
    const on = () => {
      const el = ref.current;
      if (!el) return;
      if (window.innerWidth < 860) {
        el.style.transform = "none";
        return;
      }
      const k = Math.max(0, Math.min(1, (el.getBoundingClientRect().top - 80) / (window.innerHeight * 0.6)));
      el.style.transform = `perspective(2200px) rotateX(${(k * 9).toFixed(2)}deg) scale(${(1 - k * 0.03).toFixed(3)})`;
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      window.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
    };
  }, []);

  const floatCard = "absolute z-[3] hidden min-[1480px]:flex items-center gap-2.5 rounded-[14px] border border-(--border) bg-(--surface) py-2.5 pr-3.5 pl-2.5 text-left shadow-(--pop)";

  return (
    <div aria-hidden="true" className="relative mt-[clamp(20px,4vw,44px)] w-full max-w-[1080px] max-[859px]:max-w-[330px]">
      <div ref={ref} className="relative z-[2] origin-top overflow-hidden rounded-[18px] border border-(--border) bg-(--surface) text-left shadow-(--pop) transition-transform duration-100 ease-linear max-[859px]:rounded-[30px]">
        <div className="flex h-10 items-center gap-2 border-b border-(--border) bg-(--sunken) px-3.5 max-[859px]:hidden">
          {[0, 1, 2].map((i) => <span key={i} className="size-2.5 rounded-full bg-(--chrome)" />)}
          <span className="mx-auto flex h-6 max-w-[340px] flex-1 items-center justify-center gap-1.5 rounded-[7px] border border-(--border) bg-(--surface) text-[11.5px] text-(--faint)">
            <Ms name="lock" className="text-[13px]" />colabplatforms.ai
          </span>
        </div>

        <div className="relative flex aspect-[16/10] w-full overflow-hidden bg-(--bg) max-[859px]:aspect-[390/780]">
          <div className="flex w-[208px] shrink-0 flex-col gap-2 overflow-hidden border-r border-(--border) bg-(--sunken) px-2.5 pt-3 pb-2 max-[859px]:hidden">
            <span className="flex items-center gap-2 pr-1 pl-1.5">
              <span className="flex size-6 items-center justify-center rounded-[7px] border border-(--border) bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons/Colab%20Infinite.png" alt="" className="h-auto w-5" />
              </span>
              <span className="flex-1 truncate text-[12.5px] font-semibold tracking-[-.01em]">Colab Platforms AI</span>
              <Ms name="left_panel_close" className="text-[18px] text-(--faint)" />
            </span>
            <span className="flex gap-[5px]">
              <span className="flex h-8 flex-1 items-center gap-[7px] rounded-[9px] border border-(--border) bg-(--surface) px-[9px] text-[12.5px] font-medium">
                <Ms name="edit_square" className="text-[16px] text-(--accent)" />New chat
              </span>
              <span className="flex h-8 items-center gap-[3px] rounded-[9px] border border-(--border) bg-(--surface) px-[7px] text-(--muted)">
                <Ms name="search" className="text-[16px]" /><span className="font-mono text-[9.5px] text-(--faint)">⌘K</span>
              </span>
            </span>
            <div className="flex flex-col gap-px">
              {NAV.map((n) => (
                <span key={n.label} className={cx("flex h-7 items-center gap-[9px] rounded-lg px-[9px] text-[12.5px]", n.on && "bg-(--surface) font-medium")}>
                  <Ms name={n.icon} className={cx("text-[17px]", n.on ? "text-(--accent)" : "text-(--muted)")} />
                  <span className="flex-1">{n.label}</span>
                  {n.chevron && <Ms name="expand_more" className="-rotate-90 text-[16px] text-(--faint)" />}
                  {n.badge && (
                    <span className={cx("rounded-[5px] px-[5px] py-px text-[9.5px] font-semibold", n.badge === "New" ? "bg-(--accent-soft) text-(--accent-ink)" : "bg-(--sunken) text-(--muted)")}>{n.badge}</span>
                  )}
                </span>
              ))}
            </div>
            <div className="flex flex-col gap-px border-t border-(--border) pt-1.5">
              <span className="px-[9px] py-1 text-[11px] font-medium text-(--faint)">Today</span>
              <span className="flex h-7 items-center overflow-hidden rounded-lg bg-(--surface) px-[9px] text-[12.5px] font-medium whitespace-nowrap">Menu photo for our new café</span>
              <span className="flex h-7 items-center overflow-hidden px-[9px] text-[12.5px] whitespace-nowrap">Weekend offer caption ideas</span>
            </div>
            <span className="mt-auto flex items-center gap-[9px] p-1.5">
              <span className="flex size-7 items-center justify-center rounded-full bg-(--accent-soft) text-[12.5px] font-semibold text-(--accent-ink)">R</span>
              <span className="flex flex-col"><span className="text-[12.5px] font-medium">Rohit</span><span className="text-[11px] text-(--faint)">Plus plan</span></span>
            </span>
          </div>

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex h-[52px] shrink-0 items-center gap-2 border-b border-(--border) px-3 max-[859px]:h-12">
              <Ms name="menu" className="text-[22px] min-[860px]:!hidden" />
              <span className="flex h-8 items-center gap-[7px] rounded-[9px] pr-2 pl-[9px] text-[13px] font-medium">
                <LogoDot k="openai" size={18} icon={11} />GPT Image 1.5<Ms name="expand_more" className="text-[17px] text-(--faint)" />
              </span>
              <span className="flex-1" />
              <Ms name="ios_share" className="text-[19px] text-(--muted)" />
              <Ms name="more_horiz" className="text-[19px] text-(--muted)" />
            </div>
            <div className="mx-auto flex min-h-0 w-full max-w-[720px] flex-1 flex-col justify-center gap-6 px-12 py-7 max-[859px]:gap-[18px] max-[859px]:px-4 max-[859px]:py-5">
              <span className="max-w-[85%] self-end rounded-[18px_18px_4px_18px] bg-(--accent-soft) px-[18px] py-3 text-base leading-[1.45] max-[859px]:px-3.5 max-[859px]:py-2.5 max-[859px]:text-sm">
                A menu photo for our new café, warm natural light
              </span>
              <div className="flex flex-col gap-3 max-[859px]:gap-2.5">
                <span className="flex items-center gap-2 text-sm font-semibold max-[859px]:text-[12.5px]">
                  <LogoDot k="openai" size={26} icon={15} />GPT Image 1.5
                </span>
                <span className="text-base leading-[1.45] max-[859px]:text-sm">Here’s your photo. You can edit it or download it.</span>
                <span className="aspect-[16/10] w-[min(100%,min(340px,32vw))] rounded-xl border border-(--border) bg-(--sunken) bg-cover bg-center max-[859px]:w-[220px]" style={{ backgroundImage: "url(/business-site/media/image-templates/breakfast-flat-lay.jpg)" }} />
              </div>
              <div className="flex h-[50px] items-center gap-2 rounded-[14px] border border-(--border) bg-(--surface) pr-1.5 pl-4 max-[859px]:h-11">
                <span className="flex-1 text-sm text-(--faint) max-[859px]:text-[12.5px]">Ask for changes…</span>
                <span className="flex size-[38px] items-center justify-center rounded-full bg-(--accent) text-white max-[859px]:size-8">
                  <Ms name="arrow_upward" className="text-[18px]" />
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="absolute bottom-[60px] left-[-140px] z-[3] hidden min-[1480px]:block [animation:biz-float_6s_ease-in-out_infinite]">
        <div className={cx(floatCard, "!static")}>
          <span className="flex size-9 items-center justify-center rounded-[10px] bg-[color-mix(in_oklch,oklch(0.62_0.17_30)_16%,transparent)] text-[oklch(0.62_0.17_30)]"><Ms name="slideshow" className="text-[20px]" /></span>
          <span className="flex flex-col gap-px">
            <span className="text-[12.5px] font-semibold">Q3-board-review.pptx</span>
            <span className="flex items-center gap-[3px] text-[11.5px] text-(--ok)"><Ms name="check_circle" className="text-[14px]" />Document ready · 12 slides</span>
          </span>
        </div>
      </div>
      <div className="absolute top-[90px] right-[-140px] z-[3] hidden min-[1480px]:block [animation:biz-float_7s_ease-in-out_1.2s_infinite]">
        <div className={cx(floatCard, "!static")}>
          <span className="flex size-9 items-center justify-center rounded-[10px] bg-(--accent-soft) text-(--accent)"><Ms name="movie" className="text-[20px]" /></span>
          <span className="flex flex-col gap-px">
            <span className="text-[12.5px] font-semibold">Product clip · 0:05</span>
            <span className="flex items-center gap-[3px] text-[11.5px] text-(--ok)"><Ms name="check_circle" className="text-[14px]" />Video generated</span>
          </span>
        </div>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <>
      <section id="top" className="px-[clamp(16px,4vw,32px)] pt-[clamp(112px,11vw,152px)] pb-[clamp(56px,8vw,100px)] [background:radial-gradient(60%_50%_at_50%_0%,var(--glow)_0%,var(--glow0)_70%),radial-gradient(circle_at_1px_1px,var(--dots)_1px,transparent_0)_0_0/24px_24px]">
        <div className="mx-auto flex max-w-[1200px] flex-col items-center gap-[22px] text-center">
          <a href="#features" className="flex flex-col items-center gap-4 text-(--text) hover:text-(--accent)">
            <span className="flex items-center gap-2.5">
              {["openai", "anthropic", "gemini", "deepseek", "mistral"].map((k) => (
                <LogoDot key={k} k={k} size={44} icon={24} className="rounded-full !border-0 shadow-[0_2px_10px_rgba(60,40,140,.14)]" />
              ))}
              <span className="flex size-12 items-center justify-center rounded-full bg-(--accent) text-sm font-semibold text-white shadow-[0_4px_14px_rgba(90,60,200,.35)]">+25</span>
            </span>
            <span className="flex items-center gap-2 text-[17px] font-medium whitespace-nowrap">
              30+ AI models, one workspace<Ms name="arrow_forward" className="text-[18px] text-(--accent)" />
            </span>
          </a>
          <h1 className="m-0 max-w-[900px] text-[clamp(38px,6.6vw,78px)] leading-[1.02] font-semibold tracking-[-.04em] text-balance">
            Every top AI model, <span className="text-(--accent)">one workspace</span> for your whole team
          </h1>
          <p className="m-0 max-w-[620px] text-[clamp(16px,1.7vw,19px)] leading-[1.55] text-(--muted) text-pretty">
            Give your team the world’s best AI in one simple workspace. Write, research and create faster, with one login and one bill.
          </p>
          <div className="flex flex-wrap justify-center gap-2.5">
            <a href="#demo" className="flex h-[50px] items-center gap-2 rounded-[13px] bg-(--accent) px-[22px] text-[15.5px] font-medium text-white shadow-[0_10px_24px_-10px_rgba(106,69,217,.7)] hover:bg-(--accent-hover)">
              Book a demo<Ms name="arrow_forward" className="text-[19px]" />
            </a>
            <Link href="/login" className="flex h-[50px] items-center rounded-[13px] border border-(--border) bg-(--surface) px-[22px] text-[15.5px] font-medium text-(--text) hover:border-(--border-strong)">
              Try Colab Platforms AI free
            </Link>
          </div>
          <ProductMock />
        </div>
      </section>

      <section className="pt-2 pb-[clamp(48px,7vw,80px)]">
        <p className="m-0 mb-[22px] px-4 text-center text-[13.5px] text-(--faint)">Models from the labs your team already relies on</p>
        <div className="relative overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_10%,#000_90%,transparent)]">
          <div className="biz-marquee flex w-max gap-3 [animation:cl-marq_40s_linear_infinite]">
            {[...MARQUEE, ...MARQUEE].map(([k, name], i) => (
              <span key={i} aria-hidden={i >= MARQUEE.length || undefined} className="flex h-[52px] items-center gap-2.5 rounded-[14px] border border-(--border) bg-(--surface) pr-5 pl-3 text-[14.5px] font-medium whitespace-nowrap">
                <LogoDot k={k} size={30} icon={18} className="rounded-[9px]" />{name}
              </span>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
