"use client";

import "../NewLanding/landing.css";
import "./business.css";
import { useEffect, useRef } from "react";
import SmoothScrollLayout from "@/components/SmoothScrollLayout";
import { Navbar } from "@/components/NewLanding/components/Navbar";
import { ICON_FONT_URL, TEXT_FONT_URL } from "@/lib/icon-font";
import { Hero } from "./hero";
import { Features } from "./features";
import { Customize } from "./customize";
import { UseCases } from "./use-cases";
import { Plans } from "./plans";
import { Security } from "./security";
import { DemoForm } from "./demo-form";
import { BusinessFooter, Cta, Faq } from "./closing";
import { useSetup } from "./setup";

/** Fades sections in on scroll. Content stays visible without JavaScript. */
function useReveal() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          const el = e.target as HTMLElement;
          el.style.opacity = "1";
          el.style.transform = "none";
          io.unobserve(el);
        });
      },
      { threshold: 0.12 },
    );
    ref.current?.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
      // Leave what is already on screen alone, so nothing flashes on load.
      if (el.getBoundingClientRect().top < window.innerHeight) return;
      el.style.opacity = "0";
      el.style.transform = "translateY(24px)";
      el.style.transition = "opacity .7s ease, transform .7s cubic-bezier(.2,.8,.2,1)";
      io.observe(el);
    });
    return () => io.disconnect();
  }, []);

  return ref;
}

export function BusinessLanding() {
  const ref = useReveal();
  const setup = useSetup();

  return (
    <SmoothScrollLayout>
      <link rel="stylesheet" href={TEXT_FONT_URL} />
      <link rel="stylesheet" href={ICON_FONT_URL} />
      <Navbar />
      <div ref={ref} className="cl-root biz">
        <main>
          <Hero />
          <Features />
          <Customize setup={setup} />
          <UseCases />
          <Plans />
          <Security />
          <DemoForm setup={setup} />
          <Faq />
          <Cta />
        </main>
        <BusinessFooter />
      </div>
    </SmoothScrollLayout>
  );
}
