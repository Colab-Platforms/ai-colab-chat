"use client";

import { LogoDot, Ms, SECTION, SectionIntro, cx } from "./ui";
import { FEATURES, PROVIDERS, type Setup } from "./setup";

const POINTS: [string, string, string][] = [
  ["toggle_on", "Pick only the features you need", "Turn off what you don’t use, like video, and the plan costs less."],
  ["tune", "Choose your AI models", "Allow only the models your team should use."],
  ["smart_toy", "Build company assistants", "Give the AI your brand voice, policies and playbooks."],
];

export function Customize({ setup }: { setup: Setup }) {
  const on = FEATURES.filter((f) => setup.features[f.key]);
  const saved = 100 - on.reduce((sum, f) => sum + f.weight, 0);

  return (
    <section id="customize" className={SECTION}>
      <div className="mx-auto grid max-w-[1200px] items-center gap-[clamp(32px,5vw,64px)] [grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr))]">
        <div data-reveal className="flex flex-col gap-6">
          <SectionIntro eyebrow="Fully customizable" title="Set it up the way your company works" text="Every business plan is configured to your requirements. Tell us what you need and we'll shape the workspace around it." />
          <div className="flex flex-col max-[599px]:hidden">
            {POINTS.map(([icon, title, text]) => (
              <div key={title} className="flex gap-3.5 border-t border-(--border) py-3.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-(--accent-soft) text-(--accent)"><Ms name={icon} className="text-[20px]" /></span>
                <span className="flex flex-col gap-[3px]">
                  <span className="text-[15.5px] font-semibold">{title}</span>
                  <span className="text-sm leading-normal text-(--muted)">{text}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div data-reveal className="overflow-hidden rounded-[22px] border border-(--border) bg-(--surface) shadow-(--pop)">
          <div className="flex h-[52px] items-center gap-2.5 border-b border-(--border) px-[18px]">
            <Ms name="admin_panel_settings" className="text-[19px] text-(--muted)" />
            <span className="flex-1 text-sm font-semibold">Workspace settings</span>
          </div>
          <div className="flex flex-col gap-[22px] p-[18px]">
            <div className="flex flex-col gap-2.5">
              <span className="flex justify-between text-[12.5px] font-semibold text-(--muted)">
                <span>Features your team needs</span>
                <span className="font-medium text-(--faint)">{on.length} of {FEATURES.length} on</span>
              </span>
              <div className="grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(170px,1fr))]">
                {FEATURES.map((f) => {
                  const active = setup.features[f.key];
                  const locked = f.key === "chat";
                  return (
                    <button
                      key={f.key}
                      type="button"
                      aria-pressed={active}
                      title={locked ? "Included in every plan" : undefined}
                      onClick={() => setup.toggleFeature(f.key)}
                      className={cx("flex h-[46px] items-center gap-2.5 rounded-xl border px-3 text-left text-(--text) transition-all", active ? "border-(--border-strong) bg-(--surface)" : "border-(--border) bg-(--sunken)", locked ? "cursor-default" : "cursor-pointer")}
                    >
                      <span className={cx("flex size-[26px] shrink-0 items-center justify-center rounded-lg text-white", !active && "opacity-45")} style={{ background: f.color }}>
                        <Ms name={f.icon} className="text-[16px]" />
                      </span>
                      <span className={cx("min-w-0 flex-1 truncate text-[13px] font-medium", !active && "opacity-45")}>{f.name}</span>
                      {locked ? (
                        <Ms name="lock" className="text-[16px] text-(--faint)" />
                      ) : (
                        <span className={cx("flex h-[18px] w-8 shrink-0 rounded-full p-0.5 transition-colors", active ? "bg-(--accent)" : "bg-(--border-strong)")}>
                          <span className={cx("size-3.5 rounded-full bg-white shadow-sm transition-[margin]", active ? "ml-3.5" : "ml-0")} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <span className={cx("-mt-2.5 flex items-center gap-2 text-[13px] font-medium", saved > 0 ? "text-(--ok)" : "text-(--muted)")}>
              <Ms name={saved > 0 ? "savings" : "check_circle"} className="text-[18px]" />
              {saved > 0 ? `About ${saved}% lower cost than every feature on` : "Every feature included"}
            </span>

            <div className="flex flex-col gap-2.5">
              <span className="flex justify-between text-[12.5px] font-semibold text-(--muted)">
                <span>AI providers your team can use</span>
                <span className="font-medium text-(--faint)">{setup.selected.length} of {PROVIDERS.length} on</span>
              </span>
              <div className="flex flex-wrap gap-2">
                {PROVIDERS.map((p) => {
                  const active = setup.providers[p.key];
                  return (
                    <button
                      key={p.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setup.toggleProvider(p.key)}
                      className={cx("flex h-10 cursor-pointer items-center gap-2 rounded-full border pr-3.5 pl-1.5 text-[13.5px] font-medium transition-all", active ? "border-(--accent) bg-(--accent-soft) text-(--accent-ink)" : "border-(--border) bg-(--surface) text-(--muted)")}
                    >
                      <LogoDot k={p.logo} size={28} icon={15} style={active ? undefined : { filter: "grayscale(1)", opacity: 0.55 }} />
                      {p.name}
                      {active && <Ms name="check" className="text-[16px] text-(--accent)" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <a href="#demo" className="flex h-[46px] items-center justify-center gap-2 rounded-xl bg-(--text) text-[14.5px] font-medium text-(--bg) hover:opacity-90">
              Request this setup<Ms name="arrow_downward" className="text-[18px]" />
            </a>
            <span className="-mt-3 text-center text-xs text-(--faint)">Your picks carry over to the form below.</span>
          </div>
        </div>
      </div>
    </section>
  );
}
