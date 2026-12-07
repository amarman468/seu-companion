import { buildToolJsonLd } from "@/lib/seo";

export function ToolStructuredData({ slug }: { slug: string }) {
  const schema = buildToolJsonLd(slug);
  if (!schema) return null;
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}
