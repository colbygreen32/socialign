import { markAllUnaddressedFeedbackIssuesAddressed, markFeedbackIssuesAddressed } from "../src/feedback-issues";

const ids = process.argv.slice(2);

async function main() {
  const count = ids.length > 0 ? await markFeedbackIssuesAddressed(ids) : await markAllUnaddressedFeedbackIssuesAddressed();
  console.log(`Marked ${count} feedback issue(s) as addressed.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
