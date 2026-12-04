# Approved Round 4 — isolated working Home V2

## Open for owner review
Draft: **Home V2 — approved Round 4 integration (isolated)**

Open https://id-preview-7--c889c415-dd22-49d6-b112-8e85df955085.lovable.app/home-v2-preview.
The earliest invented example account is an administrator for automatic draft sign-in.
Fallback invented review login: `owner-review@example.com`, password `Draft-review-only-2026` (draft only).

## Implemented
- Existing paginated active-poll hook; profile market/age/gender filtering; interests prioritize discovery; existing friends-on-polls hook powers the Following filter.
- Existing `votes` insertion contract with vote-time country, age, gender, city and category. No new award API: existing protected triggers award credits. Confirmation reads actual balance delta.
- Existing genuine-count view (`real_votes_a`, `real_votes_b`) rather than effective/starter totals. Examples remain labeled as examples. Unreadable counts suppress percentages. Unsupported city/subgroup/time-series intelligence never uses fixtures.
- Five-question Drop by default. Admin review controls independently change 1–20 questions and preview-only activation. Publishing volume remains unchanged.
- Local persistent editorial selection is namespaced by account, market and IANA editorial day; progress reads recorded votes. Reload/reopen, capacity changes, skipped questions and duplicate protection checked. Egypt uses existing release setting (7 AM) with Africa/Cairo DST; AE/SA/OM timing stays inactive unless explicitly enabled only in preview controls. Unknown market timezone stays unavailable.
- Immediate active content remains available alongside the frozen Drop selection. Existing realtime hooks refresh new content; pagination remains usable.
- Approved split/cinematic/bold/color/insight/Live Ask card presentations, single pick marker, restrained unselected imagery, compact award and correctly framed immersive view retained.
- Categories filter within the preview (the legacy `/vote` destination redirects to Home). Search opens actual draft questions. Ask VERSA goes to `/ask`; Live Ask goes to `/live-ask/new`, and community-card options open the existing `/live-ask/:id` vote page rather than duplicating its moderation/eligibility logic.
- Inbox, Profile, friends, rewards and Taste Profile use existing destinations. English/Arabic language preference uses existing useT/LanguageContext; overlays stay portaled with safe-area spacing.

## Verification
- **18/18 Vitest behavior tests passed**: default five/configuration, selection persistence, account/market/day isolation, vote-only progress, capacity changes, Egypt winter/summer/DST transitions, Dubai inactive/activated timing, evidence provenance and suppression.
- Authenticated local draft browser at **393×591**: five actual votes, percentage readback, one pick marker, first awarded balance 10→14 (not hardcoded +1), full Drop 5/5, reload persistence, skip does not complete, capacity 5→3→5 preserves progress.
- Another fresh invented admin account: 0/5, actual vote, 1/5 after reopen; all referenced first-screen images loaded.
- Category filtering, search, immersive entry/return, Ask vs Live Ask, Inbox, Profile and Taste Profile navigation passed.
- **Arabic/RTL mobile and 1280×1800 desktop** rendered with no horizontal overflow; screenshots inspected. Immersive card fits 393×591 with option labels and footer visible. No browser page errors in completed navigation checks.
- Draft database readback: five distinct votes had all four supplied vote-time demographics; zero notification-outbox rows before/after examples and voting.
- Latest harness diagnostics: build OK. No manual build/typecheck run.
- No production calls, paid AI generation, new images, deployments, publishing, migration recording or draft merges. Production Home/routes and security code unchanged. New Button variant is used only by preview presentation.

## Essential limitations / deferred dependencies
- **Shared cross-device/admin publishing settings are not implemented**: selection and preview configuration are browser-local, while votes persist in the draft database. No schema changes were introduced while Phase 2/multi-country cutovers remain held. The same browser survives reopen; a new device cannot be promised an identical editorial selection.
- Existing global queue generation remains Cairo-bound. Preview deliberately does not call it or repurpose its capacity as Drop size. Authoritative per-market editorial assignment/activation needs approved existing infrastructure before live launch.
- All content here is invented example data; actual test votes are labeled examples, not real human public evidence. No fabricated demographic, temporal or city statistics. Reliable published editorial data is absent, so supported editorial formats show insufficient evidence. Story circles retain approved labels but use early-stage content, not invented social facts; Friends and Live Ask lead to existing experiences.
- Real Live Ask vote-function execution, upload moderation, real Ask AI, notification delivery, reward spending, campaign/admin/B2B workflows and physical iPhone/Capgo were **not retested**. Their existing pages/contracts are preserved; destination checks are not claims that these entire workflows passed.
- Guest funnel is unchanged in production. This preview retains its existing admin-only guard; it does not loosen permissions to demonstrate anonymous voting.
- Phase 2 ledger code was not merged or rebuilt; current protected production baseline is retained. All 84 production balances/audit notes untouched.

No live-home replacement or publishing is authorized by this implementation.
## Focused owner refinement — 4 December 2026
- Preserved section order and navigation; compact header/stories/Ask, lighter corners and no card shadows. Larger comparison imagery (216px on short mobile, 260px elsewhere), bolder options and preserved single pick/VS alignment.
- Existing format tags retain approved templates; untagged content now selects split for different option images and cinematic for a shared image, not an arbitrary index rotation.
- Horizontal left-A/right-B gestures reuse existing sound feedback; vertical movement never votes. Immersive expansion remains available.
- Dark intelligence presentation, one breakdown action per card, optional distinct detail and corrected recorded-vote label. Occasional post-vote link opens existing Taste Profile/Decision Identity; no new scoring.
- Drop timing appears beside progress without a new banner. Settings, five-question default, market timing and vote eligibility unchanged.
- Ask entry explicitly distinguishes draft balance/example evidence from existing Ask functionality, including potentially unsupported suggested splits. Shared Ask code/paid AI untouched.
- 20 focused tests pass. Authenticated 393×591 mobile and 1280×1800 desktop, Arabic RTL, actual isolated vote/result/progress and reload, Ask disclosure/destination, immersive entry/return verified; zero runtime errors and horizontal overflow. Screenshots under `/tmp/browser/refinement/` inspected. No notifications queued.
- Existing live dependencies remain: shared cross-device Drop assignment/settings, verified editorial evidence, real AI/notification delivery and physical iPhone. This refinement does not resolve shared Ask suggestion relevance or Live Ask execution; those services are not changed or called for testing.
- No acceptance, merge, production writes/migrations, deployments, image generation or publishing.
