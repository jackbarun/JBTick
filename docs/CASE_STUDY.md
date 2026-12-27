# How often should an option seller adjust a delta hedge?

**JBTick Research Lab · Simulation study · Version 0.4.0**

Daily hedging cut the standard deviation of net profit and loss by **52.8%** compared with adjusting every five sessions. It also cost **$6.97 more** on average for a 100-share contract. At five basis points per stock trade, daily hedging came closest to breaking even by root mean squared error. At 25 basis points, **every three sessions** won on that measure. Both rankings held across five seeds.

These results describe six schedules in a simulated market. They do not establish a universal trading rule.

![Daily and five-session hedge outcomes on identical simulated price paths](research.png)

## Why hedge frequency matters

Suppose you sell a call for $4.485 per share. At the start, a $1 stock price rise increases the option's value by roughly $0.56. That hurts the seller. Holding 0.56 shares offsets most of this small move. For one standard contract, the opening hedge is about 56 shares.

As the stock moves and expiry approaches, **delta** changes. Yesterday's share position can leave you exposed today. Buying or selling shares more often can reduce that mismatch, but each adjustment costs money. We can isolate this trade-off by running each schedule on exactly the same stock paths.

## Design

- Sell one European call with stock and strike both at $100. Time to expiry is 63 trading sessions, or 0.25 years. Model volatility and simulated volatility are both 20% a year. The continuously compounded cash rate is 4%. No dividends.
- Generate 10,000 risk-neutral geometric Brownian paths using NumPy PCG64, seed 42. Set the initial premium and each target delta with Black–Scholes–Merton. Allow fractional shares. Finance the hedge through a cash account at the same rate for borrowing and lending.
- Rebalance every 1, 3, 5, 10 or 21 sessions. The static comparison keeps its opening hedge until expiry. Charge 5 basis points, or 0.05% of each stock trade's value, including the initial purchase and final sale. Carry costs to expiry. Pay the cash equivalent of the call payoff.
- Measure terminal net P&L per share after costs. An ideal self-financing replication finishes at zero. Standard deviation (SD) measures dispersion around the mean. Root mean squared error (RMSE) measures distance from zero and penalises a consistently negative result. Lower is better on either measure.

## Base case

All figures below are simulated dollars per share. Multiply by 100 for one contract. The 5th percentile is the outcome below which roughly one in twenty paths finished.

| Interval | Mean cost | Mean net P&L | Net SD | RMSE | 5th percentile |
|---|---:|---:|---:|---:|---:|
| Daily | 0.182 | −0.181 | 0.444 | **0.479** | −0.934 |
| 3 sessions | 0.127 | −0.126 | 0.750 | 0.760 | −1.385 |
| 5 sessions | 0.112 | −0.113 | 0.939 | 0.946 | −1.720 |
| 10 sessions | 0.097 | −0.099 | 1.279 | 1.283 | −2.282 |
| 21 sessions | 0.076 | −0.087 | 1.870 | 1.872 | −3.295 |
| Static | 0.056 | −0.057 | 3.023 | 3.023 | −5.799 |

Before costs, the daily and five-session mean errors were about +$0.0010 and −$0.0007 per share. Their Monte Carlo standard errors were $0.0044 and $0.0093. The small difference is consistent with sampling noise. The schedules share paths, so comparing means formally would require the paired differences. The net means are negative because the model premium includes no allowance for trading costs.

The static hedge lost the least on average, yet its 5th percentile was a loss of about **$580 per contract**. The daily hedge's equivalent figure was about **$93**. A desk concerned about downside exposure would care about this difference even if it could reduce expected fees by trading less.

## What changes the answer?

| Change from base case | Daily RMSE | 3-session RMSE | Lowest RMSE of six |
|---|---:|---:|---|
| No costs | 0.436 | 0.743 | Daily |
| 5 bps, base case | 0.479 | 0.760 | Daily |
| 25 bps | 1.047 | 1.011 | 3 sessions |
| 25% path volatility, 20% model volatility | 1.391 | 1.529 | Daily |

At 25 bps, daily hedging still had a smaller net SD ($0.524 versus $0.788), but its average cost rose to $0.908 versus $0.635. The larger negative mean changed the RMSE ranking. Replicating both cost comparisons with seeds 7, 101, 777 and 2025 produced the same winners. Across all five seeds, daily hedging reduced net SD by 51.8–52.8% relative to every five sessions at 5 bps.

Raising only the volatility of the simulated paths to 25% led to an average daily-hedged loss of **$1.19 per share**, including about $0.20 in fees. Selling the call at a premium calculated with too little volatility left a shortfall even with frequent rebalancing.

## Limits and next test

The paths have continuous prices, constant parameters and risk-neutral drift. Real markets have jumps, changing volatility, bid–ask spreads, stock borrowing constraints and execution delays. The costs are assumed. No historical returns or observed transaction prices were used. Five seeds check sampling sensitivity within this model. They cannot validate its assumptions. A useful next experiment would compare a fixed schedule with a rule that only trades when delta moves outside a chosen band, evaluated on fresh simulated paths.

[Open the two-page base-case report](JBTick-Hedge-Study.pdf) generated with JBTick 0.5.0. The calculations reproduce the original 0.4.0 results.

## Reproduce the study

1. Open **Research Lab → Hedge frequency**. Reset the inputs to reproduce the base case. Select **Every 5** and hover over the distribution. The graph shows the percentage of paths in each common P&L bin. Choose **Cost & risk** to compare schedules.
2. Save the experiment locally. Change **Cost (bps)** to 25 and run again. Compare the daily and three-session rows. For the volatility test, restore 5 bps and set **Path vol %** to 25. Leave model volatility at 20%.
3. Use **JSON** to export a run. The [full results table](hedge-results.csv) contains 72 rows for the 12 configurations. The source command `uv run --frozen python -m scripts.hedge_study` regenerates it with the [same engine](../backend/research.py) as the interface. See [methodology](METHODOLOGY.md) for the equations and units.

## Interview takeaway

“The first thing I would ask is how we define a good hedge. I compared six schedules on the same 10,000 paths. Daily adjustment roughly halved the spread of outcomes versus every five sessions, costing about seven extra dollars per contract. When I increased costs fivefold, adjusting every three sessions gave the lowest error relative to breaking even. That result depends on the chosen objective, costs and price process.”

The project owner set the research and learning goals. OpenAI Codex assisted with the experiment design, software, simulation runs, checks and write-up.
