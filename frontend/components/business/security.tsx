import type { ReactNode } from "react";
import { H2, Ms, SECTION, cx } from "./ui";

const CARD = "flex min-w-0 flex-col gap-5 rounded-[20px] border border-(--sec-line) bg-(--sec-card) p-6";
const PANEL = "border border-[#2F2A40] bg-[#1A1726]";
const STEP = "flex h-10 min-w-0 items-center justify-center gap-2 rounded-[11px] border border-[#3A3450] bg-[#2A2538] px-2.5 text-[13.5px] whitespace-nowrap";

function Head({ icon, title, text }: { icon: string; title: string; text: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="m-0 flex items-center gap-2.5 text-[17px] font-semibold">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[#2E2650] text-[#CBBBFF]"><Ms name={icon} className="text-[20px]" /></span>
        {title}
      </h3>
      <p className="m-0 text-[14.5px] leading-[1.55] text-[#B4B0BF] text-pretty">{text}</p>
    </div>
  );
}

const Arrow = () => (
  <span className="justify-self-center text-[#7E7894]">
    <Ms name="arrow_downward" className="text-[18px] min-[640px]:max-[999px]:-rotate-90" />
  </span>
);

const MEMBERS: [string, string, string, string, string][] = [
  ["RS", "Rohit Saundalkar", "Owner", "#7B5BE6", "bg-[rgba(183,166,255,.18)] text-[#CBBBFF]"],
  ["RK", "Rahul Kumar", "Admin", "#2E8A57", "bg-[rgba(127,216,168,.14)] text-[#7FD8A8]"],
  ["AM", "Aisha Mehta", "Member", "#C8412F", "bg-[#2A2538] text-[#B4B0BF]"],
];

export function Security() {
  return (
    <section id="security" className={cx(SECTION, "border-y border-(--sec-line) bg-(--sec) text-[#EDEBF2]")}>
      <div className="mx-auto flex max-w-[1200px] flex-col gap-[clamp(28px,4vw,44px)]">
        <div data-reveal className="flex flex-wrap items-end gap-x-10 gap-y-4">
          <div className="flex min-w-[min(100%,420px)] flex-1 flex-col gap-3.5">
            <span className="text-[13px] font-semibold tracking-[.06em] text-[#B7A6FF] uppercase">Security and control</span>
            <h2 className={H2}>Your data stays yours. You stay in charge.</h2>
          </div>
          <p className="m-0 flex-[0_1_380px] text-base leading-[1.55] text-[#B4B0BF] text-pretty">Admins decide who gets access, which models they can use and how much. Nothing your team shares is used to train AI models.</p>
        </div>

        <div className="biz-car grid gap-3 min-[600px]:max-[639px]:grid-cols-1 min-[640px]:grid-cols-2 min-[1000px]:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div data-reveal className={cx(CARD, "justify-between min-[640px]:max-[999px]:col-span-2 min-[1000px]:row-span-2")}>
            <Head icon="shield_lock" title="No training on your data" text="Prompts, files and answers stay in your workspace. They are never used to train models." />
            <div className={cx(PANEL, "flex flex-1 flex-col items-stretch justify-center gap-3 rounded-2xl p-[18px]")}>
              <div className="grid grid-cols-1 items-center gap-2 min-[640px]:max-[999px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto_minmax(0,1fr)]">
                <span className={STEP}><Ms name="person" className="text-[18px] text-[#CBBBFF]" />Your prompt</span>
                <Arrow />
                <span className={STEP}><Ms name="auto_awesome" className="text-[18px] text-[#CBBBFF]" />AI model</span>
                <Arrow />
                <span className={STEP}><Ms name="chat" className="text-[18px] text-[#CBBBFF]" />Answer</span>
              </div>
              <div className="flex h-10 items-center justify-center gap-2 rounded-[11px] border border-dashed border-[#5A4C2E] bg-[rgba(255,184,77,.06)] px-3.5 text-[13.5px] text-[#E8C88A]">
                <Ms name="block" className="text-[18px]" />Model training
              </div>
            </div>
          </div>

          <div data-reveal className={cx(CARD, "min-[640px]:col-span-2")}>
            <Head icon="admin_panel_settings" title="Admin controls" text="Invite members and set what each role can do." />
            <div className="flex flex-col gap-2">
              {MEMBERS.map(([initials, name, role, bg, tone]) => (
                <div key={name} className="flex min-w-0 items-center gap-2.5">
                  <span className="flex size-[30px] shrink-0 items-center justify-center rounded-full text-[11.5px] font-semibold text-white" style={{ background: bg }}>{initials}</span>
                  <span className="min-w-0 flex-1 truncate text-[13.5px]">{name}</span>
                  <span className={cx("flex h-6 items-center rounded-[7px] px-[9px] text-[11.5px] font-semibold", tone)}>{role}</span>
                </div>
              ))}
            </div>
          </div>

          <div data-reveal className={cx(CARD, "min-[640px]:col-span-2 min-[640px]:flex-row min-[640px]:items-center")}>
            <div className="min-w-0 flex-1">
              <Head icon="receipt_long" title="Simple billing" text="Pay in rupees through Cashfree. A GST invoice is ready every cycle." />
            </div>
            <div className={cx(PANEL, "flex w-full min-w-0 flex-[1.2] flex-wrap items-center gap-3 rounded-[14px] p-4")}>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-[#2A2538] text-[#CBBBFF]"><Ms name="description" className="text-[20px]" /></span>
              <span className="flex min-w-[150px] flex-1 flex-col gap-0.5">
                <span className="text-sm font-semibold">Business plan · October</span>
                <span className="font-mono text-[11.5px] text-[#9C97AB]">INV-202610-000031 · GST</span>
              </span>
              <span className="flex items-center gap-2.5">
                <span className="text-[15px] font-semibold tabular-nums">₹43,648</span>
                <span className="flex h-6 items-center rounded-[7px] bg-[rgba(74,190,130,.16)] px-[9px] text-[11.5px] font-semibold text-[#7FD8A8]">Paid</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
