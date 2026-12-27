# Black–Scholes–Merton pricing conventions

A European call gives the right to buy at strike K at expiry. A put gives the right to sell. Values are USD per share. The premium is the cost of that right. A payoff chart excludes the premium and therefore does not measure profit.

## Inputs and model

Spot S and K must be positive. Calendar days divided by 365 give time T. The chain uses date differences in New York, ignoring fractions of a trading day. The lab allows fractional days. Annual volatility σ is the standard deviation of log returns. Rate r and continuous dividend yield q are annual continuously compounded inputs, expressed as decimals in Python and percentages in the UI. Chain defaults of 4.25% and 0.50% are illustrative assumptions for every symbol. They are not measured rates or forecasts.

Let A = S exp(−qT), B = K exp(−rT), and Φ be the standard normal cumulative distribution function.

- d₁ = [ln(A/B) + σ²T/2] / (σ√T), d₂ = d₁ − σ√T.
- Call C = A Φ(d₁) − B Φ(d₂). Put P = B Φ(−d₂) − A Φ(−d₁).
- Parity gives C − P = A − B. Bounds are max(A − B, 0) ≤ C ≤ A and max(B − A, 0) ≤ P ≤ B.
- At expiry use intrinsic payoff. At zero volatility use the discounted deterministic payoff. Withhold Greeks in both cases. Time value here is model price minus intrinsic value. It can be negative for a European option with carry.

For S = K = $100, T = 1, σ = 20%, r = 5% and q = 0%, the call is $10.4506 and the put $5.5735. Their $4.8771 difference equals the share price less the discounted strike.

## Sensitivities

Delta measures dollars of price change per dollar of spot. Gamma measures the change in delta per dollar. Theta is the negative time-to-maturity derivative divided by 365, per calendar day. Vega and rho divide the volatility and rate derivatives by 100, per percentage point. These are local derivatives holding other inputs fixed. The chart reprices at 81 spots between 60% and 140% of the starting spot.

## Implied volatility

IV solves model price = target premium using 46 bisection iterations between 0% and 500%. Targets outside or effectively on European bounds, expired contracts and out-of-range solutions are flagged. Near a bound, very small price changes can cause large IV changes. Quotes are additionally screened under the [data policy](DATA.md). Calibration to a midpoint makes agreement with that same midpoint mechanical. It is not evidence of predictive accuracy.

Synthetic premiums use the model with a chosen volatility skew and illustrative spreads. Bid, ask, last trade, volume and open interest are generated fixtures. Neither the synthetic surface nor the indicative feed is suitable for empirical pricing-error claims.

## Limits

This model assumes European exercise, constant rates, volatility and continuous yield, lognormal diffusion, frictionless markets and continuous hedging. Typical US equity and ETF options allow early exercise and may pay discrete dividends. These estimates are approximations. A price outside European bounds does not by itself prove tradable arbitrage. Do not assume an unverified contract multiplier, deliverable or settlement rule.

## Milestone 3 model comparison

The Cox–Ross–Rubinstein tree divides maturity into N equal intervals of length h. Its up factor is u = exp(σ√h), down factor d = 1/u and risk-neutral probability p = [exp((r−q)h)−d]/(u−d). If p falls outside (0,1), the requested discretisation is rejected. Smaller inadmissible step counts are omitted from the plot. The European value discounts the probability-weighted child values. The American value takes the greater of continuation and immediate exercise at every node. The exercise premium subtracts the European tree value at the same resolution. Zero volatility uses the deterministic discounted payoffs on the same exercise dates. The discrete grid approximates continuous exercise. Prices can oscillate as steps change.

For a one-year $100 strike put at $100 spot, 20% volatility, 5% rate and zero dividends, a 300-step tree gives about $6.0877 American and $5.5669 European. The option to exercise early is worth about $0.5209 per share on this grid. The independent European formula gives $5.5735.

Monte Carlo samples independent standard normals Z with NumPy PCG64 and a user seed. The discounted terminal share price is A exp(σ√T Z − σ²T/2). Each payoff uses this share price and discounted strike B. The estimate is the sample mean. Its standard error is sample standard deviation divided by √N. The normal-approximation 95% interval is mean ± 1.96 standard errors. Convergence points reuse prefixes of the same run and are correlated. The interval can be unreliable for rare or heavy-tailed payoffs. For stochastic runs it is withheld below 30 positive draws or with zero sample variance. Total volatility above 200% disables this estimator. Only European exercise is supported by this simulation.

Heatmaps reprice 81 European scenarios. Spot runs from 80% to 120% in 5% steps. The second axis varies annual volatility by 2.5 percentage points, rates by 0.5 points or days by about one-eighth of initial maturity. Bounded axes shift near limits. Colours rank values within that grid. The highlighted cell uses the current inputs.

## Strategy conventions

A position uses one underlying, one expiry and up to twelve legs. Signed quantities are shares for stock and contracts for options, with a hypothetical 100-share multiplier. Each entry is per share. Blank entries use the current spot or European model value and reprice when assumptions change. Type an entry to fix it. The displayed net premium excludes the stock purchase or short-sale proceeds.

At expiry, sum signed units times (payoff − entry). A stock pays S, a call max(S−K,0) and a put max(K−S,0). The resulting piecewise linear function has possible extrema at zero and strikes. The rightmost slope is shares plus signed call units. Positive slope means unlimited profit and negative slope means unlimited loss. Break-evens solve each segment analytically, including flat zero intervals. The chart shows only a finite range. Each finite maximum loss or profit is a nonnegative magnitude.

The pre-expiry line reprices all options at remaining calendar time and a common shifted volatility. Combined entry Greeks use signed units. Stock contributes its share count to delta alone. No transaction costs, funding, dividends received, borrow fees, margin, assignment or mixed expirations. The assumed European model cannot capture early exercise of a real multi-leg position.

## Volatility

At each expiry use puts below spot and calls at or above spot. Invalid or missing preferred-side quotes stay missing. The smile plots IV against strike. The term structure uses the closest valid strike to spot at each expiry, which can vary. Skew subtracts the call IV nearest 105% of spot from the put IV nearest 95% within their respective wings. The actual strikes are displayed. This is a strike-based measure, not delta-based skew.

Surface dots show midpoint inversions. Mesh faces require two adjacent matching valid strikes on successive expiries. Height is linearly interpolated between expiry rows and joined across strikes. No extrapolation, smoothing or arbitrage-free calibration is claimed. Synthetic annual volatility uses 0.239 + 0.055 exp(−days/36) − 0.21x + 1.6x² with x = K/S − 1, before quote rounding and screening. These illustrative quotes changed in 0.3.0.

Realised volatility uses the sample standard deviation of 20, 60 or 120 close-to-close log returns multiplied by √252. It is calculated only for the demo from that same synthetic history. The displayed IV minus realised difference compares a forward-looking model input with a trailing sample. The horizons can differ. It is not a trading signal.

## Portfolio risk

The valuation snapshot is the same synthetic close for every position. Option inputs can vary by leg, including expiry, volatility, rate and continuous yield. A signed quantity is in shares for stock and contracts for options. Signed units u equal quantity times 1 or 100 respectively. Net value is Σ u times mark, gross value sums absolute position values, and open P&L is Σ u times (mark − entry). Entries are dollars per share. A stock has delta one per share and zero other partial derivatives.

Sum position Greeks after applying units. Share delta and gamma are grouped by symbol. For a parallel fractional price change x, first-order dollar P&L is x Σ SΔ. The second-order contribution for a 1% move is ½ Σ Γ(0.01 S)². Theta uses calendar days, vega and rho one percentage point each. This linear and quadratic approximation assumes independent single-asset instruments.

Scenario P&L uses full revaluation less current value. For the selected symbols replace S by S(1 + move) and add the absolute volatility shift. Five points take 20% to 25%. Unavailable grid cells would move an unexpired option beyond 0–500% volatility. All maturities decrease by elapsed calendar days. The horizon ends at first expiry, using intrinsic value there. For stocks alone the chart spans 365 days. The decay curve holds prices and volatility constant and reprices at each horizon. No intervening cash flows, margin, hedging, financing, transaction fees or early exercise. Joint shocks are assumptions with no assigned probability.

## Research experiments

Model comparison uses the same pricing engines and uncertainty rules as Pricing Lab, with a European price sweep over 0–100% volatility in five-point steps and the chosen assumption. Quote errors use one option side and maturity, with an independently specified flat volatility. Error equals model price minus input premium, in USD per share. Report the signed mean, mean absolute error and square root of mean squared error across equally weighted usable strikes. Report failed IV inversions separately and omit them from these metrics. This filter can bias the sample. Exercise style, dividends, timestamp mismatch and bid–ask effects can explain apparent discrepancies.

For the [hedging study](CASE_STUDY.md), time uses trading sessions of 1/252 year. Let h = 1/252. With independent standard normal shocks Z from PCG64, advance S by a factor exp((r − σ²/2)h + σ√h Z). Here σ is path volatility. All schedules use the same paths. Premium and hedge targets use model volatility. For each short option, hold the long option's delta D in shares. The opening cash account is premium − D₀S₀. Each date accrues cash at exp(rh), then subtracts (D_new − D_old)S. On unscheduled dates the share holding stays fixed. On expiry set D_new to zero and deduct the option payoff. Each share trade, including opening and liquidation, incurs |change in shares| × S × bps / 10,000, accumulated to maturity at r. Trade dates count scheduled opportunities, even for a zero change.

Report gross and net terminal means, average carried cost, sample SD (n − 1 denominator), net RMSE about zero, median, 5th and 95th percentiles, and net mean standard error SD/√n. Distribution lines join percentages in common equal-width bins, omitting empty outer bins from the displayed range. The static hedge holds initial shares until liquidation. Repeatability assumes the same engine, inputs and NumPy version. Floating-point differences can occur between platforms. Extreme strikes may produce little or no sampled payoff variation. Simulated outcomes and apparent rankings are conditional on the assumptions.

## Worked examples and reports

The introductory expiry examples use hypothetical dollar premiums and exclude fees and financing. The spread is long a $100 call and short a $110 call for a net $3 debit. A $100 spot and strike, one year, 20% volatility, 5% continuously compounded rate and zero yield provide the default European call example. Each lesson identifies the varying input. The theta chart starts at 90 days and reprices each date. The volatility conversion assumes independent trading-day returns with constant variance. Hedge shares assume one short standard contract and fractional shares.

Reports round values for presentation. Calculations and rankings use unrounded results. Quote figures connect strikes in order, evenly spaced in the PDF. Rebalancing schedules are categories. A static hedge has no intermediate adjustments. Use the JSON download for full numerical results, including simulation bins or the model volatility sweep.

### Sparse hedge simulations

Version 1.0 records how many terminal paths produced a strictly positive intrinsic payoff. When fewer than 30 paths have a positive payoff or fewer than 30 have zero payoff, the terminal and PDF flag the schedule ranking as unreliable. This is a warning heuristic. Passing it provides no guarantee of tail precision. Earlier saved snapshots retain their original results. Rerun them to apply the diagnostic.
