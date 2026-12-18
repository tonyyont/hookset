# Hookset — Design Profile (`DESIGN.md`)

## Point of View
**Daylight archival proofing desk.** Warm paper canvas, crisp white proof cards, one crimson-magenta editorial mark (`#C4006A`) for editable `{slot}` blanks and active focus. Fast, decisive, physical — designed for 90 seconds of one-handed morning triage over coffee, never a cluttered SaaS dashboard.

## Tokens

### Surface & Neutrals
- `--bg-canvas`: `#F7F6F3` (warm archival paper)
- `--bg-surface`: `#FFFFFF` (proof card, modal, input)
- `--bg-well`: `#F2F0EC` (recessed quote/beats well, pill chips)
- `--border-hairline`: `#E6E4DF` (1px card/section separation)

### Text Tiers (All >= 4.5:1 on `#FFFFFF` and `#F7F6F3`)
- `--text-primary`: `#111111`
- `--text-secondary`: `#55524D`
- `--text-tertiary`: `#76726B`

### Accent & Semantic
- `--accent`: `#C4006A` (Kitra editorial crimson-magenta — `{template slots}`, active nav mark, `Shoot` action, 3px top bar on Build in Public cards)
- `--accent-soft`: `#F9EBF2` (subtle active pill tint)
- `--keep`: `#137347` (`Keep` button & `KEEP` drag stamp)
- `--keep-soft`: `#E9F5EE`
- `--kill`: `#B91C1C` (`Kill` button & `KILL` drag stamp)
- `--kill-soft`: `#FDECEC`

### Typography (1 family, 4 sizes, 2 weights)
- Family: `Inter`, `-apple-system`, `BlinkMacSystemFont`, sans-serif (`font-variant-numeric: tabular-nums`)
- Weights: `400` (regular) and `700` (bold) ONLY
- Sizes:
  - `--text-display`: `24px` mobile / `28px` desktop (`line-height: 1.2`, `letter-spacing: -0.02em`, `700`)
  - `--text-title`: `18px` (`line-height: 1.3`, `letter-spacing: -0.01em`, `700`)
  - `--text-body`: `16px` (`line-height: 1.5`, `400`)
  - `--text-caption`: `13px` (`line-height: 1.35`, `400` or `700`)

### Spacing & Radii
- Spacing scale (4/8-pt): `4, 8, 12, 16, 24, 32, 48px`
- Radii:
  - `--radius-card`: `16px` (proof cards, drawers, gate card)
  - `--radius-control`: `10px` (thumbnails, wells, buttons, pills, inputs)

## Signature Detail
1. **First-5s Opener Filmstrip:** Real `0.0s / 2.5s / 5.0s` portrait keyframes from the outlier clip (`aspect-[13/15]`, crisp `10px` radius, zero stretch).
2. **Velocity-Reactive Ink Stamp:** Dragging right/left/up imprints a sharp rectangular ink stamp (`KEEP` / `KILL` / `SHOOT TODAY`) angled across the upper card proportional to drag velocity and offset.
