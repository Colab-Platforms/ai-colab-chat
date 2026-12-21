"use client";

import { useState } from "react";

/** Feature and model picks. Shared so choices made in "Customize" carry over to the demo form. */

export type FeatureKey = "chat" | "docs" | "img" | "video" | "web" | "voice";

export const FEATURES: { key: FeatureKey; icon: string; name: string; weight: number; color: string }[] = [
  { key: "chat", icon: "forum", name: "Chat & compare", weight: 30, color: "oklch(0.58 0.19 290)" },
  { key: "docs", icon: "description", name: "Documents", weight: 15, color: "oklch(0.6 0.14 255)" },
  { key: "img", icon: "image", name: "Image generation", weight: 20, color: "oklch(0.64 0.17 340)" },
  { key: "video", icon: "movie", name: "Video generation", weight: 25, color: "oklch(0.7 0.15 60)" },
  { key: "web", icon: "travel_explore", name: "Web search", weight: 5, color: "oklch(0.62 0.13 160)" },
  { key: "voice", icon: "graphic_eq", name: "Voice chat", weight: 5, color: "oklch(0.66 0.12 210)" },
];

export const PROVIDERS = [
  { key: "gpt", name: "OpenAI", logo: "openai", models: ["GPT-5.6 Sol", "GPT-5.6 Terra", "GPT-5.6 Luna", "GPT-5.4", "GPT-5.1", "GPT-4.1", "GPT-OSS 20B"] },
  { key: "claude", name: "Anthropic", logo: "anthropic", models: ["Claude Opus 5", "Claude Sonnet 5", "Claude Opus 4.7", "Claude Sonnet 4.6", "Claude Haiku 4.5"] },
  { key: "gemini", name: "Google", logo: "gemini", models: ["Gemini 3.8 Flash", "Gemini 3.1 Flash", "Gemma 4 31B", "Gemma 4 26B"] },
  { key: "ds", name: "DeepSeek", logo: "deepseek", models: ["DeepSeek V4 Pro", "DeepSeek V4 Flash", "DeepSeek V3.2"] },
  { key: "mistral", name: "Mistral", logo: "mistral", models: ["Mistral Medium 3.5", "Mistral Small 4"] },
  { key: "perplexity", name: "Perplexity", logo: "perplexity", models: ["Perplexity Sonar"] },
  { key: "qwen", name: "Alibaba", logo: "qwen", models: ["Qwen 3.8 Max"] },
  { key: "kimi", name: "Moonshot", logo: "moonshot", models: ["Kimi K2.5"] },
];

export function useSetup() {
  const [features, setFeatures] = useState<Record<FeatureKey, boolean>>({ chat: true, docs: true, img: true, video: false, web: true, voice: true });
  const [providers, setProviders] = useState<Record<string, boolean>>({ gpt: true, claude: true, gemini: true, ds: false, mistral: false, perplexity: true, qwen: false, kimi: false });
  const [picked, setPicked] = useState<string[]>(["GPT-5.6 Sol", "Claude Opus 5", "Gemini 3.8 Flash", "Perplexity Sonar"]);

  const selected = PROVIDERS.filter((p) => providers[p.key]);
  const available = selected.flatMap((p) => p.models);

  return {
    features,
    providers,
    selected,
    available,
    /** Picked models that belong to an enabled provider. */
    models: picked.filter((n) => available.includes(n)),
    // Chat is part of every plan, so it cannot be switched off.
    toggleFeature: (k: FeatureKey) => {
      if (k !== "chat") setFeatures((f) => ({ ...f, [k]: !f[k] }));
    },
    toggleProvider: (k: string) => setProviders((p) => ({ ...p, [k]: !p[k] })),
    toggleModel: (n: string) => setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n])),
    toggleAllModels: () => setPicked((p) => (available.every((n) => p.includes(n)) ? [] : available)),
  };
}

export type Setup = ReturnType<typeof useSetup>;
