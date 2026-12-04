# Home V2 — shortest safe production integration plan

## Scope
Use the existing isolated **Home V2 — approved Round 4 integration** draft. Keep the accepted Round 4 layout unchanged and leave live `/home`, production data, admin/editorial tools, multi-country behavior and B2B reporting untouched until separate cutover approval.

## Remaining production connections

| Area | Connection to finish |
|---|---|
| Voting | Complete the adapter to the existing vote workflow and recorded-vote state; preserve eligibility, optimistic update/rollback, realtime refresh and existing vote metadata. |
| Genuine results | Read every total, percentage and intelligence presentation from genuine human votes only. Starter, synthetic and off-target votes must not become evidence; unsupported findings remain insufficient-data states. |
| Today's Drop | Replace preview-local selection/settings with shared account/market/editorial-day persistence and existing vote progress. Default to five admin-configurable questions, independent of the ten-poll publishing volume. Use market IANA timezones/DST; Egypt remains 7 AM Africa/Cairo and other markets stay inactive until admin-configured. |
| Personalization | Use the existing feed sequencing and taste/trending/admin-weight rules, including target-poll resolution and voted-feed persistence; add no second ranking system. |
| Ask VERSA | Connect the existing Ask page, AI retrieval, evidence guardrails, credits, contributions, recommendations and notifications. Keep it distinct from Live Ask; preview-only disclosures remain confined to preview. |
| Live Ask | Finish real discovery/destination and function execution through the existing creation, eligibility, moderation, image-plus-two-choice upload, voting and verified notification workflows. |
| Stories | Read the existing category/user story sources and open the existing viewer and navigation; create no parallel story store. |
| Credits | Display only backend-returned awards and balances through the existing protected workflows. No client-side award calculation, balance rewrite, ledger cutover or new credit rules. |
| Taste Profile | Open the existing archetype, statistics, sharing and compatibility functionality; do not duplicate profile calculations. |
| Navigation | Reuse current tabs, routes, deep links, search, categories, back/feed restoration and sharing while rendering the accepted Home V2 presentation. |

## Shortest safe execution sequence
1. **Finish the existing adapters in isolation.** Replace only remaining preview/simulated paths with the production contracts above; preserve Round 4 markup and styling and do not rebuild business logic.
2. **Run focused integration checks.** Verify vote → genuine result → backend credit, five-question Drop progress across devices, admin configuration and market-day boundaries, personalization, Ask VERSA/Live Ask separation, stories, Taste Profile and all navigation. Recheck English/Arabic, consumer/admin/B2B behavior, real AI, actual notifications and physical iPhone compatibility.
3. **Stop for cutover approval.** Return any required migration list, verification evidence and rollback plan. A later approved cutover should use a switch that can immediately restore the current homepage; no deployment, migration or publishing is included now.

## Compatibility safeguards
- Existing database relationships, vote demographics, editorial capacity, moderation, notifications and country targeting remain authoritative.
- Any shared Drop persistence requiring a schema change is a cutover dependency, not permission to migrate now.
- Remediation Phases 3–5 and unrelated fixes stay out of scope.
