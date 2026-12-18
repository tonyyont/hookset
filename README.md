# Hookset

A mobile-first daily hook briefing, swipe triage deck, and taste engine for short-form video creators — built with Next.js 15, Tailwind CSS v4, and Neon Postgres, deployed on Vercel.

## Features

- **Thumb-first mobile swipe ritual:** Fixed safe-area bottom tab bar (`Deck · Vault · Taste`), direction-locked 60fps drag physics, velocity-reactive ink stamps (`KEEP` / `KILL` / `SHOOT TODAY`), and keyboard triage (`← Kill · ↑ Shoot · → Keep · Space Teardown · Z Undo · M Mute`).
- **Real 5-second visual opener filmstrip:** Every card displays real `0.0s / 2.5s / 5.0s` keyframes with a tap-to-zoom lightbox storyboard modal.
- **Permanent Vault + Inline `{slot}` Quick-Fill:** Saved hooks are searchable and filterable by cohort, category, style, and status (`All Saved`, `Shoot Queue`, `Library`, `Filmed`, `Trash`). Open any breakout card's **Fill slots** composer to plug in your words and copy the finished spoken hook in one tap.
- **Trash recovery:** Every buried hook lands in **Trash** (`/vault?status=killed`) with one-tap **Restore to Deck** or **Save to Vault**.
- **Taste Profile & Track a Creator:** Tracks category affinity, style keep-rates, WPM cadence, muted creators, and phone-submitted TikTok / Instagram handles pulled automatically before each morning run.
- **Multi-Workspace Selector:** Scoped `workspaces` table in Postgres with isolated per-workspace ingest tokens, a 1-tap workspace selector on `/login` (→ 90-day `HttpOnly` cookie), and optional `/u/<token>` direct links.

## Paired CLI (`creator-kit`)

Hookset pairs directly with [`tonyyont/creator-kit`](https://github.com/tonyyont/creator-kit):

```bash
./bin/ckit enrich --tracked-only --backfill-n 60
./bin/ckit weekly --days 30 --top 15 --require-2sigma
./bin/ckit daily --count 5
./bin/ckit cards --deck all
./bin/ckit sync --deck all
```

See `UPGRADE_HOOKSET.md` in `creator-kit` for full setup instructions.

## Self-Hosting (Vercel + Neon)

1. Push to Vercel and attach a Neon Postgres integration (`DATABASE_URL`).
2. Set `HOOKSET_SESSION_SECRET`, `HOOKSET_INGEST_TOKEN`, and `HOOKSET_PASSCODE` env vars.
3. Tables (`workspaces`, `cards`, `muted_creators`, `tracked_creators`, `card_media`, `swipe_events`) initialize automatically on first request via `ensureSchema()`.
4. Add additional workspaces directly in the `workspaces` table with unique `slug`, `magic_token`, and `ingest_token` (they appear automatically in the `/login` selector).
