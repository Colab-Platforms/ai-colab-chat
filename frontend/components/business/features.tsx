"use client";

import { useEffect, useState } from "react";
import { useTheme } from "@/context/theme-context";
import { H2, EYEBROW, Ms, SECTION, cx } from "./ui";

const TABS: [string, string, string, string][] = [
  ["docs", "description", "Documents", "Turn notes and files into PDFs, decks, docs and spreadsheets."],
  ["images", "image", "Image Studio", "Product shots, ads and social visuals from top image models."],
  ["video", "movie", "Video Studio", "Short clips from a prompt or your reference images."],
  ["specialists", "support_agent", "Specialists", "Expert advisors for legal, writing and finance, plus your own."],
  ["agents", "smart_toy", "Agents", "Build working apps and websites with live code and preview."],
  ["projects", "folder", "Projects", "Chats and files under one shared brief."],
];

/** Screenshot tabs that advance on their own until the visitor picks one. */
function Showcase() {
  const { theme } = useTheme();
  const [{ tab, progress }, setPlay] = useState({ tab: 0, progress: 0 });
  const [paused, setPaused] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [seen, setSeen] = useState<number[]>([0]);
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (paused || stopped || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = setInterval(() => {
      setPlay((s) => {
        const next = s.progress + 0.0085;
        return next < 1 ? { tab: s.tab, progress: next } : { tab: (s.tab + 1) % TABS.length, progress: 0 };
      });
    }, 60);
    return () => clearInterval(timer);
  }, [paused, stopped]);

  // Only fetch a screenshot once its tab has been shown.
  if (!seen.includes(tab)) setSeen([...seen, tab]);

  const src = (k: string) => `/business-site/feat/${k}-${theme}.webp?v=2`;

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="grid grid-cols-1 items-center gap-[clamp(24px,4vw,48px)] min-[1100px]:grid-cols-[minmax(260px,320px)_minmax(0,1fr)]"
    >
      <div className="cl-noscroll flex gap-2 max-[1099px]:-mx-4 max-[1099px]:overflow-x-auto max-[1099px]:px-4 max-[1099px]:py-0.5 min-[1100px]:flex-col">
        {TABS.map(([k, icon, title, desc], i) => {
          const on = i === tab;
          return (
            <button
              key={k}
              type="button"
              aria-pressed={on}
              onClick={() => {
                setStopped(true);
                setPlay({ tab: i, progress: 0 });
              }}
              className={cx(
                "relative flex shrink-0 cursor-pointer flex-col gap-2 overflow-hidden rounded-2xl border px-4 py-3.5 text-left text-(--text) transition-colors max-[1099px]:px-3.5 max-[1099px]:pt-2.5 max-[1099px]:pb-3",
                on ? "border-(--border-strong) bg-(--bg)" : "border-transparent bg-transparent hover:border-(--border-strong) max-[1099px]:border-(--border) max-[1099px]:bg-(--surface)",
              )}
            >
              <span className="flex items-center gap-2.5 text-base font-semibold whitespace-nowrap">
                <span className={cx("flex size-[34px] shrink-0 items-center justify-center rounded-[10px] transition-colors", on ? "bg-(--accent) text-white" : "bg-(--sunken) text-(--muted)")}>
                  <Ms name={icon} className="text-[19px]" />
                </span>
                {title}
              </span>
              <span className={cx("hidden pl-11 text-sm leading-normal text-(--muted) text-pretty", on && "min-[1100px]:block")}>{desc}</span>
              {on && !stopped && <span className="absolute bottom-0 left-0 h-[3px] bg-(--accent)" style={{ width: `${progress * 100}%` }} />}
            </button>
          );
        })}
      </div>

      <div className="flex min-w-0 flex-col items-center gap-3.5">
        <p className="m-0 self-stretch text-[15px] leading-[1.55] text-(--muted) min-[1100px]:hidden">{TABS[tab][3]}</p>
        <div className="w-full rounded-[18px] border border-(--border) p-[clamp(10px,2vw,22px)] [background:linear-gradient(160deg,var(--tint)_0%,var(--bg)_70%)] max-[859px]:rounded-[30px] max-[859px]:p-2">
          <div className="overflow-hidden rounded-xl border border-(--border) bg-(--bg) shadow-(--pop) max-[859px]:rounded-[22px]">
            <div className="relative aspect-[1056/660] w-full overflow-hidden">
              {!loaded[src(TABS[tab][0])] && (
                <div className="pointer-events-none absolute inset-0 flex gap-[4%] p-[6%]">
                  <span className="w-1/5 rounded-xl bg-(--sunken) [animation:biz-skel_1.4s_ease-in-out_infinite]" />
                  <span className="flex-1 rounded-xl bg-(--sunken) [animation:biz-skel_1.4s_ease-in-out_.2s_infinite]" />
                </div>
              )}
              {TABS.map(([k, , title], i) =>
                seen.includes(i) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={k}
                    src={src(k)}
                    alt={`Colab Platforms AI ${title}`}
                    decoding="async"
                    // A server-rendered image can finish before React attaches onLoad.
                    ref={(el) => {
                      if (el?.complete && !loaded[src(k)]) setLoaded((l) => ({ ...l, [src(k)]: true }));
                    }}
                    onLoad={() => setLoaded((l) => ({ ...l, [src(k)]: true }))}
                    className={cx("absolute inset-0 block h-full w-full object-cover object-left-top transition-opacity duration-500", i === tab && loaded[src(k)] ? "opacity-100" : "opacity-0")}
                  />
                ) : null,
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const CARD = "flex flex-col gap-4 rounded-[20px] border border-(--border) bg-(--bg) p-[22px] hover:border-(--border-strong)";

function CardText({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="m-0 text-base font-semibold">{title}</h3>
      <p className="m-0 text-sm leading-normal text-(--muted)">{text}</p>
    </div>
  );
}

const Cite = ({ n }: { n: number }) => (
  <span className="ml-1 inline-flex h-[17px] items-center rounded-[5px] bg-(--accent-soft) px-[5px] text-[10.5px] font-semibold text-(--accent-ink)">{n}</span>
);

const WAVE = [40, 70, 55, 90, 64, 80, 46, 96, 72];
const ASSETS: [string, string, string][] = [
  ["picture_as_pdf", "PDF", "oklch(0.62 0.17 30)"], ["image", "PNG", "oklch(0.62 0.15 300)"], ["article", "DOCX", "oklch(0.6 0.14 255)"],
  ["slideshow", "PPTX", "oklch(0.66 0.15 55)"], ["table_chart", "XLSX", "oklch(0.6 0.13 155)"], ["movie", "MP4", "oklch(0.6 0.05 280)"],
];
const CONTEXT: [string, string, string][] = [
  ["Global", "Our company is Acme Pvt Ltd, a B2B SaaS", "oklch(0.6 0.17 290)"],
  ["Project", "Launch date is Nov 15", "oklch(0.6 0.13 155)"],
  ["Chat", "Use the Q3 numbers from the board deck", "oklch(0.6 0.03 280)"],
];

export function Features() {
  return (
    <section id="features" className={cx(SECTION, "border-y border-(--border) bg-(--surface)")}>
      <div className="mx-auto flex max-w-[1200px] flex-col gap-[clamp(32px,5vw,56px)]">
        <div data-reveal className="flex max-w-[720px] flex-col gap-3.5">
          <span className={EYEBROW}>Features</span>
          <h2 className={H2}>Chat is just the start. Your team gets a full AI studio.</h2>
          <p className="m-0 text-[17px] leading-[1.55] text-(--muted) text-pretty">
            Documents, images, video, specialists, agents and projects live in the same workspace, so work moves from idea to finished file without switching tools.
          </p>
        </div>

        <Showcase />

        <div className="biz-car grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))]">
          <div data-reveal className={CARD}>
            <div className="flex h-[130px] flex-col gap-2 overflow-hidden rounded-[14px] border border-(--border) bg-(--surface) p-3.5 text-[12.5px] leading-normal">
              <span>GST on restaurant services is 5% without input tax credit<Cite n={1} />, unless the outlet is inside a hotel<Cite n={2} /></span>
              <div className="mt-auto flex gap-1.5 overflow-hidden whitespace-nowrap">
                {["cbic-gst.gov.in", "gstcouncil.gov.in"].map((d) => (
                  <span key={d} className="flex h-6 min-w-0 shrink items-center gap-1 overflow-hidden rounded-[7px] bg-(--sunken) px-[7px] text-[10.5px] text-(--muted)">
                    <Ms name="public" className="shrink-0 text-[13px]" /><span className="truncate">{d}</span>
                  </span>
                ))}
              </div>
            </div>
            <CardText title="Web search with sources" text="Live answers that cite where they came from." />
          </div>

          <div data-reveal className={CARD}>
            <div aria-hidden="true" className="flex h-[130px] items-center justify-center gap-[5px] rounded-[14px] border border-(--inv-border) bg-(--inv)">
              {Array.from({ length: 18 }, (_, i) => (
                <span key={i} className="w-[5px] origin-center rounded-[5px] bg-[#B7A6FF]" style={{ height: WAVE[i % 9], animation: `biz-wave 1.2s ease-in-out ${(i * 0.07).toFixed(2)}s infinite` }} />
              ))}
            </div>
            <CardText title="Voice chat" text="Talk it through out loud. Transcripts are saved like any chat." />
          </div>

          <div data-reveal className={CARD}>
            <div className="grid h-[130px] grid-cols-3 gap-2">
              {ASSETS.map(([icon, label, c]) => (
                <div key={label} className="flex flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-semibold" style={{ background: `color-mix(in oklch,${c} 14%,transparent)`, color: c }}>
                  <Ms name={icon} className="text-[26px]" />{label}
                </div>
              ))}
            </div>
            <CardText title="One asset library" text="Every file, image and video the team creates, in one place." />
          </div>

          <div data-reveal className={CARD}>
            <div className="flex h-[130px] flex-col justify-center gap-2 rounded-[14px] border border-(--border) bg-(--surface) p-3.5">
              {CONTEXT.map(([scope, text, c]) => (
                <span key={scope} className="flex min-w-0 items-center gap-2 text-[12.5px]">
                  <span className="flex h-5 shrink-0 items-center rounded-md px-[7px] text-[10.5px] font-semibold" style={{ background: `color-mix(in oklch,${c} 16%,transparent)`, color: c }}>{scope}</span>
                  <span className="truncate">{text}</span>
                </span>
              ))}
            </div>
            <CardText title="Shared context" text="Save facts once. Use them in every chat, a project or one chat." />
          </div>
        </div>
      </div>
    </section>
  );
}
