export type Lesson = {
  id: string;
  name: string;
  title: string;
  intro: string;
  axis: string;
  metric: string;
  unit?: string;
  digits?: number;
  focus?: number;
  facts: string;
  formula: string;
  example: string;
  advanced: string;
  question: string;
  options: string[];
  answer: number;
  why: string;
  tryIt: string;
};
const expiry = "Strike $100 · Expiry · Per share";
const base =
  "European call · $100 strike · 1 year · 20% volatility · 5% rate · No dividends";
const terms = "S is the share price at expiry. K is the strike. ";
const assumptions =
  "The example ignores fees and financing. Multiply by 100 for a standard contract.";
export const lessons: Lesson[] = [
  {
    id: "call",
    tryIt: "Move the expiry price below $100. Why does the loss stop at $5?",
    name: "Call options",
    title: "When does a call make money?",
    intro:
      "A call gives you the right to buy a share at a fixed price, the strike. You pay a premium for that right. At expiry, the share price must exceed the strike plus the premium for you to profit.",
    axis: "Expiry price $",
    metric: "Net profit",
    focus: 105,
    facts: expiry + " · $5 premium",
    formula: "Profit = max(S − K, 0) − premium",
    example:
      "Pay $5 for a call with a $100 strike. At $115, buying at $100 is worth $15. Subtract the $5 premium and you make $10 per share.",
    advanced:
      terms +
      "The buyer can walk away, limiting the loss to the premium. A seller without covering shares faces unlimited potential losses. " +
      assumptions,
    question:
      "At what expiry price does this $100 call with a $5 premium break even?",
    options: ["$95", "$100", "$105"],
    answer: 2,
    why: "At $105 the option pays $5, exactly covering its price.",
  },
  {
    id: "put",
    tryIt: "Find the expiry price where the profit line crosses zero.",
    name: "Put options",
    title: "What makes a put valuable?",
    intro:
      "A put gives you the right to sell a share at the strike. That right becomes more valuable at expiry as the market price falls below the strike.",
    axis: "Expiry price $",
    metric: "Net profit",
    focus: 96,
    facts: expiry + " · $4 premium",
    formula: "Profit = max(K − S, 0) − premium",
    example:
      "A $100 put costs $4. At $85, selling for $100 is worth $15. Your profit is $11 per share. At $110, you let it expire and lose $4.",
    advanced:
      terms +
      "A protective put combines the share and a put. A share bought at $100 plus this put costs $104 with a minimum expiry value of $100. " +
      assumptions,
    question:
      "What is the most a buyer can lose on one 100-share put costing $4 per share?",
    options: ["$4", "$400", "$10,000"],
    answer: 1,
    why: "The premium is $4 × 100 shares. The holder can decline to exercise.",
  },
  {
    id: "money",
    tryIt: "Set spot to $105. Compare intrinsic value with a $5 premium.",
    name: "Moneyness & premium",
    title: "Can an in-the-money call lose money?",
    intro:
      "Moneyness compares spot, the current share price, with the strike. An in-the-money call has spot above strike. For a put the relationship reverses. At the money means the two prices are equal.",
    axis: "Spot $",
    metric: "Call intrinsic",
    facts: "Call · Strike $100 · Intrinsic value per share",
    focus: 100,
    formula: "Call intrinsic = max(S − K, 0)",
    example:
      "At $103, a $100 call has $3 of intrinsic value. If you paid $5 and the share finishes here, you lose $2 even though the call is in the money.",
    advanced:
      "Before expiry the premium can exceed intrinsic value because future price moves are uncertain. The difference is time value. For European options, carry and exercise restrictions can even make this difference negative.",
    question:
      "A $100 put has a spot price of $94 for its underlying. What is its intrinsic value?",
    options: ["$6", "$0", "$94"],
    answer: 0,
    why: "The right to sell for $100 is worth $6 more than selling at $94.",
  },
  {
    id: "quotes",
    tryIt:
      "Double the spread from 40 to 80 cents. How much does the midpoint rise?",
    name: "Reading a chain",
    title: "Which price could you trade at?",
    intro:
      "The bid is what a buyer offers. The ask is what a seller requests. The midpoint is a useful reference, but a trade there requires a willing counterparty.",
    axis: "Spread in cents",
    metric: "Midpoint",
    facts: "Bid fixed at $4 · Ask rises with spread",
    formula: "Midpoint = (bid + ask) ÷ 2",
    example:
      "At a $4 bid and $4.40 ask the midpoint is $4.20. Immediately buying at the ask and selling at the bid loses $40 for 100 shares, before fees.",
    advanced:
      "Volume counts contracts traded over a period. Open interest counts outstanding contracts. Check size, timestamps and the underlying price too. Indicative and simulated quotes cannot establish an achievable price.",
    question:
      "The bid is $3 and the ask is $3.60. Which price is guaranteed to execute?",
    options: ["$3.30", "$3.60", "Neither"],
    answer: 2,
    why: "Quotes can change or have insufficient size before an order arrives.",
  },
  {
    id: "delta",
    tryIt:
      "Move spot up to $130. How close is the call to behaving like a share?",
    name: "Delta",
    title: "How much does a $1 move matter?",
    intro:
      "Delta is the slope of option value against the share price. For a small move, multiply delta by the share price change to estimate the change in the option premium.",
    axis: "Spot $",
    metric: "Delta",
    unit: "",
    digits: 4,
    facts: base,
    formula: "Change in value ≈ Δ × change in spot",
    example:
      "At $100 the model gives a delta of 0.637. A $1 rise adds about $0.64 per share, or $63.68 per contract before rounding.",
    advanced:
      "Delta is a local derivative, ∂V/∂S. For a European call with no dividends it equals N(d₁). The risk-neutral probability of finishing in the money is N(d₂). Gamma changes the hedge as spot moves.",
    question:
      "A long put has delta −0.40. Spot falls $2. Estimate the change per share.",
    options: ["−$0.80", "+$0.80", "+$2.00"],
    answer: 1,
    why: "Multiplying two negatives gives a positive change of $0.80.",
  },
  {
    id: "gamma",
    tryIt: "Find the spot price where delta is most sensitive to a $1 move.",
    name: "Gamma",
    title: "Why does delta keep changing?",
    intro:
      "Gamma measures how fast delta changes as spot moves. Near the strike, a small price move can make a large difference to whether an option finishes in the money.",
    axis: "Spot $",
    metric: "Gamma",
    unit: "",
    digits: 4,
    facts: base,
    formula: "Change in delta ≈ Γ × change in spot",
    example:
      "At $100, gamma is about 0.0188. A $2 rise increases delta by roughly 0.0375, from 0.637 to about 0.674.",
    advanced:
      "Gamma is ∂²V/∂S². Adding ½Γ × (change in spot)² to the delta estimate captures curvature. Large moves can still make this approximation unreliable. A short vanilla option has negative gamma.",
    question:
      "Delta starts at 0.50. With gamma 0.03, estimate delta after a $1 rise.",
    options: ["0.53", "0.47", "0.03"],
    answer: 0,
    why: "Add 0.03 × 1 to the original delta.",
  },
  {
    id: "theta",
    tryIt: "Compare the first 10 days of decay with the last 10.",
    name: "Theta",
    title: "What does waiting cost?",
    intro:
      "Theta measures the local effect of a passing day with spot, volatility and rates held fixed. A buyer often loses time value as expiry approaches.",
    axis: "Days elapsed",
    metric: "Call value",
    facts:
      "Spot and strike $100 · 90 days initially · 20% volatility · 5% rate · No yield",
    formula: "One-day change ≈ annual theta ÷ 365",
    example:
      "The call starts at $4.58. After 30 days the same model values it at $3.65. The loss is about $0.93 with spot unchanged.",
    advanced:
      "JBTick quotes theta per calendar day. The chart reprices at each date because theta itself changes. At expiry the call has only intrinsic value. Some deep in-the-money European puts can have positive theta.",
    question:
      "Daily theta is −$0.03 per share. Estimate one day of decay for one long contract.",
    options: ["−$0.03", "+$3", "−$3"],
    answer: 2,
    why: "One standard option represents 100 shares, giving −$0.03 × 100.",
  },
  {
    id: "vega",
    tryIt:
      "Raise volatility from 20% to 30%. Compare the change with ten times vega.",
    name: "Vega",
    title: "Why pay more for uncertainty?",
    intro:
      "Higher volatility makes very large moves more likely under the model. A call buyer benefits from large rises while the most they can lose is the premium. Vega measures the premium response.",
    axis: "Volatility %",
    metric: "Call value",
    facts: "Spot and strike $100 · 1 year · 5% rate · No dividends",
    formula: "Change in value ≈ vega × vol points",
    example:
      "At 20% volatility, vega is $0.375 per point. Raising volatility to 21% lifts the model value from $10.45 to $10.83.",
    advanced:
      "Vega here is ∂V/∂σ divided by 100. A rise from 20% to 21% is one percentage point and a 5% relative increase. Vega varies across strikes and maturities.",
    question:
      "Vega is $0.20. Volatility moves from 18% to 21%. Estimate the gain per share.",
    options: ["$0.60", "$0.006", "$0.20"],
    answer: 0,
    why: "The three-point increase gives 3 × $0.20.",
  },
  {
    id: "rho",
    tryIt: "Compare the call price at zero and at a negative rate.",
    name: "Rho",
    title: "Why do interest rates affect calls?",
    intro:
      "A call lets you defer paying the strike until exercise. Higher rates reduce the present value of that future payment. Rho measures the effect of a rate change on an option.",
    axis: "Rate %",
    metric: "Call value",
    facts: "Spot and strike $100 · 1 year · 20% volatility · No dividends",
    formula: "Change in value ≈ rho × rate points",
    example:
      "At a 5% rate the call has rho of $0.532 per point. Moving to 6% lifts its price from $10.45 to about $10.99.",
    advanced:
      "Rho is ∂V/∂r divided by 100. These rates compound continuously. A rise of 25 basis points means 0.25 percentage points. A European put generally has negative rho, all else equal.",
    question:
      "Rho is $0.40 per point. Rates rise 25 basis points. Estimate the change.",
    options: ["+$10", "+$0.10", "+$0.40"],
    answer: 1,
    why: "Multiply $0.40 by 0.25 percentage points.",
  },
  {
    id: "iv",
    tryIt:
      "Double annual volatility to 50%. What happens to the daily estimate?",
    name: "Implied volatility",
    title: "What does 25% volatility mean?",
    intro:
      "Implied volatility is the annual volatility that makes a pricing model match a premium. Realised volatility measures variation in past returns. Neither tells you which direction the share will move.",
    axis: "Annual vol %",
    metric: "Daily volatility",
    unit: "%",
    digits: 3,
    facts: "Illustrative conversion · 252 trading sessions per year",
    formula: "Daily volatility ≈ annual vol ÷ √252",
    example:
      "Annual volatility of 25% implies a daily standard deviation of about 1.57%. For a $100 share this represents roughly $1.57 of typical daily variation.",
    advanced:
      "Square-root scaling assumes independent returns with stable variance. IV is found by solving model price = premium. A smile compares IV across strikes. Skew describes its asymmetry. Term structure compares maturities. Sparse or stale quotes can distort all three.",
    question:
      "With stable independent returns, what happens to volatility over four days versus one day?",
    options: ["It quadruples", "It halves", "It doubles"],
    answer: 2,
    why: "Variances add. Standard deviation scales with the square root of four.",
  },
  {
    id: "bsm",
    tryIt: "Move spot below the strike. Why is the call still worth something?",
    name: "Black–Scholes–Merton",
    title: "What is a fair option price?",
    intro:
      "Black–Scholes–Merton prices a European option by modelling how a hedge can replicate its payoff. The price depends on spot, strike, time, volatility, interest rates and dividend yield.",
    axis: "Spot $",
    metric: "Call value",
    facts: base,
    formula: "C = S exp(−qT) N(d₁) − K exp(−rT) N(d₂)",
    example:
      "At a $100 spot and strike, the model gives $10.45 for the call. Immediate intrinsic value is zero. A year remains for the stock to rise.",
    advanced:
      "N is the standard normal cumulative probability. d₁ = [ln(S/K) + (r − q + σ²/2)T] / (σ√T) and d₂ = d₁ − σ√T. T is years, r the rate, q the dividend yield and σ volatility. The model assumes constant inputs, continuous hedging and no jumps or trading costs.",
    question: "When can the holder of a European call exercise it?",
    options: ["Only at expiry", "Any trading day", "Only at purchase"],
    answer: 0,
    why: "European exercise occurs at expiry. American exercise is also possible before expiry.",
  },
  {
    id: "tree",
    tryIt: "Compare steps 19, 20 and 21 against the $10.451 reference.",
    name: "Binomial trees",
    title: "How does a tree price early exercise?",
    intro:
      "A binomial tree splits each step into an up move and a down move. Work backwards from the final payoffs. At an American exercise opportunity, compare holding with exercising now.",
    axis: "Tree steps",
    metric: "European call",
    digits: 3,
    facts: base,
    formula: "American value = max(exercise, hold)",
    example:
      "The 20-step European tree gives $10.351. Compare that with the $10.451 analytical price. Increasing steps can move the estimate above or below the reference.",
    advanced:
      "The Cox–Ross–Rubinstein tree discounts a probability-weighted average at each node. With step h, up factor u and down factor d, p = [exp((r − q)h) − d] / (u − d). Probabilities outside (0, 1) require different inputs or more steps.",
    question:
      "An American put has exercise value $8 and continuation value $7.50. What is it worth at this node?",
    options: ["$7.50", "$8", "$15.50"],
    answer: 1,
    why: "The holder can realise $8 immediately, which exceeds the value of waiting.",
  },
  {
    id: "mc",
    tryIt: "Compare 50,000 and 100,000 paths. Which is closer to $10.451?",
    name: "Monte Carlo",
    title: "How much simulation is enough?",
    intro:
      "Simulate possible terminal stock prices under risk-neutral assumptions. Average the option payoffs and discount that average. Reusing a seed makes the numerical experiment repeatable.",
    axis: "Paths",
    metric: "Call estimate",
    digits: 3,
    facts: base + " · Seed 42",
    formula: "Standard error = sample SD ÷ √paths",
    example:
      "The first 50,000 paths give $10.458 versus $10.451 analytically. More paths generally reduce uncertainty, though an individual estimate can move further away.",
    advanced:
      "The sample standard deviation (SD) uses discounted payoffs. An approximate 95% interval extends 1.96 standard errors either side of the estimate. It measures sampling noise. Model error and rare, poorly sampled tail events can still dominate.",
    question:
      "Roughly how many independent paths halve the standard error from 10,000 paths?",
    options: ["5,000", "20,000", "40,000"],
    answer: 2,
    why: "Halving the error requires four times as many paths.",
  },
  {
    id: "spread",
    tryIt: "Move spot past $110. Which leg offsets further gains?",
    name: "Option strategies",
    title: "Why sell a second call?",
    intro:
      "A bull call spread buys one call and sells another at a higher strike with the same expiry. The sale reduces the initial cost and caps the upside.",
    axis: "Expiry price $",
    metric: "Net profit",
    facts: "Buy $100 call · Sell $110 call · Net cost $3 per share",
    focus: 103,
    formula: "Maximum gain = strike width − debit",
    example:
      "At $108, the lower call pays $8 and the higher one expires worthless. After the $3 net premium, you make $5 per share. Above $110 the gain stays at $7.",
    advanced:
      "A covered call sells a call against shares. A long straddle buys a call and put at one strike. A strangle uses different strikes. A butterfly combines spreads around a centre strike. An iron condor combines a short put spread with a short call spread. Check assignment risk on short American legs.",
    question:
      "What is the maximum loss per share on this $3 debit spread at expiry?",
    options: ["$3", "$7", "Unlimited"],
    answer: 0,
    why: "Below both strikes each option expires worthless. You lose the net premium.",
  },
  {
    id: "hedge",
    tryIt:
      "Raise spot from $100 to $110. How many extra shares would you need?",
    name: "Delta hedging",
    title: "How many shares offset a short call?",
    intro:
      "A seller loses money when the call rises in value. Buying shares can offset a small move. The required hedge changes with spot, time and volatility.",
    axis: "Spot $",
    metric: "Shares to hold",
    digits: 2,
    unit: "",
    facts: base + " · 1 short contract",
    formula: "Hedge shares = −position delta",
    example:
      "At a $100 stock price, selling one call creates a delta of −63.68 shares. Holding about 64 shares leaves a small positive delta after rounding.",
    advanced:
      "Delta neutrality is local. Gamma, time decay and volatility exposure remain. Discrete adjustments create tracking error. More frequent trades can reduce dispersion and increase costs. Compare daily and five-session schedules in Research Lab.",
    question:
      "You sell two 100-share calls with delta 0.40 each. Which trade offsets their delta?",
    options: ["Sell 80 shares", "Buy 80 shares", "Buy 40 shares"],
    answer: 1,
    why: "The two short calls contribute −80 shares of delta. Owning 80 shares offsets that exposure.",
  },
];
