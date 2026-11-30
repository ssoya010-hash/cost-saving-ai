# Editing the guide

- **Content:** `data/guide.js`. Steps, FAQ, troubleshooting, glossary and reference are plain data.
  Inline formatting: `` `code` ``, `**bold**`, `[text](https://…)`, `[TODO …]`.
  Block types inside a step: `h`, `p`, `note`, `todo`, `table`, `code`, `flow`, `kafka`, `pipeline`, `verdicts`.
- **Layout/behaviour:** `assets/app.js`, `assets/site.css` (no build step, no libraries).
- **Open items:** a `{ type: "todo" }` block shows an amber box and the step card shows "has open items".
  Track each in `../docs/gap-analysis.md`.

## Screenshots
1. Capture the real UI (Grafana, Devin, terminal, report). Crop to the relevant area; hide secrets,
   tokens, customer data and SQL parameter values.
2. Save as **WebP or PNG, ≤ 1600 px wide, ≤ 300 KB** to `assets/screenshots/<step-id>/<nn>-<slug>.webp`
   (e.g. `run/02-plan-gate1.webp`). macOS: `sips -Z 1600 in.png --out out.png`.
3. The path must match the `shots` entry for that step in `data/guide.js`; add a short caption.
   Until a file exists, the guide shows a "Screenshot needed" frame with the expected path.

## Preview
Open `index.html` in a browser (works from `file://`). Pages: `<site>/aurora-profiling-skill/site/`.
