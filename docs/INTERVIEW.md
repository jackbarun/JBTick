# Explaining JBTick in an interview

## A 40-second introduction

> I wanted to understand how a desk manages risk after selling an option. I defined a local research terminal and used OpenAI Codex to build it. The most interesting experiment compares six ways to adjust a hedge on the same 10,000 simulated stock paths. Rebalancing daily roughly halved the spread of outcomes compared with trading every five sessions, at an extra cost of about seven dollars per contract. Increasing assumed trading costs changed which schedule came closest to breaking even. The answer depends on the objective, the price model and the cost of trading.

Use this once you can demonstrate the experiment yourself. Describe your actual involvement. The owner chose the brief, learning goals and milestone approvals. Codex designed and implemented the software, ran the simulations and tests, and drafted the study. Claim personal analysis, coding or verification only for work you have done yourself.

## A two-minute screen demonstration

| Time | Action | What to explain |
|---|---|---|
| 0–20 s | Show the time and source in Market Overview. Open the AAPL demo chain. | Prices are generated. Bid and ask are the two sides of a quote. The midpoint is a reference with no guarantee of execution. |
| 20–45 s | Choose a near-the-money call with IV. Open it in Pricing Lab. Raise volatility. | More dispersion increases the value of convex payoffs. Change one input at a time. Point to delta and explain why a seller buys shares. |
| 45–80 s | Open Research Lab → Hedge frequency. Select Every 5. | This is a separate $100 illustration. Compare the width of the two distributions. Read daily and five-session net SD and average costs in the table. |
| 80–110 s | Change Cost (bps) from 5 to 25 and run. | Compare the daily and three-session RMSE. More trades still reduce dispersion but the average cost moves outcomes further below zero. |
| 110–120 s | Open the PDF report or the [base-case note](JBTick-Hedge-Study.pdf). | State one limitation and suggest a test that could change the conclusion. |

Practise offline. Keep the [walkthrough](JBTick-Walkthrough.mp4) and [study](CASE_STUDY.md) available in case a screen share fails.

## Questions to practise

### What does the buyer actually earn?

A call gives the right to buy at the strike. A put gives the right to sell. Pay $5 for a $100 call. At expiry with the share at $103, exercise is worth $3 and the net loss is $2 per share. Break-even is $105. At $115 the profit is $10 per share, or $1,000 on a standard 100-share contract, before financing and fees. The buyer can lose the whole premium. A naked call seller has unbounded upside exposure to the stock and therefore unlimited potential loss.

### Why do the call and put have different prices at the same strike?

Long call and short put with identical European terms produce the stock price less the strike at expiry. With no dividends, buy the stock today and borrow the present value of the strike to replicate that payoff. At spot and strike $100, one year, 20% volatility and 5% continuously compounded interest, the call is $10.4506 and the put $5.5735. Their difference is about $4.8771, equal to $100 less the discounted $100 payment. This is put–call parity.

### What does each Greek mean?

At that same starting point, for one long European call per share, holding other inputs fixed, the local sensitivities are as follows.

| Input change | Local model effect |
|---|---|
| Stock up $1 | Delta adds about $0.637 to value. |
| Stock up $1 | Gamma increases delta by about 0.0188. The second-order price contribution is roughly half of that, $0.0094. |
| One calendar day passes | Theta costs about $0.0176. |
| Volatility rises from 20% to 21% | Vega adds about $0.375. |
| Rate rises from 5% to 6% | Rho adds about $0.532. |

Signs reverse for a short position. These are local estimates. Use full repricing for a large shock. Delta is a hedge ratio. Even in the basic model the risk-neutral probability of exercise for a call is Φ(d₂), while its zero-dividend delta is Φ(d₁).

### Why three models?

Black–Scholes–Merton gives a quick European benchmark. A binomial tree works backwards, comparing immediate exercise with continuation at every American node. For the example put, a 300-step tree values American exercise at about $6.09 versus $5.57 European. Receiving the strike sooner can be valuable. A non-dividend call with positive rates generally benefits from delaying payment and keeping its downside protection. Monte Carlo averages discounted payoffs. The implementation prices European options, with sampling error typically shrinking by half if paths quadruple. A confidence interval measures simulation noise under the assumed model. It cannot cover every source of market uncertainty.

### What is implied volatility and how could the comparison be circular?

IV is the volatility that makes a chosen model reproduce a premium. JBTick checks quote quality and pricing bounds, then narrows a volatility bracket by bisection. A near-zero vega makes inference sensitive to rounding. Feeding the fitted IV back into the same model checks the solver. To test pricing errors use a separately chosen volatility and held-out observations with matching times and contract terms. Equity options can permit early exercise. A European-equivalent IV can absorb this difference.

### What does the volatility surface show?

A vertical slice at one maturity shows how IV varies by strike. A term structure follows maturities. Skew can reflect downside protection demand and jump risk. The demo skew was generated by design. Dots come from accepted quotes and the connecting faces interpolate. Realised volatility describes past return dispersion. Different windows, the volatility risk premium and model error complicate any comparison with IV.

### How does a short call become delta neutral?

In the separate 63-session study the opening delta is 0.5596. Selling one contract gives about −56 shares of delta. Buying about 56 shares offsets a small immediate move. The seller remains short gamma, so a rise tends to require buying more and a fall selling. Trading in discrete steps leaves gaps between adjustments. Cash earns or pays interest. At expiry the stock is sold and the option payoff deducted. Costs include opening, adjusting and closing the stock position.

### Why does the preferred hedge change?

A basis point is 0.01%, so 5 bps on $10,000 of stock costs $5. With seed 42, at 5 bps, daily net standard deviation was $0.444 per share versus $0.939 every five sessions. The reduction is approximately 1 − 0.444 / 0.939. The difference in unrounded average costs was $6.97 per contract. At 25 bps daily still had lower dispersion than trading every three sessions. Its RMSE rose to $1.047 versus $1.011. Squaring deviations from zero penalises the larger average loss as well as variability.

### Why simulate the same paths and repeat the seed?

Common paths make the schedule comparison paired. Each schedule faces the same shocks. Five seeds check whether particular draws drive the ranking. To quantify uncertainty in the difference, resample whole paired paths and recompute the metric for each sample. The study has not run that bootstrap. Risk-neutral drift is useful for a replication experiment. Historical performance and investable returns remain untested.

### What does a stress result mean?

For ten shares at $214.63, a 10% fall loses $214.63 from today's mark. A portfolio option is fully repriced with its signed quantity and multiplier. Adding raw deltas across unrelated shares obscures units, so the app reports dollar delta. A small common 1% move produces approximately 1% of dollar delta in P&L. A stress scenario assumes a move without estimating its probability. The horizon stops at the first option expiry.

### How did the software earn your trust?

Explain a check whose failure you could recognise. The tests integrate a discounted payoff directly and compare it with the analytical formula. They also perturb inputs to verify Greeks and independently track cash for a static hedge. The release sweep checked 10,440 generated contracts, including explicit exclusions. The API returns a validation error for non-finite inputs. Read [validation](VALIDATION.md) before discussing coverage.

### What would you improve first?

Compare calendar schedules with a rule that trades only when delta drifts outside a band. Choose the band on one sample, lock it, then evaluate fresh paths with jumps and varying spreads. A historical test would additionally require licensed point-in-time chains, delisted contracts, corporate actions, exercise rules and realistic execution prices.

## Choose an emphasis

| Interview | Lead with | Follow-up to prepare |
|---|---|---|
| Investment banking | A protective put as insurance on an equity exposure | How does the premium affect the effective floor? |
| Sales and trading | Delta adjustment, gamma and costs | When might a wider hedge band help a client? |
| Quantitative finance | Parity, independent integration and paired simulations | How would you estimate uncertainty in the RMSE difference? |
| Asset management | A portfolio stress and its downside exposure | What happens to the hedge as expiry approaches? |
| Hedge funds | Implied versus realised volatility and model risk | Which data and costs would you need to test a signal? |

## Before putting the project on a CV

Run the demonstration unaided. Explain one chart without jargon, calculate one result by hand, and change one assumption before predicting its effect. Keep a short record of what you personally tested.

### Example CV line

Defined and directed development of JBTick, an AI-assisted options research terminal featuring three pricing methods, portfolio stress testing and a reproducible six-schedule simulation of delta-hedging costs.

### Example LinkedIn introduction

How often should an option seller adjust a hedge? I used OpenAI Codex to build JBTick around questions like this. In a 10,000-path simulation, daily adjustment roughly halved the dispersion of net outcomes compared with adjusting every five sessions. At higher transaction costs, a three-session schedule came closest to breaking even by RMSE. The exercise shows how the definition of risk changes the answer. All results are simulated.
