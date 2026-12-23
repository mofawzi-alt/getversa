
- home-v2-preview: never use Tailwind opacity modifiers on var() hex colors (e.g. bg-[var(--x)]/20) — Tailwind 3 emits nothing; use rgb(var(--x-rgb)/0.2). Keep element resets inside :where() so utility classes win.
- Vitest stays on v3: v4 requires Vite 6+ and fails to start with this project's Vite 5.
- Credit-changing helpers are service-only; client profile writes pass an invoker guard, and vote/Live Ask awards and spending lock the user row with NO KEY UPDATE to prevent duplicate bonuses without foreign-key deadlocks.
- Security mutation tests use an isolated local PostgreSQL fixture with explicit socket/port and stripped PG environment, never the shared Cloud database, so tests cannot contaminate production activity.
- Publishing/release and scheduled sender edge functions (release, pre-release check, release notify, and every cron-only notification/digest/pulse/editorial sender) must call `authorizePublishRequest` from `_shared/publish-auth.ts` first: only the managed scheduler secret, the service role or a signed-in admin may trigger them, and their schedules are managed HTTP schedules; the public anon key is not authorization.
- Notification senders (send-push-notification, notify-campaign-launch) accept either `authorizePublishRequest` callers or a single `outbox_id` naming an unclaimed `notification_outbox` row for that function; database triggers queue via `public.queue_push(...)` instead of calling `net.http_post` with a key, so no credential lives in SQL.
- User-triggered person-to-person pushes (duels, messages) go through `notify-social-event`, which verifies the event in the database and derives recipient and text server-side; clients never call send-push-notification.
- Home V2 integration stays inside the protected preview route and its adapter; production Home and APIs remain unchanged so visual review cannot replace live behavior.
- Home V2 Drop selection and configuration use preview-namespaced account/market/day storage, while completion reads existing vote rows; UI state must never control credits or publishing.
- Home V2 counts read only the existing real-count view; breakdowns reuse get_demographic_poll_result (own age/city, ≥10 matching votes) and useGenderSplitTeaser, and Versa Intelligence shows only approved breakdown_findings with ≥10 votes, hidden when none, because full cross-tabs are admin/brand-only.
- The Button preview variant applies only caller classes to preserve approved Round 4 geometry without changing any other Button variant.
- Home V2 example polls exclude every other example account from notification recipient predicates, with the matching account as creator, so inserting examples cannot queue outbound pushes.

- Answering by touch goes through `useVoteGesture` (`src/hooks/useVoteGesture.ts`, rule in `src/lib/voteGesture.ts`) on options marked `data-vote-side`: native touch listeners with `touch-action: pan-y`, never pointer events for fingers, because iOS WebKit cancels pointer gestures mid-drag; the answer is decided on lift (tap or sideways swipe), the follow-up click is blocked, and vertical scrolling never submits votes. Cards with their own drag animation call `classifyGesture` instead.
- Home V2 opens Ask through a localized preview-evidence disclosure; the existing Ask page and AI service remain unchanged so example evidence cannot be mistaken for verified findings.
- Home V2 honors explicit content-format tags and otherwise uses assignHomeV2Templates (src/lib/cardTemplates.ts): split VS for visual comparisons, bold for debates, color for practical decisions, cinematic otherwise, never repeating consecutively; production Home keeps assignCardTemplates.

- Home V2 percentage displays share one evidence gate across standard and immersive cards; aggregate counts never authorize editorial, demographic or temporal findings.
- Home V2 opts into the existing feed's fresh-question supplement and refresh fallback, deduplicating across pages so weighted pagination cannot hide newly published questions; classic Home keeps its original feed behavior.
- Consumer demographic results (get_demographic_poll_result) are enforced server-side: signed-in only, caller's own age group or own city one at a time, ≥10 matching genuine votes; admins and the poll's campaign clients keep full access, so UI gating is never the only privacy control.
- Results (percentages, winners, majority/minority labels) appear only from 10 genuine votes, decided by `resultsReady` in `src/lib/resultGate.ts`; below that every screen shows `lowVoteLabel` ("X people voted, results at 10 votes"), so the minimum cannot differ between screens. Exception: after the person's own pick, `pickResult` (`src/lib/pickResult.ts`) shows raw counts and the majority/minority/tie line; a guest's pick is display-only (`uncountedPick`) and never unlocks percentages. Starter votes are never counted: member screens read `genuineResultsRpc`/`fetchGenuineCounts`, never `get_poll_results`.
- Home V2 guests use the existing public feed and classic local guest-vote storage/migration; profile targeting stays enforced for members, and local guest choices never change genuine counts or credits.

- Home V2 content-first layout is scoped to its stylesheet and card/page classes; scroll-direction header visibility is presentation-only and must not change feed or voting state.

- Home and Explore category choices use the existing VERSA_CATEGORIES catalog, never loaded-poll presence; presentation-only For You interleaving retains eligibility, ranked order within categories, and all items.

- Home V2 category browsing uses a separately keyed category-filtered instance of the existing paginated feed; merge its questions for voting/evidence but never add them to Daily Drop candidates.

- Category tiles on Home's discovery sheet and the Categories page share `src/components/category/CategoryTile` (icon, accent, description per VERSA_CATEGORIES entry); it is presentation-only and never decides which categories or questions exist.

- Editorial collections are `poll_campaigns.is_editorial` rows whose questions are `campaign_polls` links only; collection actions never set `polls.campaign_id`, delete or deactivate a linked poll, because linked questions belong to Home and Categories.
- Calendar publishing claims each row atomically (approved → published) before creating its poll; rows with a Cairo `release_time` are published only by the timed run and stay silent unless `notify_on_release`, and the morning run follows `daily_poll_settings.release_hour_cairo`, so retries and overlapping schedules cannot publish or notify twice.

- A/B result totals shown to consumers come from the server aggregates in `src/lib/genuineCounts.ts` (`fetchGenuineCounts` all-time, `fetchGenuineWindowCounts` for a period, hour-rounded), never from tallying `votes` rows or from `get_poll_results` in the app, because members can read only their own vote rows and starter votes must stay excluded.
- Question audience targeting on Home V2, collections and the collection banner count goes through `src/lib/audienceMatch.ts` (`questionEligibleFor`; "all" in any case = everyone; age ranges match by overlap), so one eligibility rule decides what a person sees and what is counted for them.
- Calendar rows may carry an optional `collection_id`; the release job links the published question via `collectionLinkRow` only to an editorial collection, and a failed link never undoes publication.
- Shared-question link previews come from `buildSharePreview` (`src/lib/sharePreview.ts`) rendered by `SharePreviewHead`: question, options and photo only, never results, and nothing for unpublished or unreleased questions; shared links use `shareOrigin()` so the iPhone app never shares its internal address.
- Links that open the iPhone app are routed only through `deepLinkPath` (`src/lib/nativeDeepLinks.ts`), an allow-list of getversa.app question and collection paths, registered after first render so cold launch stays untouched.
- Gender teasers and the pinned-question gender line read only `fetchGenderTeaser` (`get_gender_teaser`): the server releases two rounded percentages to signed-in voters when both genders have ≥10 genuine votes, and the UI hides the teaser on anything else, so the privacy minimum is never a client-side check.

- AI question-image wording lives in `supabase/functions/_shared/image-standards.ts` (`editorialImageStandard`) and every image path passes the question plus both options to it; per-function prompts add only market, cast, scene brief and dimensions, so the owner-approved pair rules cannot drift between paths.
- Question likes are read and written only through `src/lib/pollLikes.ts` (`get_poll_likes` batched per screen, `set_poll_like` idempotent on/off) and shown with `LikeButton`; they are `poll_reactions` rows of kind `like`, never votes, so counts stay correct under repeated taps and never open a per-card live connection.
- Ask Versa (`ask-versa` function) answers only an exact-match question with 10+ genuine votes, writes every number itself, and validates the model's one-sentence phrasing against that question's own figures; the model never sees the user's wording or other questions, so numbers and groups cannot be invented.
- Two named options with a photo each always use the side-by-side layout (`mustShowBothPhotos` in `src/lib/cardTemplates.ts`), overriding the no-repeat rule and format tags, so neither option is favoured.

- The main Home V2 feed order comes from `orderMainFeed` (`src/lib/feedPriority.ts`) over `get_home_feed_candidates`; category, collection and classic feeds keep their own order, and a failed read falls back to the weighted order so Home never goes empty.
- Server-side notification senders read totals through `_shared/genuine-results.ts`, never `get_poll_results`, because the latter can add starter votes.
- Feed carousels come from `planCarousels`/`withCarousels` (`src/lib/feedCarousels.ts`), chosen once per visit and removed from single cards; cards in `PollCarousel` take `inCarousel` and answer by tap only, because sideways movement is the track's native scrolling.
- For You's visit order: `extendSession` (`src/lib/feedSession.ts`); shown cards never move.

- Brand pack screens (`src/pages/BrandCampaign.tsx`) take order, next step and summary title from `src/lib/campaignPack.ts` and results from `pickResult` via `PackResult`; a question tagged `pack-only` is filtered out of Home by `isPackOnly`, so a pack's opener is not duplicated as a feed card.
