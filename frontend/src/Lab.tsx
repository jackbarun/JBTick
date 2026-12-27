import { Heatmap } from "./Heatmap";
import { Comparison } from "./Comparison";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Info, RotateCcw } from "lucide-react";
import {
  date,
  descriptions,
  et,
  fmt,
  greekNames,
  pct,
  type Greek,
  type Greeks,
  type Side,
  type Transfer,
} from "./options";
import { request } from "./market";

type Point = {
  spot: number;
  price: number;
  payoff: number;
  greeks: Greeks | null;
};
type Result = {
  price: number;
  intrinsic: number;
  greeks: Greeks | null;
  iv: number | null;
  error: string | null;
  bounds: [number, number];
  curve: Point[];
};
type Metric = "price" | Greek;
const specs = {
  spot: ["Underlying price", "$", 0.01, 1000000, "Price of one share today."],
  strike: [
    "Strike price",
    "$",
    0.01,
    1000000,
    "The agreed purchase or sale price at exercise.",
  ],
  days: [
    "Days to expiry",
    "days",
    0,
    3650,
    "Calendar days until expiry. Years equal days divided by 365.",
  ],
  volatility: [
    "Volatility",
    "%",
    0,
    500,
    "Annual standard deviation of log returns. Higher volatility means a wider range of outcomes.",
  ],
  rate: [
    "Risk-free rate",
    "%",
    -20,
    100,
    "Continuously compounded annual discount rate.",
  ],
  dividend: [
    "Dividend yield",
    "%",
    0,
    100,
    "Annual continuous dividend yield, not a cash amount.",
  ],
} as const;
type Key = keyof typeof specs;
const short = (n: number) => String(+n.toFixed(5));
function initial(t: Transfer | null) {
  const c = t?.contract,
    b = t?.chain;
  return {
    spot: String(b?.spot ?? 100),
    strike: String(c?.strike ?? 100),
    days: String(b?.days ?? 365),
    volatility: short((c?.iv ?? (t ? 0.25 : 0.2)) * 100),
    rate: short((b?.rate ?? 0.05) * 100),
    dividend: short((b?.dividend ?? 0) * 100),
  };
}

function Sensitivity({ result, metric }: { result: Result; metric: Metric }) {
  const [hover, inspect] = useState<number | null>(null);
  const i = hover ?? 40;
  const series = result.curve;
  const values = series.map((b) =>
    metric === "price" ? b.price : b.greeks![metric],
  );
  const expiry = series.map((b) => b.payoff);
  const all = metric === "price" ? [...values, ...expiry] : values;
  const max = Math.max(...all),
    min = Math.min(...all),
    span = max - min || 1;
  const x = (index: number) => 70 + index * 8.65;
  const y = (v: number) => 212 - (184 * (v - min)) / span;
  const line = (arr: number[]) =>
    arr.map((v, j) => (j ? "L" : "M") + x(j) + " " + y(v)).join("");
  const digits = metric === "price" ? 2 : 4;
  return (
    <section className="panel sensitivity">
      <div className="panel-heading">
        <h2>Spot sensitivity</h2>
        <span className="muted">
          Spot ${fmt(series[i].spot)} ·{" "}
          <b className="accent">
            {metric === "price" ? "Price" : metric} {fmt(values[i], digits)}
          </b>
        </span>
      </div>
      <svg
        viewBox="0 0 800 255"
        preserveAspectRatio="none"
        role="img"
        aria-label={metric + " sensitivity to underlying price"}
        onPointerLeave={() => inspect(null)}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          inspect(
            Math.max(
              0,
              Math.min(
                80,
                Math.round(
                  (((e.clientX - r.left) / r.width) * 800 - 70) / 8.65,
                ),
              ),
            ),
          );
        }}
      >
        <defs>
          <linearGradient id="shade" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#ff942e" stopOpacity=".23" />
            <stop offset="1" stopColor="#ff942e" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((j) => {
          const v = min + ((max - min) * j) / 4;
          return (
            <g key={j}>
              <line className="gridline" x1="70" x2="762" y1={y(v)} y2={y(v)} />
              {(max !== min || j === 0) && (
                <text x="60" y={y(v) + 4} textAnchor="end">
                  {fmt(v, digits)}
                </text>
              )}
            </g>
          );
        })}
        {[0, 10, 20, 30, 40, 50, 60, 70, 80].map((j) => (
          <g key={j}>
            <line className="gridline" x1={x(j)} x2={x(j)} y1="20" y2="212" />
            <text x={x(j)} y="235" textAnchor="middle">
              {fmt(series[j].spot, series[j].spot < 1 ? 4 : 2)}
            </text>
          </g>
        ))}
        <path d={line(values) + " V212 H70 Z"} fill="url(#shade)" />
        {metric === "price" && (
          <path
            d={line(expiry)}
            fill="none"
            stroke="#9eaec0"
            strokeDasharray="6 4"
            strokeWidth="1.5"
          />
        )}
        <path
          d={line(values)}
          fill="none"
          stroke="var(--amber)"
          strokeWidth="2.4"
        />
        <line
          x1={x(i)}
          x2={x(i)}
          y1="20"
          y2="212"
          stroke="#ff962e99"
          strokeDasharray="4 3"
        />
        <circle
          cx={x(i)}
          cy={y(values[i])}
          r="10"
          fill="var(--amber)"
          opacity=".2"
        />
        <circle
          cx={x(i)}
          cy={y(values[i])}
          r="4.5"
          fill="var(--amber)"
          stroke="#1c1c1c"
        />
      </svg>
      <div className="legend">
        <span className="capitalize">
          <i />
          {metric === "price" ? "Model value" : metric}
        </span>
        {metric === "price" && <span>┄ Expiry payoff</span>}
        <span>Underlying price (USD)</span>
      </div>
    </section>
  );
}

export function PricingLab({
  transfer: t,
  back,
}: {
  transfer: Transfer | null;
  back: () => void;
}) {
  const [page, show] = useState("pricing");
  const compare = page === "compare";
  const heat = page === "heat";
  const [side, setSide] = useState<Side>(t?.contract.side ?? "call");
  const [fields, set] = useState(() => initial(t));
  const reference = t?.contract.issue
    ? ""
    : String(t?.contract.mid != null ? +t.contract.mid.toFixed(6) : 10.45);
  const [target, premium] = useState(reference);
  const [metric, view] = useState<Metric>("price");
  const [help, explain] = useState<string>(
    "Select an input for its definition. All values are per share.",
  );
  const [data, save] = useState<{ id: string; result: Result } | null>(null);
  const [error, fail] = useState(false);
  const [retry, again] = useState(0);
  const keys = Object.keys(specs) as Key[];
  const invalid = keys.find(
    (k) =>
      fields[k] === "" ||
      !Number.isFinite(+fields[k]) ||
      +fields[k] < specs[k][2] ||
      +fields[k] > specs[k][3],
  );
  const invalidTarget =
    target !== "" &&
    (!Number.isFinite(+target) || +target < 0 || +target > 10000000);
  const id =
    invalid || (page === "pricing" && invalidTarget)
      ? ""
      : JSON.stringify({
          side,
          spot: +fields.spot,
          strike: +fields.strike,
          days: +fields.days,
          volatility: +fields.volatility / 100,
          rate: +fields.rate / 100,
          dividend: +fields.dividend / 100,
          premium: page !== "pricing" || target === "" ? null : +target,
        });
  const pending = data !== null && data.id !== id && !!id && !error;
  const result = id && !error ? data?.result : null;
  useEffect(() => {
    fail(false);
    if (!id || page !== "pricing") return;
    const abort = new AbortController();
    const timer = setTimeout(
      () =>
        request<Result>("pricing", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: id,
          signal: abort.signal,
        })
          .then((result) => {
            if (!abort.signal.aborted) save({ id, result });
          })
          .catch(() => {
            if (!abort.signal.aborted) fail(true);
          }),
      90,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [id, retry, page]);
  const reset = () => {
    set(initial(t));
    setSide(t?.contract.side ?? "call");
    premium(reference);
    view("price");
  };
  const active = result?.greeks ? metric : "price";
  const comparable =
    t &&
    side === t.contract.side &&
    +fields.strike === t.contract.strike &&
    +fields.days === t.chain.days;
  return (
    <main className="derivatives">
      <div className="panel lab-head">
        <div className="flex items-center gap-3">
          <span className="model-icon">ƒ</span>
          <div>
            <h2>{compare ? "Model comparison" : "Black–Scholes–Merton"}</h2>
            <p className="muted">
              {compare ? "European & American" : "European exercise"} · ACT/365
              · USD per share
            </p>
          </div>
        </div>
        <div className="switch flex lab-switch">
          <button
            aria-pressed={page === "pricing"}
            onClick={() => show("pricing")}
          >
            Pricing
          </button>
          <button aria-pressed={compare} onClick={() => show("compare")}>
            Compare models
          </button>
          <button aria-pressed={heat} onClick={() => show("heat")}>
            Heatmap
          </button>
        </div>
        <div className="origin">
          {t ? (
            <>
              <b>
                Source · {t.symbol} · {fmt(t.contract.strike)} {t.contract.side}{" "}
                · {date(t.chain.expiry)}
              </b>
              <small>
                {t.chain.source === "demo" ? "Synthetic" : "Indicative"} mid{" "}
                {fmt(t.contract.mid, 3)} · {et(t.contract.quote_time)}
              </small>
            </>
          ) : (
            <span>Illustrative scenario</span>
          )}
        </div>
        <button className="outlined" onClick={back}>
          <ArrowLeft size={15} />
          Options Chain
        </button>
      </div>
      <div className="lab-layout">
        <section className="panel params">
          <div className="panel-heading">
            <h2>Model inputs</h2>
            <button className="reset" onClick={reset}>
              <RotateCcw size={14} /> Reset
            </button>
          </div>
          <div className="fields">
            <div className="switch flex">
              {(["call", "put"] as Side[]).map((s) => (
                <button
                  key={s}
                  aria-pressed={s === side}
                  onClick={() => {
                    if (s !== side && target === reference && t)
                      premium(s === t.contract.side ? reference : "");
                    setSide(s);
                    explain(
                      s === "call"
                        ? "A call gives the holder the right to buy at the strike."
                        : "A put gives the holder the right to sell at the strike.",
                    );
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
            {keys.map((k) => {
              const [label, unit, min, max, text] = specs[k];
              const base = +initial(t)[k];
              const ceiling =
                k === "spot" || k === "strike"
                  ? Math.min(max, base * 2)
                  : k === "days"
                    ? Math.max(730, base)
                    : k === "volatility"
                      ? Math.max(100, base)
                      : 20;
              const floor =
                k === "spot" || k === "strike"
                  ? Math.max(0.01, Math.floor(base / 2))
                  : k === "rate"
                    ? -5
                    : 0;
              const step =
                k === "days" ? 1 : k === "spot" || k === "strike" ? 0.01 : 0.05;
              const sliderMin = Math.min(floor, Math.max(min, +fields[k]));
              const sliderMax = Math.max(ceiling, Math.min(max, +fields[k]));
              const progress =
                (100 * (+fields[k] - sliderMin)) / (sliderMax - sliderMin);
              return (
                <div className="field" key={k} title={text}>
                  <label>
                    {label}
                    <span className="number-box">
                      <input
                        aria-label={label}
                        type="number"
                        min={min}
                        max={max}
                        value={fields[k]}
                        step="any"
                        onFocus={() => explain(text)}
                        onChange={(e) =>
                          set({ ...fields, [k]: e.target.value })
                        }
                      />
                      {unit}
                    </span>
                  </label>
                  <input
                    type="range"
                    aria-label={label + " slider"}
                    min={sliderMin}
                    max={sliderMax}
                    style={{
                      background:
                        "linear-gradient(to right,var(--amber) " +
                        progress +
                        "%,#333941 " +
                        progress +
                        "%)",
                    }}
                    step={step}
                    value={fields[k] || min}
                    onFocus={() => explain(text)}
                    onChange={(e) => set({ ...fields, [k]: e.target.value })}
                  />
                </div>
              );
            })}
            <p className="input-help">
              <Info size={14} />
              {help}
            </p>
          </div>
        </section>
        {heat ? (
          <Heatmap inputs={id} />
        ) : compare ? (
          <Comparison inputs={id} />
        ) : (
          <div
            className={"valuation" + (pending ? " updating" : "")}
            aria-busy={pending}
          >
            {invalid || invalidTarget ? (
              <div className="panel center flex-1">
                {invalid
                  ? specs[invalid][0] +
                    " must be between " +
                    specs[invalid][2] +
                    " and " +
                    specs[invalid][3] +
                    "."
                  : "Enter a premium from 0 to 10,000,000."}
              </div>
            ) : error ? (
              <div className="panel center flex-1">
                <button className="outlined" onClick={() => again(retry + 1)}>
                  Calculation unavailable · Retry
                </button>
              </div>
            ) : !result ? (
              <div className="panel center flex-1">Calculating…</div>
            ) : (
              <>
                <section className="panel results-row">
                  <button
                    onClick={() => view("price")}
                    aria-pressed={active === "price"}
                    title="Show option price against spot"
                  >
                    <small>Theoretical {side}</small>
                    <strong>${fmt(result.price, 4)}</strong>
                  </button>
                  <div>
                    <small>Intrinsic value</small>
                    <b>${fmt(result.intrinsic)}</b>
                  </div>
                  <div title="European model value minus immediate exercise value. May be negative due to carry.">
                    <small>Time value</small>
                    <b>${fmt(result.price - result.intrinsic, 4)}</b>
                  </div>
                  <div>
                    <small>Price bounds</small>
                    <b>
                      ${fmt(result.bounds[0])} – ${fmt(result.bounds[1])}
                    </b>
                  </div>
                </section>
                <div className="greek-row">
                  {greekNames.map((g) => (
                    <button
                      key={g}
                      aria-pressed={active === g}
                      className="panel"
                      title={descriptions[g]}
                      disabled={!result.greeks}
                      onClick={() => view(g)}
                    >
                      <small>
                        {g} <Info size={12} />
                      </small>
                      <strong>{fmt(result.greeks?.[g], 4)}</strong>
                    </button>
                  ))}
                </div>
                <Sensitivity result={result} metric={active} />
                <p className="method-note">
                  <Info size={14} />
                  {!result.greeks
                    ? "Greeks are withheld at expiry or zero volatility."
                    : active === "price"
                      ? "Choose a Greek to plot its sensitivity. Theta is per day. Vega and rho are per percentage point."
                      : descriptions[active] +
                        " Select the theoretical price to restore the value chart."}
                </p>
              </>
            )}
            <section className="panel solver">
              <div>
                <h2>Implied volatility</h2>
                <small>
                  {comparable && target === reference && reference
                    ? "From contract midpoint"
                    : "From a custom premium"}
                </small>
              </div>
              <label>
                Target premium ($)
                <input
                  type="number"
                  aria-label="Target premium"
                  step="any"
                  min="0"
                  value={target}
                  placeholder="Enter price"
                  onChange={(e) => premium(e.target.value)}
                />
              </label>
              <ArrowRight size={17} />
              <strong>{pending ? "…" : pct(result?.iv)}</strong>
              <button
                className="outlined"
                disabled={pending || result?.iv == null}
                onClick={() => {
                  if (result?.iv != null)
                    set({ ...fields, volatility: short(result.iv * 100) });
                }}
              >
                Use IV
              </button>
              {!pending && result?.error && (
                <p className="caution">{result.error}</p>
              )}
            </section>
          </div>
        )}
      </div>
      <p className="method-note">
        <Info size={14} />
        {t?.contract.issue
          ? t.contract.issue + " Initial volatility assumed at 25%. "
          : ""}
        {compare
          ? "CRR allows early exercise for American options. BSM and Monte Carlo value European contracts only. Confidence intervals measure sampling error, not model risk."
          : "Constant volatility, rates and continuous dividend yield. No early exercise, transaction costs or discrete dividends. Estimates can differ from American option prices."}
      </p>
    </main>
  );
}
