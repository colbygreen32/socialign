import { openAiRequest } from "../src/openai-client.js";

type CostBucket = { start_time?: number; start_time_iso?: string; results?: unknown[] };
type CostPage = { data?: CostBucket[]; has_more?: boolean; next_page?: string };

async function main() {
  const now = Math.floor(Date.now() / 1000);
  const start = now - 30 * 24 * 60 * 60;
  const pages: Array<{ page: number; bucketCount: number; keys: string[] }> = [];
  let pageCursor: string | undefined;
  let pageNum = 0;
  const allKeys = new Set<string>();

  do {
    pageNum += 1;
    const result = await openAiRequest("GET", "/organization/costs", {
      query: {
        start_time: start,
        limit: 31,
        bucket_width: "1d",
        group_by: "line_item",
        ...(pageCursor ? { page: pageCursor } : {})
      }
    });
    const payload = result.data as CostPage;
    const keys = (payload.data ?? []).map((b) => `${b.start_time}:${(b.results ?? []).length}`);
    for (const key of keys) allKeys.add(key);
    pages.push({ page: pageNum, bucketCount: payload.data?.length ?? 0, keys });
    pageCursor = payload.has_more ? payload.next_page : undefined;
  } while (pageCursor);

  console.log(JSON.stringify({ pageCount: pages.length, uniqueBuckets: allKeys.size, pages }, null, 2));
}

main();
