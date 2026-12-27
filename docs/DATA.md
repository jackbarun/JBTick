# Zero-budget data assessment

The dashboard remains synthetic. The chain and volatility views have an opt-in provider for options and the underlying. No account was opened. The unauthenticated snapshot endpoint returned HTTP 401. Authenticated access has been tested with simulated responses only. Recheck entitlements, UK eligibility, retention and display terms before use. Free access does not imply redistribution rights.

| Candidate | Evidence and decision |
|---|---|
| [Alpaca Basic](https://docs.alpaca.markets/docs/about-market-data-api) | First candidate for a personal read-only integration using paper credentials. US stocks and ETFs, real-time IEX only (partial volume and prices), 30 streaming equity symbols, equity history since 2016. Basic lists 200 historical requests/minute and a latest-15-minute historical restriction. Confirm by feed. No assumption of index coverage. |
| [Alpaca option chain](https://docs.alpaca.markets/reference/optionchain) | Request the free indicative feed explicitly. Trades are delayed and quotes modified. No consolidated OPRA claim. Never treat these as executable, observed NBBO or ground truth for pricing errors. Check pagination, timestamps, available fields and contract coverage before valuing anything. |
| [Tradier](https://docs.tradier.com/docs/market-data) | Sandbox lists 15-minute delayed stocks and options, no indices or Greeks. Real-time requires a brokerage account. Verify eligibility and quotas first. No brokerage sign-up planned. |
| [Alpha Vantage](https://www.alphavantage.co/documentation/) | [Standard free quota](https://www.alphavantage.co/support/) of 25 calls/day is restrictive for a dashboard. Real-time and historical options endpoints are marked premium. |
| [FRED S&P 500](https://fred.stlouisfed.org/series/SP500) | Daily closes only. Series notes prohibit reproduction without permission. Do not bundle or republish. If indices are unavailable, offer separately named ETF proxies with tracking caveats. |

## Optional personal data access

[Paper-only eligibility](https://docs.alpaca.markets/docs/paper-trading) is documented as global, including users outside the US. Individual access, terms and entitlements still apply. Use only credentials you are entitled to use. The portable paper launcher prompts locally without echo. Alternatively set APCA_API_KEY_ID and APCA_API_SECRET_KEY in the server environment. The Windows launcher keeps those values in the backend process and strips them from its environment before opening the browser. They never go into SQLite, the frontend or Git.

- Spot uses the [latest IEX trade](https://docs.alpaca.markets/docs/market-data-faq) and can be old, especially outside market hours. The option endpoint explicitly requests indicative snapshots. Trade timestamps can differ from quote timestamps. No consolidated quote, live index, historical equity chart, options volume or open interest is claimed for this provider.
- Supported universe is the demo symbol catalogue of 30 US stocks and ETFs. Request tomorrow through 90 calendar days and strikes within 25% of spot. Standard matching roots only. Read at most four pages of 1,000 snapshots. Report truncation and omit malformed or unmatched roots. Same-day expirations are excluded.
- Retrieval is user initiated. A process-local symbol cache reuses the entire book for 30 seconds. Requests are serialised, with an eight-second HTTP timeout per operation. On 429 honour Retry-After or wait at least 60 seconds if absent. Retry manually. A failed request displays an error without switching feeds. Refresh explicitly for newer data.
- IV and Greeks reflect the instant of capture. They require both timestamps within 15 minutes of capture, allowing up to one minute of forward clock skew, and within five minutes of each other. No estimates for missing, zero-bid, crossed or very wide quotes (spread over half the midpoint). The lab can still illustrate an assumed 25% volatility when the quote fails validation.

## Rules for future feeds

Keep secrets in backend environment variables only. Use read-only data endpoints, per-feed cache keys, deduplicated requests, documented TTLs, bounded retries respecting Retry-After and visible stale/error states. Record source time separately from retrieval time. Never silently substitute fixtures. Label delayed, indicative, derived and interpolated values separately. Check crossed, stale, zero-bid and missing quotes, corporate actions, exercise style, settlement and dividend assumptions. Exclude unreliable inputs from calibration and disclose why.

Keep public screenshots, tests and repository examples synthetic until explicit rights are established. Do not scrape quote pages or redistribute vendor data or keys.

## Volatility workspace

The chain and volatility screen share a feed selector and book cache. The selected source follows contract transfers. No authenticated Alpaca historical return window is available in this build, so realised statistics stay blank with external data. Demo expiries and strikes are constructed examples and need not match listed contracts. See [methodology](METHODOLOGY.md) for the revised synthetic smile and maturity assumptions.

## Portfolios and research

Portfolios use only the fixed synthetic equity and ETF snapshot. Transfers from indicative strategies are disabled to avoid mixing prices. Quote errors start with 11 synthetic AAPL call midpoints for 20 June 2025 from the demo chain. For a personal comparison, enter one strike and dollar premium per line with a consistent spot, timestamp, maturity, side and source label. Manual inputs are unverified. JBTick cannot check their age, rights, liquidity or synchronization. Use only data you can store and analyse. Saving or exporting includes the actual inputs. Keep private examples and exports out of public repositories.

Hedging paths and model studies use mathematical assumptions only. Runs store parameters, model outputs, software versions and a UTC save time. A save time is distinct from the as-of time of any input.

## Learning, reports and demonstrations

Course examples and all bundled screenshots, PDF figures and walkthrough scenes use generated inputs. The silent, captioned walkthrough uses scripted captures of the application with shortened pauses. The closing pages show the base-case export. No third-party financial feed was used for these materials.

The report footer gives the PDF creation time in UTC. A saved run carries its original save time separately. Quote reports retain the supplied source label. Manual inputs remain unverified. The bundled typeface covers common Latin text. Unsupported characters in user labels are shown as Unicode code points. Use a short source label, then export JSON for the original text and exact figures.

## Release materials

The bundled charts, PDF, walkthrough and study results use synthetic examples. A manual quote study may contain restricted prices or user-supplied text. Keep those exports private unless permitted. The adapter rejects empty contract sets and immediately repeated pagination tokens. Its short cache is independent of the fixed demo cache.

The portable ZIP includes frontend notices in `licenses/`, Python terms in `runtime/LICENSE.txt`, package metadata and bundled notices under `runtime/Lib/site-packages/`, including the Vera font licence in `reportlab/fonts/`. These apply to their respective components. No project-wide open-source licence has been chosen. Public access does not grant blanket permission to redistribute third-party material.
