# Decisions

- One local FastAPI origin serves a compiled React/TypeScript client and JSON API. SQLite stores one local profile. No login, hosted service, telemetry or trading credentials. Keep local deployments on loopback.
- Use Tailwind utilities with shared CSS tokens and locally bundled fonts. Responsive SVG allows coordinated crosshairs, volume and small charts without a large plotting runtime. Evaluate Plotly for 3D in milestone 3.
- A typed Python provider boundary owns the synthetic universe. The demo is deterministic, frozen at a US close and explicitly labelled throughout. It cannot support empirical research. No pricing engine or financial inference in milestone 1.
- Keep timestamps timezone-aware. Changes use the previous session close as denominator. USD equities and ETFs, index points for indices. VIX represents a volatility index level, not a return or a stock. Avoid volume on indices.
- Introduce NumPy and SciPy alongside the first validated pricing functions. Document conventions, units, assumptions and numerical tolerances in that milestone. See docs/DATA.md for licensing and feed constraints.

## Milestone 2

- Keep the overview deterministic. Select optional IEX spot and modified option quotes together in the chain. Do not combine an external premium with a synthetic spot. Use session-only paper keys, HTTPX and tzdata for Windows time zones.
- For this scalar engine use the standard library complementary error function, parity and bounded bisection. This supersedes the initial NumPy/SciPy timing plan and keeps the portable build small. Reconsider numerical libraries for large arrays and simulations.
- European-only analytics, a day-count approximation and assumed rates are explicit. See docs/METHODOLOGY.md. Do not treat midpoint calibration as model validation.

## Milestone 3

- NumPy now supports vectorised rollback, seeded simulation and the Windows wheel build. Keep closed-form BSM independent for validation. No extra chart runtime is required.
- Restrict multi-leg analysis to one maturity and a common volatility. This permits exact expiry tails and avoids silent assumptions about interim exercise. Portfolio persistence comes in milestone 4.
- Build volatility views from screened preferred-side quotes in one book. Do not mix demo history with external IV. Surface geometry is illustrative and never used as an input to pricing.

## Milestone 4

- Restrict portfolio valuation to one synthetic snapshot. Sum dollar exposures across names, keep raw delta and gamma per underlying and stop time scenarios at first expiry. Reprice every stress cell.
- Store mutable portfolios with revision checks and separate research snapshots with reproducible inputs and results. Keep indicative feeds out of persistent projects. Allow source-labelled manual quote comparisons.
- Use the same random stock paths across rebalance schedules to isolate timing and cost effects. Report both dispersion and RMSE because average transaction costs can change the preferred schedule.

## Milestone 5

- Share the existing numerical engines with interactive lessons. Store completed IDs in the local profile. Keep the fixed worked calculation visible when the student changes a chart input.
- Use ReportLab for offline vector PDFs with selectable text and embedded fonts. Render saved experiments from the original snapshot. Regenerate unsaved reports from validated parameters. Keep exports out of SQLite.
- Use synthetic captures for the presentation materials. The walkthrough and example report are portable, with no external hosting or live data requirement.

## Milestone 6

- Cache only immutable demo responses in a bounded cache. Keep feed timestamps and rate limits independent. Reject malformed responses and avoid echoing invalid numeric inputs in error payloads.
- Verify European prices against direct integration and reprice every accepted demo contract. Flag thinly sampled hedge tails in both screens and reports. Keep the original case study reproducible.
- Ship an offline check that uses a temporary database. Distinguish Wine compatibility checks from native Windows acceptance. Keep source, portable binaries and checksums separate. Publish a single snapshot without private development history. Leave project licensing to the owner.
