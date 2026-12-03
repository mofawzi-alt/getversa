
- home-v2-preview: never use Tailwind opacity modifiers on var() hex colors (e.g. bg-[var(--x)]/20) — Tailwind 3 emits nothing; use rgb(var(--x-rgb)/0.2). Keep element resets inside :where() so utility classes win.
- Vitest stays on v3: v4 requires Vite 6+ and fails to start with this project's Vite 5.
- Credit-changing helpers are service-only; client profile writes pass an invoker guard, and vote/Live Ask awards and spending lock the user row with NO KEY UPDATE to prevent duplicate bonuses without foreign-key deadlocks.
- Security mutation tests use an isolated local PostgreSQL fixture with explicit socket/port and stripped PG environment, never the shared Cloud database, so tests cannot contaminate production activity.
- Publishing/release and scheduled sender edge functions (release, pre-release check, release notify, and every cron-only notification/digest/pulse/editorial sender) must call `authorizePublishRequest` from `_shared/publish-auth.ts` first: only the managed scheduler secret, the service role or a signed-in admin may trigger them, and their schedules are managed HTTP schedules; the public anon key is not authorization.
