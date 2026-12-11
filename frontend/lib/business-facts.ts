/** Copy for /business. The page and its FAQ structured data both read from here. */

export const BUSINESS_PLANS = [
  {
    label: "Free", monthly: 0, yearly: 0, featured: false, cta: "Start free",
    desc: "Try Colab Platforms AI on everyday questions before you commit.",
    features: ["50K AI tokens per month", "Access to free and paid AI models", "Up to 5 coding projects", "Up to 20 documents", "Up to 10 presentation slides", "File uploads and attachments", "Help desk support", "Access to AI specialists"],
  },
  {
    label: "Plus plan", monthly: 1799, yearly: 17988, featured: true, cta: "Get started with Plus",
    desc: "For people who use AI every day for work, content and planning.",
    features: ["1M AI tokens per month", "200 video credits per month", "Access to 50+ free and paid AI models", "Up to 100 coding projects", "Generate up to 120 high-quality images", "Generate up to 40 high-resolution videos", "Create up to 600 documents, sheets, slides and PDFs", "Early access to new premium features", "Expanded storage in your Assets Vault", "Access to the AI voice chatbot agent", "Access to AI specialists and agents"],
  },
  {
    label: "Pro plan", monthly: 3699, yearly: 35988, featured: false, cta: "Choose Pro",
    desc: "For heavy users and creators who make video every week.",
    features: ["2M AI tokens per month", "410 video credits per month", "Access to 50+ free and paid AI models", "Up to 200 coding projects", "Generate up to 240 high-quality images", "Generate up to 90 high-resolution videos", "Create up to 1,200 documents, sheets, slides and PDFs", "Priority Plus customer support", "Early access to new premium features", "Expanded Assets Vault storage with extended retention", "Access to the AI voice chatbot agent", "Access to AI specialists and agents"],
  },
];

export const BUSINESS_FAQ: [string, string][] = [
  ["What is Colab Platforms AI for Business?", "A shared workspace where your team can use leading AI models for chat, model comparison, documents, images and video, with central billing and admin controls."],
  ["Can my team compare ChatGPT, Claude and Gemini in one place?", "Yes. In Multi mode you pick the models, such as GPT, Claude and Gemini, and each one answers the same prompt side by side."],
  ["Which AI models are included?", "Models from OpenAI, Anthropic, Google, DeepSeek, Mistral, Perplexity, Qwen, NVIDIA and more, plus image and video models. Admins choose which ones the team can use."],
  ["How does billing work?", "Each member gets a monthly token allowance that resets every month. Video generation uses separate video credits, which can be topped up. You pay in rupees with GST invoices."],
  ["Can we customise the plan?", "Yes. Seat count, token limits, model access and company assistants are set to your requirements. Use the form above and we’ll put a plan together."],
  ["Is our data used to train AI models?", "No. Your chats and files are not used to train models."],
  ["How quickly can we get started?", "Once your plan is set up, you invite members by email and they can start chatting right away."],
];
