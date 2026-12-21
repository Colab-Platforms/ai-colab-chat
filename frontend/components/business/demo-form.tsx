"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { LogoDot, Ms, SECTION, cx } from "./ui";
import { FEATURES, type Setup } from "./setup";

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api").replace(/\/$/, "");

const STEPS: [string, string][] = [
  ["Tell us about your team", "Size, tools you use today and what you want to do with AI."],
  ["Get a tailored demo", "We walk through Colab Platforms AI using your own use cases."],
  ["Start with your team", "We set up your plan, models and limits, then invite members."],
];
const SIZES = ["1–10", "11–50", "51–200", "201–1,000", "1,000+"];
const EMPTY = { name: "", email: "", phone: "", company: "", msg: "", website: "" };

type Field = keyof typeof EMPTY | "size" | "consent" | "models";

const INPUT = "rounded-[11px] border bg-(--surface) text-base text-(--text) outline-none focus:border-(--accent) focus:shadow-[0_0_0_3px_var(--accent-soft)]";
const LABEL = "flex flex-col gap-1.5 text-[13px] font-medium";
const ERROR = "text-xs font-normal text-(--danger)";
const pill = (on: boolean) => (on ? "border-(--accent) bg-(--accent-soft) text-(--accent-ink)" : "border-(--border) bg-(--surface) text-(--text)");

function Steps({ className }: { className: string }) {
  return (
    <div className={cx("flex flex-col", className)}>
      {STEPS.map(([title, text], i) => (
        <div key={title} className="flex gap-3.5 border-t border-(--border) py-3.5">
          <span className="flex size-[30px] shrink-0 items-center justify-center rounded-full bg-(--text) text-[13px] font-semibold text-(--bg)">{i + 1}</span>
          <span className="flex flex-col gap-0.5">
            <span className="text-[15px] font-semibold">{title}</span>
            <span className="text-sm leading-normal text-(--muted)">{text}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

function ModelPicker({ setup, error }: { setup: Setup; error?: string }) {
  const [open, setOpen] = useState(false);
  const { models, selected, available } = setup;
  const summary = models.length
    ? models.length <= 2 ? models.join(", ") : `${models[0]}, ${models[1]} +${models.length - 2} more`
    : selected.length ? "Select models" : "Pick a provider above first";
  const logos = selected.filter((p) => p.models.some((m) => models.includes(m))).slice(0, 4);

  return (
    <div className="relative flex flex-col gap-1.5">
      <span className="text-[13px] font-medium">AI models you need</span>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className={cx("flex h-[46px] cursor-pointer items-center gap-2.5 rounded-[11px] border bg-(--surface) pr-3 pl-3.5 text-left text-[15px] text-(--text)", open ? "border-(--accent)" : error ? "border-(--danger)" : "border-(--border)")}
      >
        <span className="flex pl-1.5">{logos.map((p) => <LogoDot key={p.key} k={p.logo} size={22} icon={12} className="-ml-1.5 rounded-full" />)}</span>
        <span className={cx("min-w-0 flex-1 truncate", !models.length && "text-(--faint)")}>{summary}</span>
        <Ms name="expand_more" className={cx("text-[20px] text-(--muted) transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="absolute inset-x-0 top-[calc(100%+6px)] z-20 flex flex-col rounded-[14px] border border-(--border) bg-(--surface) p-1.5 shadow-(--pop)">
          <div data-lenis-prevent className="flex max-h-80 flex-col overflow-y-auto">
            {!selected.length && <span className="px-2.5 py-[18px] text-center text-[13.5px] leading-normal text-(--muted)">Pick at least one AI provider in the setup above to see its models.</span>}
            {selected.map((p) => (
              <div key={p.key} className="flex flex-col">
                <span className="flex h-[34px] shrink-0 items-center gap-2 px-2.5 text-xs font-semibold text-(--muted)"><LogoDot k={p.logo} size={18} icon={10} />{p.name}</span>
                {p.models.map((m) => {
                  const on = models.includes(m);
                  return (
                    <button key={m} type="button" aria-pressed={on} onClick={() => setup.toggleModel(m)} className="flex h-10 shrink-0 cursor-pointer items-center gap-2.5 rounded-[9px] border-0 bg-transparent pr-2.5 pl-9 text-left text-sm text-(--text) hover:bg-(--sunken)">
                      <span className={cx("flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border-[1.5px] text-white", on ? "border-(--accent) bg-(--accent)" : "border-(--border-strong)")}>
                        {on && <Ms name="check" className="text-[14px]" />}
                      </span>
                      <span className="flex-1">{m}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 border-t border-(--border) px-1.5 pt-2 pb-0.5">
            <button type="button" onClick={setup.toggleAllModels} className="h-[34px] cursor-pointer border-0 bg-transparent px-2.5 text-[13px] font-medium text-(--accent)">
              {available.length && models.length === available.length ? "Clear all" : "Select all"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="h-[34px] cursor-pointer rounded-[9px] border-0 bg-(--text) px-3.5 text-[13px] font-medium text-(--bg)">Done</button>
          </div>
        </div>
      )}
      <span className={ERROR}>{error}</span>
    </div>
  );
}

export function DemoForm({ setup }: { setup: Setup }) {
  const [form, setForm] = useState(EMPTY);
  const [size, setSize] = useState("");
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [submitError, setSubmitError] = useState("");

  const clear = (k: Field) => setErrors((e) => ({ ...e, [k]: undefined }));
  const set = (k: keyof typeof EMPTY, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    clear(k);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Partial<Record<Field, string>> = {};
    if (!form.name.trim()) next.name = "Please enter your name";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) next.email = "Enter a valid work email";
    if (!setup.models.length) next.models = "Pick at least one AI model";
    if (form.phone && !/^\d{10,15}$/.test(form.phone)) next.phone = "Enter 10–15 digits, numbers only";
    if (!form.company.trim()) next.company = "Please enter your company";
    if (!size) next.size = "Pick a team size";
    if (!consent) next.consent = "Please agree so we can contact you";
    setErrors(next);
    if (Object.keys(next).length || status === "sending") return;

    setStatus("sending");
    setSubmitError("");
    try {
      const res = await fetch(`${API_URL}/demo-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone ? `+91 ${form.phone}` : "",
          company: form.company.trim(),
          teamSize: size,
          features: FEATURES.filter((f) => setup.features[f.key]).map((f) => f.name),
          models: setup.models,
          message: form.msg.trim(),
          consent,
          website: form.website,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) return setStatus("sent");
      setSubmitError(body?.message || "Something went wrong. Please try again.");
    } catch {
      setSubmitError("Could not reach the server. Please try again.");
    }
    setStatus("idle");
  };

  const reset = () => {
    setForm(EMPTY);
    setSize("");
    setConsent(false);
    setSubmitError("");
    setStatus("idle");
  };

  const text = (k: "name" | "email" | "company", label: string, placeholder: string, autoComplete: string, type = "text"): ReactNode => (
    <label className={LABEL}>
      {label}
      <input size={1} type={type} value={form[k]} onChange={(e) => set(k, e.target.value)} placeholder={placeholder} autoComplete={autoComplete} aria-invalid={!!errors[k]} className={cx(INPUT, "h-[46px] px-3.5", errors[k] ? "border-(--danger)" : "border-(--border)")} />
      <span className={ERROR}>{errors[k]}</span>
    </label>
  );

  return (
    <>
      <section id="demo" className={cx(SECTION, "[background:radial-gradient(70%_60%_at_100%_0%,var(--glow)_0%,var(--glow0)_70%)]")}>
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 items-start gap-[clamp(28px,5vw,64px)] min-[1100px]:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div data-reveal className="flex flex-col gap-7 min-[1100px]:sticky min-[1100px]:top-24">
            <div className="flex flex-col gap-3.5">
              <h2 className="m-0 text-[clamp(32px,4.6vw,54px)] leading-[1.04] font-semibold tracking-[-.035em] text-balance">Let&apos;s build your team&apos;s plan</h2>
              <p className="m-0 text-[17px] leading-[1.55] text-(--muted) text-pretty">Tell us about your team and what you want AI to help with. We&apos;ll set up a demo around your use cases.</p>
            </div>
            <Steps className="max-[1099px]:hidden" />
          </div>

          <div data-reveal className="min-w-0 rounded-3xl border border-(--border) bg-(--surface) p-[clamp(16px,3vw,32px)] shadow-(--pop)">
            {status !== "sent" ? (
              <form onSubmit={submit} noValidate className="flex flex-col gap-[18px]">
                <div className="grid grid-cols-1 gap-3.5 min-[560px]:grid-cols-2">
                  {text("name", "Full name *", "Priya Sharma", "name")}
                  {text("email", "Work email *", "priya@company.com", "email", "email")}
                  <label className={LABEL}>
                    Phone
                    <span className={cx("flex h-[46px] overflow-hidden rounded-[11px] border", errors.phone ? "border-(--danger)" : "border-(--border)")}>
                      <span className="flex items-center border-r border-(--border) bg-(--sunken) px-3 text-sm text-(--muted)">+91</span>
                      <input size={1} type="tel" inputMode="numeric" maxLength={15} value={form.phone} onChange={(e) => set("phone", e.target.value.replace(/\D/g, "").slice(0, 15))} placeholder="9876543210" autoComplete="tel-national" className="min-w-0 flex-1 border-0 bg-(--surface) px-3.5 text-base text-(--text) outline-none" />
                    </span>
                    <span className={ERROR}>{errors.phone}</span>
                  </label>
                  {text("company", "Company *", "Acme Pvt Ltd", "organization")}
                </div>

                <div className="flex flex-col gap-2">
                  <span className="text-[13px] font-medium">Team size *</span>
                  <div className="flex flex-wrap gap-1.5">
                    {SIZES.map((s) => (
                      <button key={s} type="button" aria-pressed={size === s} onClick={() => { setSize(s); clear("size"); }} className={cx("h-10 cursor-pointer rounded-[10px] border px-3.5 text-sm font-medium", pill(size === s))}>{s}</button>
                    ))}
                  </div>
                  <span className={ERROR}>{errors.size}</span>
                </div>

                <div className="flex flex-col gap-2">
                  <span className="text-[13px] font-medium">Features you need</span>
                  <div className="flex flex-wrap gap-1.5">
                    {FEATURES.map((f) => {
                      const on = setup.features[f.key];
                      return (
                        <button key={f.key} type="button" aria-pressed={on} onClick={() => setup.toggleFeature(f.key)} className={cx("flex h-9 items-center gap-[5px] rounded-full border px-3 text-[13px] font-medium", pill(on), f.key === "chat" ? "cursor-default" : "cursor-pointer")}>
                          {on && <Ms name="check" className="text-[15px]" />}{f.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <ModelPicker setup={setup} error={setup.models.length ? undefined : errors.models} />

                <label className={LABEL}>
                  Anything specific you need?
                  <textarea rows={3} value={form.msg} onChange={(e) => set("msg", e.target.value)} placeholder="e.g. 40 seats, a brand-voice assistant for marketing" className={cx(INPUT, "resize-y border-(--border) px-3.5 py-3 leading-normal")} />
                </label>

                <label className="flex cursor-pointer items-start gap-2.5 text-[13px] leading-normal text-(--muted)">
                  <input type="checkbox" checked={consent} onChange={(e) => { setConsent(e.target.checked); clear("consent"); }} className="mt-px size-[18px] shrink-0 cursor-pointer accent-[#7B5BE6]" />
                  <span>
                    I agree to ColabPlatforms contacting me about this request and processing my details as described in the{" "}
                    <Link href="/privacy-policy" target="_blank" className="text-(--accent)">Privacy Policy</Link>. *
                    <span className="block text-xs text-(--danger)">{errors.consent}</span>
                  </span>
                </label>

                {/* Honeypot: people never see it, bots fill it in. */}
                <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.website} onChange={(e) => set("website", e.target.value)} className="absolute -left-[9999px] size-px opacity-0" />
                <span role="alert" className="text-[13px] text-(--danger)">{submitError}</span>
                <button type="submit" disabled={status === "sending"} className="flex h-[52px] cursor-pointer items-center justify-center gap-2 rounded-[13px] border-0 bg-(--accent) text-base font-medium text-white hover:bg-(--accent-hover) disabled:opacity-70">
                  {status === "sending" ? "Sending…" : "Request a demo"}<Ms name="arrow_forward" className="text-[19px]" />
                </button>
              </form>
            ) : (
              <div className="flex min-h-[420px] flex-col items-center justify-center gap-3.5 text-center">
                <span className="flex size-16 items-center justify-center rounded-full bg-[color-mix(in_oklch,var(--ok)_15%,transparent)] text-(--ok)"><Ms name="check" className="text-[34px]" /></span>
                <span className="text-[22px] font-semibold tracking-[-.02em]">Thanks, {form.name.trim().split(" ")[0]}</span>
                <span className="max-w-[340px] text-[15px] leading-[1.55] text-(--muted)">We&apos;ve got your request. Someone from our team will email {form.email} to set up your demo.</span>
                <button type="button" onClick={reset} className="mt-1.5 h-10 cursor-pointer rounded-[10px] border border-(--border) bg-(--surface) px-4 text-sm text-(--text)">Send another request</button>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="-mt-[clamp(24px,6vw,60px)] px-[clamp(16px,4vw,32px)] pb-[clamp(48px,8vw,80px)] max-[599px]:hidden min-[1100px]:hidden">
        <Steps className="mx-auto max-w-[1200px]" />
      </div>
    </>
  );
}
