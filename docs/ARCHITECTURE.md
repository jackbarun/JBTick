# JBTick architecture

The portable launcher starts one Uvicorn process on the loopback interface. FastAPI serves the Vite bundle and same-origin JSON endpoints. The demo makes no outbound data requests. Selecting Alpaca uses a separate in-memory snapshot and does not alter the overview. The server assumes a single user, so keep it off public networks.

| Boundary | Responsibility |
|---|---|
| backend/market.py | Typed provider, snapshot, quote and bar contracts |
| backend/demo.py | Seeded paths, time grid and session aggregation for a fixed illustrative year |
| backend/storage.py | Validated preferences and transactional SQLite writes |
| backend/main.py | GET /api/workspace, GET /api/history/{symbol}?period=1M and PUT /api/preferences |
| frontend/src/market.ts | Transport, shared types, display units, changes and formatting |
| frontend/src/main.tsx | Workspace state, ordered preference writes, search, navigation, settings and help |
| Chart.tsx, MarketPanels.tsx, Visuals.tsx | Responsive SVG, watchlist, rankings, sector tiles and marks |
| style.css | Inter and JetBrains Mono, charcoal surfaces, amber selections, green and red signed moves, focus and reduced-motion styles |

## Reading the demo

- Every series is fabricated for UI testing using a fixed seed per symbol. The universe, closing prices and illustrative path anchors are hand selected. Noise bridges to those targets. Series do not model market correlations, splits, dividends or plausible return distributions.
- The close-to-close absolute change is last minus previous. Percentage change is 100 times that difference divided by previous. The header always shows the daily change. Sector returns are represented by synthetic sector ETF changes. Tile area has no quantitative meaning. Movers rank only the demo equities.
- Bars contain close time in Unix seconds, then open, high, low, close and volume. Volume sums shares across constituent bars. Indices have no share volume. Price axes use USD or index points. VIX is shown in volatility points.
- The demo's last month uses five-minute bars. The one-day view displays them directly. The week view spans four sessions after a holiday with ten-minute bars. May uses thirty-minute bars. Longer views use daily bars. The time axis spaces bars equally and skips closed periods. Eastern session dates, holidays and offsets are specific to the fixture year.
- The optional SMA is the arithmetic mean of the last 20 displayed closes, beginning at bar 20. Sparklines scale each instrument independently. Volume bars compare close with open. A security can finish above yesterday’s close while falling intraday.
- Source quality and as-of time are snapshot-wide in the demo. Attach per-field provenance when combining feeds. Keep live caching policies separate from the immutable fixture cache. Model functions are independent of the API and UI.

## Options workflow

GET /api/chain/{symbol} takes an explicit feed and optional ISO expiry date. backend/chain.py normalises synthetic contracts or an Alpaca book from backend/alpaca.py and applies the quote policy. Both paths use the same calculations. Chain.tsx controls the expiry, column set, strike filter, selection and sort. A transfer retains source and time separately from editable inputs.

POST /api/pricing validates numeric inputs in backend/pricing.py, evaluates the current point, applies a bounded IV solver to any target and returns 81 spot scenarios. Lab.tsx cancels superseded requests, labels pending updates and plots the selected measure. Browser percentages convert to decimal rates before submission. Chain and lab state are session-only. No vendor data enters the persisted profile.

## Advanced analytics

- POST /api/compare runs bounded CRR and seeded Monte Carlo in backend/models.py. POST /api/sensitivities returns European scenario grids. NumPy provides the rolling tree arrays and normal draws.
- POST /api/strategy validates the signed legs, prices scenarios and calculates exact segment-wise expiration risk in backend/strategy.py.
- GET /api/volatility/{symbol} builds expiry slices and quote-quality counts in backend/volatility.py from the chain provider. Only the demo supplies matching historical bars.
- The frontend shares an abortable request hook and SVG plot in Analytics.tsx. Volatility.tsx projects the mesh from strike, days and IV, with pointer-controlled viewing angles. These tools use session state. Strategy edits are discarded when leaving the workspace.

## Local projects

- Portfolio.tsx submits a validated book to POST /api/risk. The server looks up synthetic prices and passes them to backend/portfolio.py. Changes use the existing abortable hook. POST /api/portfolios validates and saves the positions, scenario, snapshot timestamp and version. Reopening reprices against the bundled fixture.
- Research.tsx submits one of hedge, models or quotes to POST /api/research. backend/research.py runs the experiment. Supplying save_as recomputes it and creates a new immutable snapshot with inputs, outputs and versions. Reopening displays stored results. Rerunning uses the installed engine.
- backend/projects.py exposes GET /api/projects/{kind} for summaries and GET or DELETE /api/projects/{kind}/{id} for individual records. The SQLite projects table is created alongside the existing profile on first use. Portfolio updates and project deletions require the current revision to prevent lost updates. User content stays in the local database unless explicitly downloaded. A browser refresh drops unsaved changes.

## Learning and reporting

- GET /api/lessons returns cached, deterministic examples from backend/lessons.py. The lesson IDs connect the samples to frontend/src/course.ts and Learning.tsx. Preferences include completed lesson IDs, defaulting to an empty list for existing profiles. Quiz feedback is immediate and lesson progress follows the same ordered saves as other preferences.
- POST /api/reports accepts one validated experiment specification and runs the installed engine without saving. GET /api/reports/{identity} reads the original research snapshot. Neither endpoint accepts client-supplied results. backend/reports.py builds an A4 PDF in memory with ReportLab, embedded Bitstream Vera fonts, vector charts and paginated result tables. Responses prohibit caching. No additional server, browser print driver or online service is required.

## Release and diagnostics

The Windows ZIP contains the embedded interpreter, hash-checked wheels, production frontend, local notices and an explicit list of demonstration materials. The launcher can run an isolated installation check with a temporary SQLite file and port. Validation errors expose only the field location, type and message. The demo caches at most 32 encoded chain and surface responses per app, keyed by instrument, view and expiry. Any mutable provider must bypass this cache. See [verification](VALIDATION.md).
