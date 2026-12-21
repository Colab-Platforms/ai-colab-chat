import type { CSSProperties, ReactNode } from "react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export const logo = (k: string) => `/business-site/logos/${k}.svg`;

/** Material Symbols icon. New names must also be added to ICONS in lib/icon-font.ts. */
export function Ms({ name, className, style }: { name: string; className?: string; style?: CSSProperties }) {
  return (
    <span className={cx("ms", className)} aria-hidden="true" style={style}>
      {name}
    </span>
  );
}

/** A round or square provider logo on a white chip. */
export function LogoDot({ k, size, icon, className, style }: { k: string; size: number; icon: number; className?: string; style?: CSSProperties }) {
  return (
    <span
      className={cx("shrink-0 border border-(--border)", className ?? "rounded-full")}
      style={{ width: size, height: size, background: `#fff url(${logo(k)}) center/${icon}px no-repeat`, ...style }}
    />
  );
}

export const SECTION = "px-[clamp(16px,4vw,32px)] py-[clamp(56px,9vw,110px)]";
export const H2 = "m-0 text-[clamp(30px,4.4vw,50px)] leading-[1.06] font-semibold tracking-[-.035em] text-balance";
export const EYEBROW = "text-[13px] font-semibold tracking-[.06em] uppercase text-(--accent)";

export function SectionIntro({ eyebrow, title, text }: { eyebrow: string; title: string; text: ReactNode }) {
  return (
    <div className="flex flex-col gap-3.5">
      <span className={EYEBROW}>{eyebrow}</span>
      <h2 className={H2}>{title}</h2>
      <p className="m-0 text-[17px] leading-[1.55] text-(--muted) text-pretty">{text}</p>
    </div>
  );
}
