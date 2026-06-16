---
name: triage-feedback-issues
description: >-
  Triage Socialign feedbackIssues in MongoDB: query unaddressed reports via MCP,
  fix prompts/scoring code, verify with tests, and mark issues addressed. Use when
  the user asks to review feedback issues, triage user-reported feedback bugs, or
  process addressed:false documents in the feedbackIssues collection.
---

# Triage Feedback Issues

Process user-reported feedback problems stored in MongoDB `socialign.feedbackIssues`.

## Workflow

Copy this checklist and track progress:

```
- [ ] Query unaddressed issues (MCP)
- [ ] Group by root cause
- [ ] Fix code / prompts
- [ ] Run tests
- [ ] Mark issues addressed
- [ ] Summarize fixes for the user
```

## 1. Query unaddressed issues (MongoDB MCP)

Use the `user-mongodb` MCP server.

```json
{
  "database": "socialign",
  "collection": "feedbackIssues",
  "filter": { "addressed": false },
  "sort": { "createdAt": 1 },
  "limit": 50
}
```

For conversation context, fetch the related conversation:

```json
{
  "database": "socialign",
  "collection": "conversations",
  "filter": { "id": "<conversationId from issue>" },
  "limit": 1
}
```

Read `target.type` to locate the UI surface:

| target.type | Meaning |
|-------------|---------|
| `category` | Score/note for a category (`goal`, `warmth`, etc.) |
| `tip` | Specific tip (`category` + `tipIndex`) |
| `wentWell` / `couldImprove` | Summary bullets |
| `transcript` / `transcriptTurn` | Transcript accuracy |

Labels: `packages/shared/src/feedback-issue-labels.ts`

## 2. Diagnose and fix

Common issue patterns in this repo:

**Filler detection gaps** — `packages/shared/src/fillers.ts`
- Hedging: `he/she/they kind of`, trailing `But yeah`
- Verify: `countFillerTerms()` and `extractFillerOccurrencesFromText()`

**Fluency tips too vague** — `packages/shared/src/fluency-tips.ts` (`explainUnclearPhrase`)
- Tips should name specific fillers, not only say "filler words"

**Wrong feedback perspective** — `packages/shared/src/feedback-perspective.ts`
- User introduces their own name (`I'm Colby`) but feedback treats that name as the other person
- False credit for "asking about their company" when user only said "How about you?"
- Prompt rules in `apps/server/src/prompts.ts` (`buildFeedbackPrompt`)

**Prompt / normalization** — `apps/server/src/prompts.ts`
- `parseFeedbackJson`, `normalizeFluencyCategory`, `normalizeGoalCategory`, `normalizeWarmthCategory`

After code changes, run:

```bash
npm test --workspace=@socialign/shared -- --run
npm test --workspace=@socialign/server -- --run
```

## 3. Mark issues addressed

MongoDB MCP is read-only (find/aggregate/export). Use the server script:

```bash
cd apps/server

# Mark all unaddressed
npx tsx scripts/mark-feedback-issues-addressed.ts

# Mark specific issue ids
npx tsx scripts/mark-feedback-issues-addressed.ts fissue-abc123 fissue-def456
```

Implementation: `apps/server/src/feedback-issues.ts` (`markFeedbackIssuesAddressed`, `markAllUnaddressedFeedbackIssuesAddressed`)

Sets `addressed: true` and `addressedAt` to current ISO timestamp.

Verify with MCP:

```json
{
  "database": "socialign",
  "collection": "feedbackIssues",
  "filter": { "addressed": false },
  "limit": 10
}
```

## 4. Report back

Summarize for the user:

1. How many issues were triaged
2. Root causes found
3. Code changes made (files + behavior)
4. Confirmation all issues marked addressed

## Key files

- `apps/server/src/feedback-issues.ts` — insert + mark addressed
- `apps/server/src/prompts.ts` — feedback generation + normalization
- `packages/shared/src/fillers.ts` — filler detection
- `packages/shared/src/fluency-tips.ts` — fluency coaching copy
- `packages/shared/src/feedback-perspective.ts` — user vs AI perspective sanitization
- `apps/server/scripts/mark-feedback-issues-addressed.ts` — mark addressed CLI
