import { JsonLd, buildFaqSchema, type FaqItem } from "@/components/seo/json-ld";

export interface ComparisonRow {
  feature: string;
  brio: string;
  competitorA: string;
  competitorB?: string;
}

export function ComparisonTable({
  heading,
  subheading,
  headers,
  rows,
}: {
  heading: string;
  subheading?: string;
  headers: [string, string, string] | [string, string, string, string];
  rows: readonly ComparisonRow[];
}) {
  const hasThirdCol = headers.length === 4;

  return (
    <section className="mt-14 sm:mt-20">
      <div className="mb-6">
        <h2 className="text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {heading}
        </h2>
        {subheading ? (
          <p className="mt-1.5 max-w-2xl text-[14px] text-muted-foreground">
            {subheading}
          </p>
        ) : null}
      </div>

      <div className="surface-elevated overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[540px] border-collapse text-left text-[13px]">
          <thead>
            <tr className="border-b border-border bg-card/80">
              <th className="px-4 py-3 font-medium text-muted-foreground">
                {headers[0]}
              </th>
              <th className="px-4 py-3 font-semibold text-foreground">
                {headers[1]}
              </th>
              <th className="px-4 py-3 font-medium text-muted-foreground">
                {headers[2]}
              </th>
              {hasThirdCol ? (
                <th className="px-4 py-3 font-medium text-muted-foreground">
                  {headers[3]}
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => (
              <tr
                key={row.feature}
                className="transition-colors hover:bg-white/[0.02]"
              >
                <td className="px-4 py-3 font-medium text-foreground">
                  {row.feature}
                </td>
                <td className="px-4 py-3 font-medium text-emerald-400">
                  {row.brio}
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {row.competitorA}
                </td>
                {hasThirdCol ? (
                  <td className="px-4 py-3 text-muted-foreground">
                    {row.competitorB}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function FaqSection({
  heading = "Frequently asked questions",
  faqs,
}: {
  heading?: string;
  faqs: readonly FaqItem[];
}) {
  return (
    <section id="faq" className="mt-14 sm:mt-20">
      <JsonLd data={buildFaqSchema(faqs)} />
      <h2 className="text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
        {heading}
      </h2>
      <dl className="mt-6 divide-y divide-border rounded-xl border border-border bg-card/40">
        {faqs.map((faq) => (
          <div key={faq.question} className="p-5">
            <dt className="text-sm font-medium text-foreground">
              {faq.question}
            </dt>
            <dd className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
              {faq.answer}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
