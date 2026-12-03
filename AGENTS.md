
- home-v2-preview: never use Tailwind opacity modifiers on var() hex colors (e.g. bg-[var(--x)]/20) — Tailwind 3 emits nothing; use rgb(var(--x-rgb)/0.2). Keep element resets inside :where() so utility classes win.
- Vitest stays on v3: v4 requires Vite 6+ and fails to start with this project's Vite 5.
