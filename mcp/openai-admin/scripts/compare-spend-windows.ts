import { asJsonText, openAiRequest } from "../src/openai-client.js";

type CostBucket = {
  start_time_iso?: string;
  results?: Array<{ amount?: { value?: string | number }; line_item?: string }>;
};

type CostPage = {
  data?: CostBucket[];
  has_more?: boolean;
  next_page?: string;
};

async function fetchAllCosts(start: number, end?: number) {
  const buckets: CostBucket[] = [];
  let page: string | undefined;

  do {
    const result = await openAiRequest("GET", "/organization/costs", {
      query: {
        start_time: start,
        ...(end ? { end_time: end } : {}),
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

function sumBuckets(buckets: CostBucket[]) {
  let total = 0;
  const byDay: Array<{ day: string; usd: number }> = [];

  for (const bucket of buckets) {
    let dayTotal = 0;
    for (const row of bucket.results ?? []) {
      dayTotal += Number(row.amount?.value ?? 0);
    }
    total += dayTotal;
    byDay.push({
      day: bucket.start_time_iso ?? "unknown",
      usd: Number(dayTotal.toFixed(4))
    });
  }

  return { total: Number(total.toFixed(4)), byDay };
}

async function main() {
  const now = Math.floor(Date.now() / 1000);
  const juneStart = Math.floor(Date.UTC(2026, 5, 1) / 1000);
  const rolling30 = now - 30 * 24 * 60 * 60;

  const rolling30Buckets = await fetchAllCosts(rolling30);
  const juneBuckets = await fetchAllCosts(juneStart, now);
  const mayInRollingBuckets = await fetchAllCosts(rolling30, juneStart);

  const rolling30Summary = sumBuckets(rolling30Buckets);
  const juneSummary = sumBuckets(juneBuckets);
  const mayTailSummary = sumBuckets(mayInRollingBuckets);

  console.log(
    asJsonText({
      queriedAtUtc: new Date().toISOString(),
      rolling30Days: {
        totalUsd: rolling30Summary.total,
        daysWithSpend: rolling30Summary.byDay.filter((d) => d.usd > 0).length
      },
      juneCalendarMonthToDate: {
        totalUsd: juneSummary.total,
        byDay: juneSummary.byDay.filter((d) => d.usd > 0)
      },
      mayPortionInsideRolling30: {
        totalUsd: mayTailSummary.total,
        byDay: mayTailSummary.byDay.filter((d) => d.usd > 0)
      },
      reconciliation: {
        mayPlusJune: Number((mayTailSummary.total + juneSummary.total).toFixed(4)),
        matchesRolling30:
          Number((mayTailSummary.total + juneSummary.total).toFixed(4)) === rolling30Summary.total
      },
      dashboardHypothesis:
        "If Total Spend shows $0.61 and June bar shows $0.94, Total Spend is likely stale, filtered, or uses a shorter/custom date range — API June MTD and rolling-30 now both align near $0.94."
    })
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
