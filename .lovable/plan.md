# VERSA security and integrity remediation

## Approved boundary
Round 4 stays unchanged. No Home integration/replacement, publishing, destructive migration, balance reset, historical edits or report overwrites. Emergency credit guards and atomic vote/Live Ask charges are live; verification accompanies this plan. Broader work below needs approval. Today's Drop is deferred (5 admin-configurable, optional persistent progress, 7 AM Cairo, separate from publishing).

## 1. Establish full testing isolation
Local PostgreSQL provides isolated role/concurrency tests. Preview shares production Cloud; no separate staging configuration was verified. Remix copies schema/functions without data; fixtures are not full app verification.

Prefer separate staging with sanitized fixtures, test storage/auth/AI/cache/analytics and fake push/email sinks. Environment guards reject production destinations; no real records/credentials copied.

Production stays read-only for tests. Fallback proposal: server-managed test identities and isolated dataset/provenance rejected by every vote/credit/campaign/leaderboard/dimension/push/email/editorial/analytics/AI consumer and outbox/worker. A route/test flag alone is insufficient; no mutation testing until coverage is proven.

## 2. Complete credit ledger (no opening balance acceptance yet)
**Objects:** users; new credit_transactions/credit_operations/admin-adjustment RPC; earn/spend helpers and vote/suggestion/prediction/challenge triggers; ask-versa/create-live-ask; useAskCredits (later Home V2 feedback).

- Append-only `credit_transactions`: user, signed amount, reason/source, idempotency_key, operation, balance_after, actor, reversal_of/time. Unique user+key; index user+time and references. No auth.users FK.
- `credit_operations`: owner, server route/cost, input hash, pending/completed/failed/refunded state, response reference, reservation/debit/refund IDs. Same key returns stored outcome; changed payload is rejected.
- Atomically lock user (`FOR NO KEY UPDATE`), validate identity/funds, insert event and update balance/operation. Unique keys per vote, Cairo daily/streak date, suggestion, prediction and duel evidence; never trust client amounts/success.
- Reserve before AI; finalize after success, reverse once after failure. Recovery handles stranded reservations with approved scheduling. Retry cannot re-charge/re-generate. Live Ask insert+charge stays atomic.
- Admin adjustments require verified admin role, reason, unique request key and immutable actor audit. Define approval threshold for large adjustments; no direct balance editing.
- Audit before opening entries: 84 accounts, total 3,577 credits, min 10/max 812; no negatives, impossible streaks or balances above a generous evidence ceiling. This is not legitimacy proof: no complete historical log exists. Reconcile votes, suggestions, predictions, duels, Ask/Live Ask charges and known adjustments; send private exceptions for owner decisions. Freeze approved cutover balances under lock; label opening entries as cutover balances, never fabricated history. No reset/confiscation.
- Reconcile approved opening + events against balance; report differences, never auto-repair. Clients cannot write/edit/delete events; owners read own history, admins use protected audit RPCs, service writes authorized operations. Table grants, RLS and indexes accompany creation.

## 3. Demographic snapshots and exposure
**Objects:** users/votes/live_ask_votes/vote-live-ask; Home/Browse/SwipeFeed/PlayDuel submissions; new profile_change_events/result_views; result RPCs/shared/detail services.

- Add nullable/defaulted provenance fields: demographic_method (`legacy_client_self_report` for existing rows; `server_profile_self_report` for new), snapshot_version/time and `results_exposure` (unknown for every historical vote).
- BEFORE INSERT trigger derives age/gender/country/city from the authenticated user's server profile, overwrites client values and freezes snapshots. Service requests bind to validated identity. No historical demographic backfill.
- Protected profile corrections record material changes. Proposed 30-day cooldown/review for repeated age/gender changes, with legitimate correction/residence exceptions; needs approval. No identity documents; never label self-reported values verified.
- Results services record exposure before returning evidence; unique/index `(user_id,poll_id)`. Clients cannot forge/delete views. Serve/vote share user+poll locks for deterministic classification; historical and unidentifiable guest exposure stays unknown. External exposure is undetectable.
- Cover `get_poll_results`, `get_demographic_poll_result`, Ask evidence, shared/detail/reveal/Skip & View Results/intelligence-first cards. Split pure aggregation from authenticated serving wrappers: existing STABLE functions cannot write. Preserve signatures where possible.
- Preserve B2B demographic columns and add methodology/version fields to exports. Detailed splits remain admin/brand-only; consumers get privacy-safe own-segment alignment, not arbitrary subgroup queries. Minimize retention.

## 4. Genuine evidence, centralized visibility and cache retirement
**Database:** retain polls.baseline_votes_a/b for audit; remove blending from get_poll_results; introduce pure genuine aggregation and shared discovery/campaign/vote eligibility. All generate_daily_queue branches (including first day/onboarding) use it. Preserve campaign/client/panel access and original membership permissions; never broaden RLS.

**Consumers:** Home/Browse/Explore/SwipeFeed/SeasonalHub/SharedPoll/PollHistory/PastPerspectives/UserProfile/TasteProfile; search/stories/DailyPulse/HeroVoteCard, pinned/live-debate/taste-rarity hooks, admin/creator analytics; ask-versa/generate-decision-intelligence/check-live-shifts/build-daily-pulse and weekly/absence/result notifications. Verify every RPC caller/direct aggregate/cache; campaign analytics/demographics/rank/verbatims/attributes retain genuine sources and eligibility/test filters.

Never use starter fields in counts, AI thresholds or prompts, or substitute 50/50 for no votes. Genuine raw totals carry context and suppression flags. Version evidence in reports/editorial/pulse/trend/AI caches; stop serving contaminated caches while retaining audit versions. Recompute before resuming jobs/alerts; reset flip-comparison state to prevent false alerts caused by starter removal. Respondents-only wording, no population claim.

### Thresholds proposed separately for approval
Basic: zero = Just Dropped; 1–9 = Early Results/count; percentages from 10, still early below 30. Demographics: n>=30 per subgroup, no option cell under 5, anti-differencing, own-segment access only for consumers. Editorial: 100 overall/30 per compared segment/time window plus uncertainty and question-supported wording. Ask: 50 relevant eligible votes per evidence question/30 per cited segment; repeated voters are not unique people. Commercial: 100 per question/30 per cited segment plus confidence/coverage/time/methodology. These are floors, not guaranteed precision or population representativeness.

## 5. Historical reports and Live Ask
New decision_intelligence_report_revisions: original ID+unique revision, as-of time, methodology, genuine counts, impact, approval/distribution state. Admin prepares; existing authorized access stays. Preserve originals/tokens; no automatic distribution.

Audit four originals against generation-time votes; separate inflated counts from genuine percentages/segments and flag unsupported claims. Two totals are inflated (438 vs 4; 427 vs 8), two are genuine totals of 1. All are below_threshold; don't claim all four contaminated. No di_report_views records does not prove no delivery; reconcile logs and owner evidence. Prepare revised documents only after revision/evidence approval, never distribute automatically.

Live Ask: Everyone = all genuine eligible respondents; Your audience = snapshot matches every requested filter. Compute/freeze match server-side and prevent targeting changes after voting starts. Protected results RPC returns separate n, percentages and suppression. Update `LiveAskDetail`, `LiveAsks`, Home live cards and B2B exports; no Ask Versa mixing or changes to moderation/account-age/duplicates/credits/storage. No audience: Everyone only. Audience n<=overall; retain match provenance.

## Migration/deployment order, preservation and rollback
1. Isolated fixtures and compatibility baselines. 2. Add ledger/operations and permission guards; approve audited opening cutover, then switch all callers atomically. 3. Add demographic/exposure provenance and wrappers. 4. Genuine aggregate + eligibility predicates, update all consumers and version caches in a coordinated rollout. 5. Report revisions and Live Ask soft results. 6. Review evidence and only then separately approve Home integration.

New tables get grants/RLS/indexes together. Additive changes and compatible APIs preserve installed clients; no managed-schema edits. Forward rollback retains safe guards/history/ledger/revisions; never revive vulnerable grants or starter blending. Full restore loses newer records, so is not routine rollback.

## Acceptance gates and unresolved risks
Isolated tests cover anonymous/other-user attacks, profile bypasses, concurrent awards/spends/refunds and retries, replayed duels, authentic vote/Ask/Live Ask/perk UI readback, fake demographics overwritten/historical preserved, genuine-only results across every path, first-day campaign visibility, low-n privacy/differencing, exposure races/historical unknown, targeted subset<=overall, cache versions/false flips, immutable originals/revisions and Cairo DST (Drop still deferred). Repeat installed-client flows in staging. Production checks remain read-only until isolation is proved.

Unresolved: staging, thresholds/profile exceptions, balance evidence/admin adjustment policy, external report delivery. Lost exposure/profile-change history cannot be reconstructed. No live test writes.
