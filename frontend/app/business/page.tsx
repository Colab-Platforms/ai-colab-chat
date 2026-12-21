import { BusinessLanding } from "@/components/business/business-landing";
import { BUSINESS_FAQ } from "@/lib/business-facts";
import { publicMetadata, SITE_URL } from "@/lib/seo";

export const metadata = publicMetadata({
  title: "Colab Platforms AI for Business",
  description:
    "Give your team the world’s best AI in one simple workspace. Write, research and create faster, with one login and one bill.",
  path: "/business",
});

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  url: `${SITE_URL}/business`,
  mainEntity: BUSINESS_FAQ.map(([question, answer]) => ({
    "@type": "Question",
    name: question,
    acceptedAnswer: { "@type": "Answer", text: answer },
  })),
};

export default function BusinessPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replace(/</g, "\\u003c") }}
      />
      <BusinessLanding />
    </>
  );
}
