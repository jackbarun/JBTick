# JBTick · Quantitative derivatives research terminal

**1.0.0** · Windows x64 portable · React + TypeScript · FastAPI + NumPy · SQLite

**[Download JBTick for Windows x64 (40 MB)](https://raw.githubusercontent.com/jackbarun/JBTick/dc76b8d4073563006e200bc8e45336ab4bd64fbc/v1.0.0/JBTick-1.0.0-Windows-x64.zip)** · [Release notes and checksums](https://github.com/jackbarun/JBTick/releases/tag/v1.0.0)

Extract the entire ZIP and double-click **Start JBTick.cmd**. The demo runs locally in your browser without an account. [Setup and troubleshooting](#run-on-windows-11-x64)

A desktop-first research terminal for learning how option prices, volatility and portfolio risk fit together. Explore an options chain, send a contract to a European pricing model and measure how its value changes as inputs move. The overview and default chain use **synthetic data** frozen at 16:00 Eastern on 30 May 2025. The chain and volatility views support optional read-only Alpaca data.

[Watch the captioned walkthrough](docs/JBTick-Walkthrough.mp4) · [Open a sample research PDF](docs/JBTick-Hedge-Study.pdf) · [Explore the learning interface](docs/learning.png)

**[Read the hedge-frequency study](docs/CASE_STUDY.md)** · Compare six rebalancing schedules on the same 10,000 simulated paths. Across five seeds, raising assumed transaction costs from 5 to 25 basis points changed which schedule minimised the root mean squared hedging error.

[Worked examples and two-minute demo](docs/INTERVIEW.md) · [Validation results](docs/VALIDATION.md) · [Assumptions and formulas](docs/METHODOLOGY.md)

The screenshots, walkthrough and sample PDF show the 0.5.0 demo. Version 1.0.0 reproduces the study results and adds installation diagnostics, data checks and warnings for sparsely sampled outcomes.

![Multi-asset portfolio risk and stress testing](docs/portfolio.png)

![Hedging experiment and distribution of net P&L](docs/research.png)

<details>
<summary>Volatility, strategies and model comparison</summary>

![Interactive synthetic implied volatility surface](docs/surface.png)

![Multi-leg payoff and scenario analysis](docs/strategy.png)

[Model comparison](docs/comparison.png) · [Greek and price heatmaps](docs/heatmap.png)

</details>

<details>
<summary>Market overview, options chain and pricing lab</summary>

![Selecting an Apple demo contract](docs/options-chain.png)

![European pricing lab](docs/pricing-lab.png)

![JBTick market overview with generated demonstration prices](docs/market-overview.png)

</details>

## Run on Windows 11 x64

1. Extract the entire `JBTick-1.0.0-Windows-x64.zip` archive to a writable folder, such as Documents.
2. Open the extracted JBTick folder and double-click **Start JBTick.cmd**. The portable build includes Python and the compiled frontend. No account, installer or API key is required.
3. Keep the terminal window open. If the browser does not open, visit [127.0.0.1:8765](http://127.0.0.1:8765/). Press Ctrl+C in the terminal to stop the app.

Your learning progress, saved portfolios and research runs, watchlist, profile initials, selected chart and indicators are saved in `data/workspace.sqlite3`. Close the app before copying that folder to a new installation. Each installation has its own database. The package is unsigned. The Windows runtime passed checks under Wine on Linux. Native Windows 11 startup remains unverified.

**Troubleshooting** · Double-click **Check installation.cmd** in the extracted folder. It tests the local server, data, pricing workflow, storage and PDF generation with a temporary profile. A successful check ends with “JBTick 1.0.0 installation check passed.” See [Windows acceptance checks](docs/VALIDATION.md) for details.

**Source archive** · [JBTick-1.0.0-Source.zip](https://raw.githubusercontent.com/jackbarun/JBTick/refs/heads/downloads/v1.0.0/JBTick-1.0.0-Source.zip) contains the repository files. It requires the development tools below. The portable archive runs offline with no separate development tools.

## Learn the essentials

Open the book icon for the **Learning Centre**. Start with call options, move the expiry price slider to $105 and inspect the break-even point. Each of the 15 lessons includes an interactive example, a formula, an optional advanced explanation and a question. Correct answers save to your local profile. On restart, the course opens at your first unfinished lesson.

Use the question mark beside a workspace title to review its assumptions and preview a related lesson without leaving the current screen. Hover over pricing inputs, option chain columns or research parameters for definitions. Save any strategy as a portfolio before navigating away.

![Interactive call payoff and knowledge check](docs/learning.png)

## Explore

Use **Ctrl K** to search 35 indices, equities and ETFs. Select an index, sector or mover to inspect its chart. Switch between area and candlestick views. Hover for the open, high, low, close and volume. Use **Indicators** to toggle the 20-bar simple moving average or volume. The star changes watchlist membership. The plus opens the full list editor.

Select **View chain** for a stock or ETF. Pick an expiration, filter strikes and sort a column. Click a call or put to see its quote, implied volatility (IV) and Greeks. **Open in Pricing Lab** carries it into the model. Change the volatility and compare the new price with the original midpoint. Choose a Greek to see how it varies with spot. Use **Use IV** to match a valid target premium.

### Five experiments to try

1. **Pricing Lab** · Open the lab directly, select a put and choose **Compare models**. Compare European and American CRR prices. Switch to Monte Carlo and increase the sample size with a fixed seed. Open **Heatmap** to explore price or any Greek against two inputs.
2. **Strategy Builder** · Start with the iron condor, adjust strikes, then move the elapsed-days and volatility sliders. A negative quantity sells a leg. Blank entries follow the model. Enter a premium to fix it. Strategies share one expiry and reset on leaving this screen. Use **Open as portfolio** to carry demo legs and current entries into a draft.
3. **Volatility** · Drag the surface, select a point or maturity, and compare the smile and term structure. Open **Quote quality** for exclusions. Choose the trailing window for realised volatility. Mesh faces interpolate between valid IV points.
4. **Portfolio Risk** · Try the demo or choose **New**. Enter signed shares or option contracts. Use **Exposure** for symbol totals. Click any stress cell, target a single symbol, then move time towards the first expiry. Save a named book and reopen it with **Open**.
5. **Research Lab** · Compare daily and five-session hedging, then change the cost assumption. Try **Model comparison** for convergence and volatility sensitivity or **Quote errors** to analyse permitted manual data. Select **Run experiment** after edits. **Save experiment** records a new snapshot. **JSON** downloads inputs and results.

### Export a research note

In **Research Lab**, choose **PDF report** after running any experiment. The local engine generates an A4 note with the objective, assumptions, chart, results, interpretation, limitations and source information. For a saved run, open it and export directly to preserve the original figures. **Run experiment** calculates a fresh result with the current engine. An export may contain your entered prices and source label. Check sharing rights before distributing it. The separate JSON export preserves numerical precision for reuse.

For optional personal data, start **Start with paper data.cmd** instead. Enter your own Alpaca paper credentials in the hidden prompts and choose **Alpaca · indicative** inside Options Chain. Never paste keys into chat. The app requests data from Alpaca only on selecting that feed. See [data access and limits](docs/DATA.md) before use. No trading functionality is included.

Later modules are listed in the [roadmap](ROADMAP.md). No synthetic or indicative figure should be treated as an executable quote.

## Development from source

Use Git, uv, and Node.js 22.12+ with npm. The source launcher runs the dependency and build steps on Windows. To build and run manually from the repository root, use the following commands.

```sh
uv sync --frozen --python 3.13
npm --prefix frontend ci
npm --prefix frontend run build
uv run --frozen python launch.py
```

For hot reload, run `uv run --frozen uvicorn backend.main:app --port 3000` and `npm --prefix frontend run dev` in separate terminals. Use the Vite URL. Use `uv run --frozen python -m unittest discover -s tests -v` to check fixtures, persistence and API validation. The optional browser suite needs Chromium and Playwright. After a production build run `uv run --frozen --with playwright python tests/browser_smoke.py` with Chromium on PATH or Playwright's browser installed.

To build the portable ZIP, run `uv run --frozen python scripts/windows_package.py` after the frontend build. The packager checks the [embedded Python 3.13.17](https://www.python.org/downloads/release/python-31317/) SHA-256, installs locked Windows wheels in a temporary directory, includes local licences and checks ZIP integrity.

## Get involved

JBTick is a work in progress. If you would like to collaborate, [open an issue](https://github.com/jackbarun/JBTick/issues) describing what you would like to explore. Ideas for new experiments, independent checks of the maths and feedback from Windows users are welcome.

For a calculation issue, please include a synthetic example with the inputs, expected result and observed result. Keep credentials, personal portfolios and licensed quotes private.

## Project notes

[Financial methodology](docs/METHODOLOGY.md) · [Architecture and calculation conventions](docs/ARCHITECTURE.md) · [Market data and licensing](docs/DATA.md) · [Decisions](DECISIONS.md)

The project owner defined the concept, learning goals and requirements and approved milestone progression. OpenAI Codex designed and implemented the software, wrote and ran the tests, conducted the simulations and drafted the documentation. This is an educational simulation project. No investment advice, historical trading performance or professional desk experience is claimed.

No project-wide licence has been selected. See the [licensing notes](docs/DATA.md) for third-party components and data restrictions. Company names and marks identify the instruments in the demo and belong to their respective owners. No affiliation is implied.
