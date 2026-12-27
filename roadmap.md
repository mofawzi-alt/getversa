# Android web fixes — 23 Dec 2026
## Home pull-down refresh — 25 Dec
- [x] Connect Home to existing pull-down refresh without changing voting, results or layout; protect sideways, option and two-finger gestures.
- [x] Phone-sized browser: pull indicator follows touch, release refetches data and clears spinner, sideways gesture stays unchanged; 44 focused tests pass. No publish or Capgo. Physical iPhone check remains with the owner.

- [x] Worker registered on page load for web visitors; platform-neutral notification wording with Chrome guidance; first-party visit/sign-up tracking with admin split; Live Ask JPG/PNG only.
- [x] Android Chrome simulator pass (no account or votes saved, owner's choice).
- [ ] Real Android phone: Add to Home screen, push opt-in and one delivered push — needs the owner's device. iPhone app records visits only after the next app update.

# Accuracy and balance fixes — approved 21 Dec 2026 (preview only; no Capgo upload until the owner tests on iPhone)
- [x] 1. Ask Versa: exact-match answers only, genuine votes only, app-written numbers, 10-vote minimum per group, no invented groups (function live; answers shape unchanged for the published app).
- [x] 2. Ask Versa chips: real live questions with 10+ genuine votes and their real count.
- [x] 3. Under 10 genuine votes: no percentages, "X people voted, results at 10 votes" — done on Home, stories, collection, viewer, shared question page, Ask Versa, Explore, Browse, live debate, seasonal hub, history, archive, search, weekly results, highlights, pulse strip, pinned question, results window, classic Home card, taste/profile/predict/duel stats.
- [ ] 3b. Not yet covered: members' own result stories already posted, other strips inside classic Home page, the unused swipe feed and cinematic overlay. Older-screen changes were build- and test-checked, not opened one by one in the preview.
- [x] 4. Named pair with two photos always side by side on Home cards and story circles. Link-preview tag and chat/story share still carry one photo (needs a composed image).
- [x] 5a. Image instructions ban fake screens, receipts, account details and branded packaging.
- [ ] 5b. Visual review of the 264 brand questions (list saved in Files: brand-questions-to-review.csv) NOT yet looked at; then send the list; regenerate only after owner approves.
- [x] 6. Category read-through of all 1,186 live questions done; proposed corrections saved in Files (live-category-corrections.csv). Change nothing until the owner approves. Older unpublished calendar drafts not reviewed.
- [x] 8. Reported.
- [x] 9. Reported: all 18 questions for 22–27 Dec are approved with both photos; photos are not generated at publish time.
- [x] Seeder tab switched off in admin (code kept); Ask Versa no longer reads starter votes at all.
- [ ] Starter votes still stored on 1,136 questions (376,984 in total) and still added by: the older totals function used by four notification senders and four admin/creator tools, and the Decision Intelligence report total. 140 vote rows from 4 May–4 Jun 2026 have no account attached; origin unconfirmed. All wait for the owner.
- [ ] At release: notification senders and admin tools still read the older totals that include starter votes (weekly taste, live shifts, vote mattered, absence digest); needs owner approval because it changes the live backend.

# Consumer Experience 2.0 Preview

## Home brand pack banner — 23 Dec
- [x] Keep unstarted banner; show progress/Continue for partial packs and compact campaign summary banner for completed packs.
- [x] Save private per-user/per-campaign dismissals; exclude paused and ended campaigns; preserve editorial banners.
- [x] Phone-size English/Arabic navigation and simulated dismissal checks; 186 tests pass. No publication or Capgo upload.
- [ ] Owner's real iPhone check; actual dismissal save was not exercised against a real campaign during testing.

## Question Likes — built 21 Dec 2026, awaiting owner review
- [x] Backend live (read likes in batches, idempotent like on/off, tighter save rule that still accepts the published app's flame); 14 isolated database checks.
- [x] Heart beside Share on the Home card (all four layouts, English and Arabic), Browse heart replaces the flame, Likes figure and CSV column in admin question analytics.
- [ ] Owner review, then an approved publish and Capgo update. After that release, the flame can be retired from the save rule (needs owner approval).

## Ramadan 2027 — development stopped 18 Dec 2026 (owner: priority is validating the Ramadan collection, Calendar, scheduled publishing, importing and reporting)
- [x] Native iOS freeze recorded: no native app, Capgo, Facebook SDK or push infrastructure changes; Universal Links native part, TikTok SDK, new native tracking and any App Store build deferred until the owner reopens them.
- [x] Web sharing previews and genuine shared results complete; nothing published, no Capgo upload.
- [ ] Founder validation with real data (see Package A list below) — waits on the owner.

## Ramadan 2027 — Package B (web part complete; native part frozen 18 Dec 2026)
- [x] 1a. Question-specific preview tags on the shared question page (title, no-results description, own photo at share size, Ramadan line for collection questions); verified in preview.
- [x] 1b. Owner decided 18 Dec 2026 to keep the site's general VERSA preview in WhatsApp/iMessage; no server-rendering upgrade. Other readers receive the question-specific preview. Real-device preview test remains for after an approved publish, by 10 Jan 2027.
- [x] 2. Genuine results on the shared question page, shared result images from Home and the shared result story viewer; links shared from the iPhone app use the public site.
- [ ] 2b. Known, left as instructed: Classic Home, history and cinematic-result share links still use the page's own address inside the iPhone app.
- [x] 3a. In-app routing for opened getversa.app question/collection links (deliverable by Capgo; untested on a device).
- [ ] 3b. DEFERRED (native freeze). Universal Links: site association file added for the supplied Apple Team ID and existing app ID, limited to question/collection paths; published JSON content type, native Associated Domains entitlement and physical-device verification still need the coordinated native build and an approved publish.
- [ ] 4. DEFERRED (native freeze). Meta SDK and acquisition tracking verification (do not reinstall the SDK; Events Manager is founder-only).
- [ ] 5. DEFERRED (native freeze). Registration and first_vote conversion measurement.
- [ ] 6. DEFERRED (native freeze). TikTok acquisition tracking.
- [ ] 7. DEFERRED (native freeze). Prepare one coordinated native iOS App Store build; separate Capgo-deliverable changes from native ones.
- [ ] Ramadan sharing assets use "رمضان برأيك · Egypt decides."; ordinary VERSA branding elsewhere.
- [ ] Record remaining result inconsistencies for final launch validation: history, profile, taste screens, search, duels, predictions, classic Home's own cards, unused hot-topics strip.
- [x] Gender teasers corrected 18 Dec 2026: server-decided (signed-in voters, both genders at least 10 genuine votes), teaser and pinned-question line hidden otherwise; 10 isolated database checks. No live question currently reaches the minimum. Left untouched: Browse card demographic tags and the cinematic hint sentence (they tally vote rows, so members never see them).

## Ramadan 2027 — Package A (approved as implementation checkpoint 18 Dec 2026; frontend deployment not authorized)
- [x] Genuine totals on Home, collection, Live Debate, seasonal hub, Best Polls, feed, Explore, weekly top results, trending, category stories, shared question page, browse/swipe feeds, all story circles and the daily pulse strip.
- [x] Collection banner counts only unanswered questions the person is eligible for right now.
- [x] Downloadable Calendar CSV template includes release_time and collection.
- [ ] Founder-only validation with real data: create the collection, open it signed out, publish a Calendar row into it, first 8 AM run, a real timed release and opt-in push, physical iPhone.
- [ ] Calendar has no rows after 27 Oct 2026 (last published 14 Oct): owner needs to schedule new questions.

## Selected security findings — December 9
- [x] Restrict poll boost records to admins and trusted services; four isolated role tests passed, live policy confirmed, selected finding marked fixed.
- [x] Selected follows, theme catalog and daily configuration findings reviewed as intentionally shared data and ignored with feature-specific explanations; no feature changes.
- [ ] User profile exposure remains active: awaiting owner approval for coordinated profile reads and server restrictions; broad table SELECT currently overrides earlier column grants. No changes to users or other findings.

## Current request — immersive Home V2 layout
- [x] Refine the existing four templates, edge-to-edge imagery, compact stories/header and floating five-destination navigation; frontend only.
- [x] Verify iPhone English/Arabic rendering (375/390/430px), scroll-direction header, existing guest tap/swipe/reload, signed-in stories/search/Ask/navigation and 25 focused tests. Bold verified with browser-only fixture; no records changed. Not published.

## Current fix — signed-out homepage
- [x] Restore guest Home V2 questions and existing five-vote local flow; verified real signed-out browsing, choice persistence, sign-up gate, no database vote writes, and 27 focused tests. Not published.

## Selected security fixes — December 4
- [x] Restrict both notification-governance function overloads to trusted server callers; preserve their behavior. Verified live grants and isolated role tests; both selected findings marked fixed.
- [x] Protect raw weekly leaderboard history while preserving existing leaderboard screens and admin access. Verified live owner/admin policy and isolated role tests; selected finding marked fixed.
- [ ] Reaction privacy fix awaits owner approval: restricting raw rows requires updated reaction-total reads; older published clients would otherwise display only their own count.

## Current priority — approved isolated Home V2
- [ ] Implement the approved Round 4 design using existing components and business rules in a separate test draft; preserve live Home and all consumer/admin/B2B features.
- [ ] Verify configurable five-question Today's Drop, persistent progress, market-correct timing, genuine-evidence/insufficient-data states and existing navigation in the isolated preview.
- [ ] Deliver a working visual and functional preview for owner review; do not deploy, publish, activate Phase 2/multi-country migrations or implement Phases 3–5.

## Final approved-direction corrections
- [x] Share the ten-vote percentage gate across all preview formats and immersive cards.
- [x] Hide unsupported editorial findings with one compact early-stage message; strengthen cinematic contrast only.
- [x] Verify 23 focused tests and authenticated count/choice/immersive/breakdown rendering; confirm preview-only acceptance scope, no new migrations and separate publishing.

## Focused owner refinement
- [x] Compact existing hierarchy; strengthen immersive comparisons and human Live Ask identity without moving sections.
- [x] Remove repeated intelligence actions, correct post-vote labels, add occasional existing-profile entry and explicit Ask preview boundary.
- [x] Verify focused rules and authenticated mobile/desktop/Arabic rendering; keep all live changes on hold.

## Current draft: approved Round 4 integration
- [x] Connect only `/home-v2-preview` to existing isolated poll, vote, credit, Live Ask discovery/destination and navigation contracts without changing the approved layout.
- [x] Persist account/market/editorial-day Drop selection and read progress from recorded votes; default five, independent preview configuration, Egypt DST-aware timing; other markets inactive until configured.
- [x] Replace fabricated evidence with honest unavailable/example-data states and preserve existing images.
- [x] Run 18 focused behavior tests and authenticated mobile/desktop/Arabic preview flows; document blockers and keep production, Phase 2 and multi-country cutovers on hold.
- [ ] Live-cutover dependencies, not this preview: shared cross-device editorial selection/settings, approved genuine editorial evidence, real Live Ask function execution, physical iPhone and production release authorization.

## Security-first remediation
- [x] Contain unauthorized credit/streak changes and duplicate concurrent bonuses without resetting balances.
- [x] Verify containment in an isolated database and audit balances read-only.
- [x] Prepare security verification report and broader integrity plan for approval; do not execute it or change Home.
- [x] Phase 1 isolation and compatibility verification — isolated test database confirmed; 21 API checks and 5 preview tests passed with authenticated mobile and desktop coverage.
- [ ] Phase 1 gaps — isolated testing approved and in progress for scheduled poll release, live in-app updates, and native iPhone behavior; the real Ask Versa AI path (mocked in testing) and the 30-day Live Ask account-age restriction remain unverified or unchanged.
- [x] Emergency containment: daily release, pre-release check and release notification now reject anonymous/anon-key/forged callers; schedules replaced at identical times with authenticated managed schedules.
- [ ] Verify first authenticated scheduled runs (hourly pre-release check, 05:00 UTC release and 05:05 notify) succeed.
- [x] Emergency containment 2: 16 scheduled senders (digests, pushes, pulse, breakdown scan, campaign drip, editorial stories, leaderboard reset) reject anonymous/anon-key/forged callers; 17 schedules replaced at identical times.
- [x] Emergency containment 3: every notification sender now rejects the public key; duels/messages moved to verified server-side notify-social-event; database triggers deliver through a private one-time queue. Pending: real two-account duel/message push check and iPhone check.
- [ ] Hourly `result-flip-alert-hourly` job calls a function that does not exist (404 every hour) — owner decision.
- [ ] Phase 2 completion PARTLY done in draft "Phase 2 completion (isolated)" (ledger, opening balances, idempotency + refund DB logic, admin approval; 28/28 tests). Stopped: workspace out of credits. Remaining: wire Ask Versa/Live Ask/app to request IDs, stuck-request cleanup schedule, re-verify notification fixes, browser/regression/live-update/unstable-network tests, cutover+rollback plan, iPhone checklist.
- [x] Read-only credit reconciliation done (64 match, 9 streak-explainable, 11 small unexplained surplus totalling 41; none below). Report in Files. Opening balances await owner approval.
- [ ] Phase 2 credit ledger — built and tested in draft "Phase 2 — Credit ledger (isolated)"; awaiting owner approval; live 84-account reconciliation pending.
- [ ] Multi-country corrections — built and tested in draft "Multi-country corrections (isolated)"; not deployed; notification timing, duplicate prevention, visual checks pending.
- [ ] 1,000-row Data API cap — platform-wide integrity audit and server-side aggregation/pagination fixes, in the genuine-evidence/analytics phase, with >1,000-row isolated tests.
- [ ] Deferred: market-aware calendar categories, topics and image scene options.
- [ ] Later remediation cutovers — waiting on Phase 1 gap closure and explicit approval before each production cutover.
- [ ] Determine external Decision Intelligence report delivery — owner is unsure; view logs are empty but do not rule out manual delivery.

- [x] Build the admin-only `/home-v2-preview` route without changing `/home` or `/`.
- [x] Add the Hybrid Experience interface with blue/red accents and English/Arabic RTL.
- [x] Demonstrate all six content formats and local-only voting, results, skips, credits, stories, search, guest states, Daily Drop completion, and immersive browsing.
- [x] Verify the preview end to end and confirm that it performs no production database writes.
- [x] Stop after the isolated preview; production rollout still requires explicit approval.

## Pre-launch technical priorities — recorded only, not implemented

- **A. Genuine opinion evidence:** Exclude synthetic baseline votes from Ask Versa's 50-vote guardrail and from genuine opinion/confidence claims.
- **B. Failed-generation credit recovery:** Add a safe, idempotent refund or transaction recovery path when AI generation fails after credit deduction.
- **C. Live Ask onboarding friction:** Replace the blanket 30-day account-age restriction with abuse-resistant alternatives such as staged limits, reputation, and stronger moderation.
- **D. Product-photo moderation:** Distinguish legitimate consumer product comparisons from merchant advertising instead of blocking every visible brand logo.
- **E. Entity-specific Ask Versa answers:** Prevent broad-category fallbacks from being presented as answers to entity-specific questions.
- **F. Demographic evidence quality:** Define sample-size, confidence, and suppression policies; do not treat 15 subgroup votes as inherently reliable.
- **G. Cairo scheduling:** Use the `Africa/Cairo` timezone and its actual daylight-saving rules rather than assuming a permanent UTC+2 offset.

## Current request — final Home V2 refinement
- [x] Compact results, overlays, spacing, safe areas, Ask entry and floating navigation.
- [x] Restore eight configured categories on Home and Explore without record changes; vary For You category order; reuse existing pagination to reach later category questions.
- [x] Verify iPhone English/Arabic rendering, all eight category selections with real questions, guest tap/swipe/reload, story controls, signed-in breakdown and Ask, and 27 focused tests; not published. Native status-bar appearance still requires a physical iPhone.

## Category retrieval follow-up
- [x] Query selected categories directly through existing paginated feed, independently of loaded Home questions; preserve Drop selection.
- [x] Verify all eight real category selections, direct full-dataset published-category paging, English/Arabic empty states, iPhone templates/header/navigation, tap/swipe/reload, stories and 32 focused tests together; no publication. Physical native status-bar verification remains device-only.

## Home V2 scale and immersion pass
- [x] Stories ~22.5% of width (~3.8 visible), portrait 4:5/3:4 posts with question and options on imagery across all four templates, compact Ask and guest prompt, inactive/empty Today's Drop hidden (its questions stay in the feed), 78% glass floating bar.
- [x] Verified at 390x844 English/Arabic and 393x559: tap and swipe votes, stories, header hide/reveal, 32 focused tests; not published. An active Today's Drop was not on screen during this check; Instagram reference screenshots were not attached.

## Home V2 sharing restoration
- [x] Share icon on every non-Live-Ask question (before and after voting) opening the existing ShareButton, WhatsApp link, SharePollToFriendSheet (chat + Add to Story) and branded ShareImageCard; results passed only when already visible to the viewer.
- [x] Verified in preview as guest and member with the phone share menu stubbed: link, WhatsApp text, copy, friend sheet, branded image file, full-screen view. No real message or story was sent; real iPhone apps untested. Live Ask cards have no share icon.

## Ramadan 2027 — Package A (18 Dec)
- [x] Additive migration: editorial flag + Arabic title/description on campaigns; release time, opt-in push, push marker and authentic-photo flag on Calendar rows; two collection report functions.
- [x] Timed releases: 5-minute check, atomic claim, silent by default, optional one push per batch; approval warnings cover timed rows.
- [x] Owner decision (18 Dec): morning release moved to 8 AM Cairo, driven by the saved admin hour (hourly check; fallback push 8:05).
- [x] Banner on new Home + editorial collection page (linked questions, newest first, neutral wording, EN/AR).
- [x] Admin: editorial toggle/Arabic fields/artwork, link questions, safe unlink/delete, collection report with date range, demographics and CSV.
- [x] Calendar: release time + push + authentic-photo controls, CSV column and template.
- [x] Tests: 14 app-rule tests, 8 isolated database checks, preview checks in English and Arabic. Not published.
- [ ] Awaiting owner approval of the Package A checkpoint before Package B. Open owner decisions: let signed-out visitors see the collection; auto-link Calendar rows to a collection on release.
- [ ] Not yet exercised with real data: a real timed release and its push, the real launch push, and a real editorial collection (none exists yet).

## Round of 21 Dec (owner decisions)
- [x] Notification texts, admin tools, exports and Decision Intelligence totals use real votes only (live).
- [x] 375 category corrections applied; "Quality" and "Deal breaker or not really?" left as they were.
- [x] Home feed: Drop, then 5–9 vote questions closest to 10, then newest; older than 60 days with under 5 votes left out of the main feed (still in link, search, category).
- [x] Brand photos: 52 fake-screen photos regenerated and live (41 questions).
- [ ] Waiting on owner: the remaining 139 logo/packaging photos, left for later on the owner's word.
- [ ] Waiting on owner: iPhone test, then approval for publish and Capgo upload.
- [x] Starter votes stay stored and excluded (owner decision); CSV backup saved in Files.

## iPhone swipe — 22 Dec
- [x] Prevent finger taps from answering on Home; preserve mouse/keyboard and other controls.
- [x] Verify horizontal swipes, short touches and vertical scrolling in phone-sized preview; 135 tests pass.
- [ ] Owner Safari check before any release or Capgo upload.
- [x] Tap and swipe both answer on every question card; one-time "Swipe or tap to choose" hint. Phone-sized preview checks and 143 tests pass.
- [ ] Owner Safari check on iPhone before any release or Capgo upload.

## Whole-card swipe — 22 Dec
- [x] Restore finger-following whole-card movement on Home and Browse without changing voting or vertical scrolling.
- [x] Test gesture safeguards and both running screens: 147 tests pass; whole-card tilt, settling and vertical gestures checked in preview. No publish, native changes or Capgo upload.

## Instant results, smaller photos, feed carousels — 23 Dec
- [x] Instant result after a pick (early counts under 10, bars from 10, majority/minority/tie line) on feed, Drop, collections, shared page.
- [x] Feed photos about a third shorter; full photo in expanded view.
- [x] Swipeable category collections in For You (3–5 questions, max 2 per session, no duplicates, summary slide, RTL).
- [x] Guest phone-size checks in English and Arabic; 160 tests pass. Not published, no Capgo upload.
- [ ] Owner check on iPhone: finger swipe on a collection, signed-in voting, Today's Drop and a collection page.

## Feed end and first-vote line — 23 Dec
- [x] Automatic loading in place of "Keep discovering"; unanswered first, answered after; no repeats; end card only when nothing is left.
- [x] "You're the first to choose" line. Guest phone-size checks in English and Arabic; 167 tests pass. Not published, no Capgo upload.
- [ ] Owner check on iPhone and with a signed-in account (next Drop time on the end card shows only for signed-in members).

## Image pinch zoom — 23 Dec
- [x] Temporary image-only zoom on shared poll cards and stories, with gesture and timer safeguards.
- [x] 172 tests pass; two-finger phone-size checks in English/Arabic for feed, split cards, carousels and Daily Pulse. No publishing or Capgo upload.
- [ ] Owner iPhone check; signed-in Drop and other story viewers not exercised in the browser.

## Morning return — 23 Dec
- [x] "Yesterday's results" carousel above Today's Drop (pick + result if voted, choose first if not, hidden when empty, folds to one line once seen).
- [x] Morning Drop push leads with yesterday's winning option from 10+ genuine votes, else "N new choices are waiting"; English/Arabic per person. Live from the next morning send.
- [x] 198 tests pass; signed-in phone-size checks in English and Arabic with stand-in answers and counts in the test browser only. Not published, no Capgo upload.
- [ ] Owner iPhone check; the notification itself was not sent as a test.

## Cleanup and video questions — 24 Dec
- [x] Turned off 20 questions (3 named + 17 Sahel / North Coast); votes kept, nothing deleted.
- [x] Video questions back on Home: full-card or per option, muted/inline/looping, still-frame fallback, 5 MB MP4 limit, share previews use the still, Admin video vs photo comparison.
- [x] 233 tests pass; guest phone-size checks with stand-in clips, nothing saved. Not published, no Capgo upload.
- [ ] Owner: upload a first real video question in Admin and check it on iPhone (app needs its next update).

## Shared Admin question uploads — 24 Dec
- [x] Shared JPG/PNG photo and MP4 video validation, including contents and extension; preserve existing size limits.
- [x] Verified existing-question full-card and per-option video saving with separate still frames; browser intercepted all uploads and saves, no live questions modified.
- [x] Publishing requested for getversa.app; deployment completion is not yet verified.

## Attach five uploaded videos — 24 Dec
- [x] Uploaded five original MP4s (all H.264, under 5 MB) and extracted/uploaded five JPG stills.
- [x] Basbousa/Kunafa: 681ac911-53fd-48c8-b857-89ce0577f240, matched by name; brunch: 1006d573-6bdf-4420-a9d4-64dadde12fea, Foul & Ta’ameya / Avocado Toast matched by name; Cardio full-card: 471e2c1f-ec2c-4970-b984-07f7cd9f563f.
- [x] Changed video fields only; existing option photos retained as fallbacks, Cardio gets its extracted full-card poster. Four extra option stills saved in poll-images under the question IDs, named <option>-20261224-still.jpg.
- [x] Verified unchanged question fields and vote-row counts (3 / 8 / 15); activation untouched, notification triggers not invoked.
- [x] Browser: four real option videos play on Home (one question selected locally at a time); Cardio file plays directly, existing Female audience preserved. No picks submitted.
- [x] Re-publish approved web state.

## Videos with sound + Home sound button — 24 Dec
- [x] Re-uploaded the five videos with sound (new file names ...-sound-20261224.mp4) plus five stills; only video fields changed on 681ac911 (Basbousa A / Kunafa B), 1006d573 (Foul & Ta'ameya A / Avocado Toast B), 471e2c1f (Cardio full-card + poster).
- [x] "Heater or blanket?" does not exist (questions or calendar); nothing created, video not uploaded.
- [x] One sound button per Home video card; shared on/off choice across questions; both option videos sound together. Tested (unit + phone-size browser, no picks).
- [ ] Real iPhone / iPhone-app sound not checked.

## Seven-day Home video test — 24 Dec
- [x] Confirmed Basbousa appears on published Home for fresh guests (card 44 before this change).
- [x] Cardio audience changed to everyone; text, photos, videos, votes and schedule untouched.
- [x] Home-only seven-day exception through 31 Dec 11:35 UTC: three named video questions as standalone For You cards 2, 5, 8, everyone including guests; no duplicates in Drop/carousels.
- [x] Verified guest/member Home placement, including already-answered questions; 243 tests pass and build OK.
- [x] Publishing requested for getversa.app; deployment completion not yet confirmed.

## Full-screen video audio leak — 24 Dec
- [x] Reproduced: Home's underlying video resumed after scrolling past its full-screen copy onto a photo.
- [x] Full-screen viewer exclusively owns playback until closed; Home stays silent underneath, normal Home behavior unchanged.
- [x] Phone-size browser: both option sounds, video → photo silence, next-video sound continuity, close-to-Home resumption, Home off-screen pause; no picks made.
- [x] All 247 tests pass; build OK. No publish requested for this fix; physical iPhone check remains with the owner.

## Home feed visual refresh — 24 Dec (preview only)
- [x] Cards sized to 88% of the visible screen (typography / results cards 56%); checked at 375, 390 and 430 wide.
- [x] Five layouts: comparison, single photo, video-first, typography, "Egypt said" results card; no dark overlay, question and options outside the media, small header, category accent colours, filler subtitles hidden.
- [x] Optional presentation style per question in Admin (create + edit); automatic choice by media; never the same layout more than twice in a row.
- [x] Same look in Today's Drop, Yesterday's results and collections (owner confirmed).
- [x] Tests pass; phone-size checks in English and Arabic, long text, video with sound button, signed-in Drop and full-screen view; no votes written.
- [ ] Owner approval, then publish. No Capgo upload until approved. Real iPhone / Android device check (notch, home bar) still with the owner.

## Silver Versa branding — 24 Dec
- [x] Use the uploaded logo for app icons and card marks; use its silver lettering only for headers and share images.
- [x] Verify Home, sign-in and Privacy silver wordmarks in the phone-size preview; compilation passed.
- [x] Save the change without publishing or touching Capgo.

## Report labels + Home personalization — 25 Dec
- [x] Decision Intelligence report: only counted age, gender, city and decision-dimension groups (10+ votes); invented personality labels removed. Live Ask Insights archetype card hidden until it has data. Published with the choice-text fix.
- [x] Personalization built for the preview only: members with 20+ choices, 3 matched + 2 shared questions per five; guests and under-20 unchanged.
- [x] Admin → Analytics → Retention: personalized vs normal Home (picks per visit, Day 2 / Day 7 return); fills once published.
- [x] Two test profiles compared on today's real questions (Files: home-personalization/two-test-profiles.md).
- [x] Owner answered: the 5–9-vote block still comes first, but 60% of it is ordered by the member's taste. Applied; two-profile comparison re-run.
- [x] Owner approved and personalization went live 25 Dec. Not checked signed in as a real member in the browser.

## Taste fixes + go live (Part A) and one identity (Part B) — 25 Dec
- [x] A1 Dimension direction: the slider was drawn reversed (display only); fixed on both profile screens so label, slider and score agree. Found separately: 436 of 474 existing question tags simply give option A to the first side, often on an unrelated dimension, so scores are unreliable until re-tagging (B9).
- [x] A2 Taste stats read the member's full vote history (no 1,000 cap).
- [x] A3 Fixed random comparison group: about 1 in 5 members with 20+ choices keeps the normal feed (5 of 26 today).
- [x] A4 Personalization made live; publishing requested 25 Dec. Capgo untouched.
- [x] B5 Final names approved 25 Dec, including "The Good-Life Explorer" / «المستكشف الرايق» / «المستكشفة الرايقة» for Experience + Indulgence; "The Healthy Pioneer" and "The Healthy One" stay. Final list in Files (taste-identity/final-identity-names.md).
- [x] B9 All 1,273 questions re-checked with the approved rules (396 tagged, 877 none), every member's scores recalculated from full history, votes untouched; backups and the full tag list in Files. New or reworded questions are tagged automatically (tested on one real question).
- [x] B6 One identity on the taste profile, Profile, other members' profiles, friend match, share card and taste stories; letter types, old archetypes and their pages removed.
- [x] B7 Early read under 20 choices, full identity from 20.
- [x] B8 Share card (story size, link), You vs Egypt (100+ members), friend match, monthly shift, rarity (100+ members), "Adventure Score" removed. Weekly recap wording approved, switched on and its sender deployed 25 Dec.
- [x] B10 Admin: question results by identity and leaning (10+ members), Egypt's identities by week. Today no group reaches 10 members, so both show their empty state.
- [x] Owner approved the release 25 Dec; weekly recap wording is on. No Capgo. Not checked: Admin screens as the real admin account (opened with stand-in admin access in the test browser), a member under 20 choices on screen, real iPhone.
- [ ] The old first-questions reveal is only inside the unused swipe screen; it now shows the early read but is not reachable in today's app.


## Photo quality gate + media cards — 25 Dec (preview only)
- [x] Home comparison photos are edge to edge with a thin middle gap; question, answer boxes and meta keep their margins. Age/city breakdown display now starts at 20 matching votes, with the requested English/Arabic note.
- [x] Koshary/Feteer uploaded as option videos with matching JPG stills; series actor/story question uses typography. No notification sent; votes and wording unchanged.
- [x] AI quality review, one-pass photo regeneration and re-check, private Admin flags/before-after view and weekly checked/flagged/fixed summary built. Automatic hold for new/changed media is prepared but off until owner approval.
- [x] First repair: rooftop dinner/street food pair passed its second AI check; before/after visually reviewed.
- [x] Stopped after ten repair attempts: three passed, two borderline, five held. Partial audit: 201 saved reviews; before/after sheet and borderline list prepared for owner review. Repairs changed shared live photos and left five questions inactive; presentation changes remain unpublished.
- [ ] Remaining active-question audit and repairs await owner review of the first batch. Future automatic hold remains off.
- [ ] Owner approval, then publish and enable the new-question hold. No Capgo upload.

## Two Egypt questions — 25 Dec
- [x] Create two Calendar drafts directly, without CSV: Money at 14:00 Cairo (25–60), Food at 21:00 Cairo (all ages); exact owner English/Arabic text and four generated JPG photos.
- [x] Owner chose additional questions alongside existing releases; existing questions unchanged. Photos visually reviewed and prepared as two approval sheets.
- [ ] Photo approval, then approve only these two drafts for their timed releases. No notifications requested; no website publish or Capgo changes.

## Fresh Home feed — 25 Dec (preview only)
- [x] Seen tracking (2+ seconds on screen): members in their account, guests on the device.
- [x] Order on every load/refresh: today's unseen, other unseen (photo/video mixed), changed results, seen-unanswered, answered last.
- [x] Pull-down refresh with light haptic and "You're all caught up"; automatic refresh after 30+ minutes away.
- [ ] Owner check on a real iPhone, then approval to publish. No Capgo upload.

## iPhone logo fix — 25 Dec
- [x] Header/splash logo and every shared card now read the silver Versa lettering from the published web address instead of the app's own bundle, where the file was never copied.
- [x] Small round Versa mark in every question card header fixed the same way; it is a separate file that had been missed.
- [ ] App rebuild needed before the logo appears on a physical iPhone. No publish, no Capgo upload.

## Honest early result tally — 25 Dec (preview only)
- [x] Under ten member votes: exact raw option counts, no percentages or majority line.
- [x] Separate guest result storage and consumer aggregate; analytical, export and brand-report sources unchanged. Guest totals never unlock percentages.
- [x] Verified live result refresh and ten-member-vote unlock in a phone-sized browser with controlled data; isolated guest privacy/deduplication/conversion tests pass. No real test votes, publish or Capgo upload.

## Consumer demographic teaser — 25 Dec (preview only)
- [x] Remove the breakdown unlock promise and consumer age/city bars; replace with one factual age-or-gender teaser only.
- [x] Server requires a signed-in voter, 20 member votes overall and five in the named group; no counts, percentages, ties or guest evidence. Brand reports unchanged.
- [x] Verified thresholds/privacy in an isolated database, component tests and signed-in phone-sized Home with controlled responses. No real voting, publish or Capgo upload.

## Home unlock moments — 27 Dec (preview only)
- [x] Add one short post-vote toast for existing Taste Identity progress/unlock, traits, vote milestones and streak milestones; queue collisions by the owner's priority.
- [x] Keep guest notices on-device, carry seen guest notices into the account on sign-up, and route the 20-pick guest identity toast to Sign Up.
- [x] 344 app tests pass; phone-sized guest checks verified the Smart spending trait and 5-pick progress toast in English and Arabic, with guest result writes intercepted. Member reveal-tap UI was not exercised; no real votes, publish, native changes or Capgo upload.

## Repost — 27 Dec (preview only)
- [x] Repost icon with genuine count between Like and Share; one tap reposts, one tap undoes; signed-out tap goes to Join. Reposts stored separately from votes and likes, always on the original question.
- [x] For You: an unanswered question reposted since the person last saw it takes an occasional place with one combined line ("Ahmed and 3 others reposted this"); never shown twice, never labelled new; no reposts = feed unchanged. Following: questions reposted by followed accounts lead.
- [x] Names shown to signed-in members only (owner confirmed); own, blocked and unfollowed-private reposts left out; no voting choice returned. English and Arabic.
- [x] 354 app tests, 6 isolated data checks and a phone-sized browser check (visitor + signed-in, controlled responses, nothing saved) pass. Not checked: a physical iPhone, and a real repost between two real accounts. No publish or Capgo upload.


## Video poll rotation — 27 Dec (Home V2 preview)

- Unanswered video questions lead the high For You slots; one answered video can join them.
- The answered choice rotates between visits and never repeats a video that was high on the previous visit. A lone answered video rests in the shuffled section until another video arrives.
- Selection is stored per device and member/guest with question IDs only. Voting, results, card layouts and other feeds are unchanged.
- Verified with 366 app tests and a phone-sized guest browser check using local guest picks only: mixed visits put the unanswered video first, later visits rotate without repeats or duplicate cards, and no vote request is written.

## AI host video questions — 27 Dec
- [x] Publish the New Year’s Eve dinner and 2026 level-up questions for Egypt, all ages and genders, with the exact English and Arabic text.
- [x] Store both original MP4s and first-frame JPG posters in our own storage; no Drive links and no other poll records changed.
- [x] Add the small localized “AI host” label only to full-card videos tagged `ai-host`; the existing sound button plays the original audio after unmute.
- [x] 368 app tests and a phone-sized fresh-visitor check pass: For You positions 1 and 4, both labels and videos present, unmute verified, no votes written. No publish or Capgo upload.
