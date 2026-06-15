import { asJsonText, getOpenAiConfig, openAiRequest } from "../src/openai-client.js";

type CostBucket = {
  start_time_iso?: string;
  results?: Array<{
    amount?: { value?: string | number; currency?: string };
    quantity?: number;
    line_item?: string;
    project_name?: string;
  }>;
};

type CostPage = {
  data?: CostBucket[];
  has_more?: boolean;
  next_page?: string;
};

async function fetchAllCosts(start: number) {
  const buckets: CostBucket[] = [];
  let page: string | undefined;

  do {
    const result = await openAiRequest("GET", "/organization/costs", {
      query: {
        start_time: start,
        limit: 31,
        bucket_width: "1d",
        group_by: "line_item",
        ...(page ? { page } : {})
      }
    });

    const payload = result.data as CostPage;
    buckets.push(...(payload.data ?? []));
    page = payload.has_more ? payload.next_page : undefined;
  } while (page);

  return buckets;
}

function summarizeCosts(buckets: CostBucket[]) {
  const byLineItem: Record<string, number> = {};
  let totalUsd = 0;

  for (const bucket of buckets) {
    for (const row of bucket.results ?? []) {
      const value = Number(row.amount?.value ?? 0);
      const lineItem = row.line_item ?? "unknown";
      totalUsd += value;
      byLineItem[lineItem] = (byLineItem[lineItem] ?? 0) + value;
    }
  }

  const sortedLineItems = Object.entries(byLineItem)
    .sort((a, b) => b[1] - a[1])
    .map(([lineItem, usd]) => ({ lineItem, usd: Number(usd.toFixed(4)) }));

  return {
    totalUsd: Number(totalUsd.toFixed(4)),
    lineItems: sortedLineItems.filter((item) => item.usd > 0)
  };
}

async function main() {
  const config = getOpenAiConfig();
  const now = Math.floor(Date.now() / 1000);
  const start = now - 30 * 24 * 60 * 60;

  const costs = await fetchAllCosts(start);
  const summary = summarizeCosts(costs);

  const completions = await openAiRequest("GET", "/organization/usage/completions", {
    query: {
      start_time: start,
      limit: 7,
      bucket_width: "1d"
    }
  });

  console.log(
    asJsonText({
      keySource: process.env.OPENAI_ADMIN_API_KEY ? "OPENAI_ADMIN_API_KEY" : "OPENAI_API_KEY",
      baseUrl: config.baseUrl,
      organization: "Personal",
      project: "Default project",
      windowDays: 30,
      costSummary: summary,
      recentCompletionUsage: completions.data
    })
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
