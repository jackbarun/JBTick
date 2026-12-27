import type { Position } from "./Portfolio";
import { useState } from "react";
import { Info, Plus, Trash2, RotateCcw } from "lucide-react";
import { Loading, Plot, amber, mint, useAnalysis } from "./Analytics";
import { Mark } from "./Visuals";
import {
  date,
  fmt,
  descriptions,
  greekNames,
  type Transfer,
  type Greeks,
} from "./options";
import type { Quote } from "./market";

type Kind = "call" | "put" | "stock";
type Leg = { kind: Kind; quantity: string; strike: string; entry: string };
type Profile = {
  premium: number;
  stock_cost: number;
  max_profit: number | null;
  max_loss: number | null;
  roots: number[];
  flat: [number, number | null][];
  entries: number[];
  greeks: Greeks;
  curve: { spot: number; expiry: number; scenario: number }[];
};
const presets = [
  "Iron condor",
  "Covered call",
  "Protective put",
  "Bull call spread",
  "Bear put spread",
  "Long straddle",
  "Long strangle",
  "Call butterfly",
  "Long call",
  "Short call",
];
const price = (n: number) => String(+n.toFixed(3));
function leg(
  kind: Kind,
  quantity: number,
  strike: number,
  entry?: number,
): Leg {
  return {
    kind,
    quantity: String(quantity),
    strike: price(strike),
    entry: entry == null ? "" : String(+entry.toFixed(6)),
  };
}
function template(name: string, spot: number) {
  const step = spot >= 500 ? 10 : spot >= 125 ? 5 : spot >= 50 ? 2.5 : 1;
  const k = Math.round(spot / step) * step;
  const w = step * Math.max(1, Math.round((spot * 0.045) / step));
  const call = (a: number, b = 1) => leg("call", b, k + a * w);
  const put = (a: number, b = 1) => leg("put", b, k + a * w);
  const stock = leg("stock", 100, spot, spot);
  switch (name) {
    case "Covered call":
      return [stock, call(1, -1)];
    case "Protective put":
      return [stock, put(-1)];
    case "Bull call spread":
      return [call(0), call(1, -1)];
    case "Bear put spread":
      return [put(0), put(-1, -1)];
    case "Long straddle":
      return [call(0), put(0)];
    case "Long strangle":
      return [put(-1), call(1)];
    case "Call butterfly":
      return [call(-1), call(0, -2), call(1)];
    case "Long call":
      return [call(0)];
    case "Short call":
      return [call(0, -1)];
    default:
      return [put(-2), put(-1, -1), call(1, -1), call(2)];
  }
}
const money = (v: number | null) => (v == null ? "Unlimited" : "$" + fmt(v));
function breakEven(d: Profile) {
  return (
    [
      ...d.roots.map((v) => money(v)),
      ...d.flat.map(
        ([a, b]) => money(a) + " – " + (b == null ? "∞" : money(b)),
      ),
    ].join("  /  ") || "None"
  );
}
export function Strategy({
  q,
  t,
  search,
  onPortfolio,
}: {
  onPortfolio: (rows: Position[]) => void;
  q: Quote;
  t: Transfer | null;
  search: () => void;
}) {
  const spot = t?.chain.spot ?? q.latest[4];
  const [preset, choose] = useState(t ? "From chain" : presets[0]);
  const initial = [
    ...(t
      ? [
          leg(
            t.contract.side,
            1,
            t.contract.strike,
            t.contract.issue ? undefined : (t.contract.mid ?? undefined),
          ),
        ]
      : template(presets[0], spot)),
  ];
  const [legs, edit] = useState<Leg[]>(initial);
  const [days, maturity] = useState(String(t?.chain.days ?? 45));
  const [vol, iv] = useState(
    String(+(100 * (t?.contract.iv ?? 0.25)).toFixed(5)),
  );
  const [elapsed, move] = useState(0);
  const [shift, shock] = useState(0);
  const [rate, interest] = useState("4.25");
  const [div, yieldRate] = useState("0.5");
  const patch = (i: number, changes: Partial<Leg>) => {
    choose("Custom");
    edit(legs.map((l, j) => (i === j ? { ...l, ...changes } : l)));
  };
  const load = (name: string) => {
    choose(name);
    edit(name === "From chain" ? initial : template(name, spot));
  };
  const valid =
    !!legs.length &&
    !!days &&
    !!vol &&
    !!rate &&
    !!div &&
    legs.every((l) => l.quantity && l.strike) &&
    q.kind !== "Index";
  const body = valid
    ? JSON.stringify({
        spot,
        days: +days,
        elapsed,
        volatility: +vol / 100,
        shift: shift / 100,
        rate: +rate / 100,
        dividend: +div / 100,
        legs: legs.map((l) => ({
          ...l,
          quantity: +l.quantity,
          strike: +l.strike,
          entry: l.entry === "" ? null : +l.entry,
        })),
      })
    : "";
  const { data: d, error, retry } = useAnalysis<Profile>("strategy", body);
  if (q.kind === "Index")
    return (
      <main className="derivatives">
        <div className="panel center flex-1 flex-col gap-4">
          Choose a stock or ETF for a strategy.
          <button className="outlined" onClick={search}>
            Search instruments
          </button>
        </div>
      </main>
    );
  return (
    <main className="derivatives advanced strategy-page">
      <section className="panel instrument-block">
        <button
          className="select-symbol flex gap-2 items-center"
          onClick={search}
          title="Choose underlying"
        >
          <Mark symbol={q.symbol} />
          <b>{q.symbol}</b>
        </button>
        <strong>${fmt(spot)}</strong>
        <span className="muted">
          {t
            ? date(t.chain.expiry) +
              " · " +
              (t.chain.source === "demo" ? "Synthetic" : "Indicative") +
              " starting inputs"
            : "Synthetic spot"}
        </span>
        <div className="source-choice">
          <select
            aria-label="Strategy template"
            value={preset}
            onChange={(e) => load(e.target.value)}
          >
            {preset === "Custom" && <option disabled>Custom</option>}
            {t && <option>From chain</option>}
            {presets.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
          <button
            className="outlined"
            onClick={() => {
              load(t ? "From chain" : presets[0]);
              move(0);
              shock(0);
              maturity(String(t?.chain.days ?? 45));
              iv(String(+(100 * (t?.contract.iv ?? 0.25)).toFixed(5)));
              interest("4.25");
              yieldRate("0.5");
            }}
          >
            <RotateCcw size={14} />
            Reset
          </button>
          <button
            className="outlined"
            disabled={!d || t?.chain.source === "alpaca"}
            title={
              t?.chain.source === "alpaca"
                ? "Portfolios use demo marks only"
                : "Transfer current legs and entry prices to a draft"
            }
            onClick={() =>
              d &&
              onPortfolio(
                legs.map((l, i) => ({
                  kind: l.kind,
                  quantity: +l.quantity,
                  symbol: q.symbol,
                  strike: +l.strike,
                  days: +days,
                  volatility: +vol / 100,
                  rate: +rate / 100,
                  dividend: +div / 100,
                  entry: d.entries[i],
                })),
              )
            }
          >
            Open as portfolio
          </button>
        </div>
      </section>
      <div className="strategy-layout">
        <section className="panel leg-editor">
          <div className="panel-heading">
            <h2>
              Position legs <span className="count">{legs.length}</span>
            </h2>
            <button
              className="outlined"
              disabled={legs.length >= 12}
              onClick={() => {
                choose("Custom");
                edit([...legs, leg("call", 1, spot)]);
              }}
            >
              <Plus size={14} />
              Add leg
            </button>
          </div>
          <div className="leg-list">
            <div className="leg-row headings">
              <span>Type</span>
              <span>Qty</span>
              <span>Strike</span>
              <span>Entry $</span>
            </div>
            {legs.map((l, i) => (
              <div key={i} className="leg-row">
                <select
                  value={l.kind}
                  aria-label={"Leg " + (i + 1) + " type"}
                  onChange={(e) =>
                    patch(i, {
                      kind: e.target.value as Kind,
                      entry: "",
                      quantity: e.target.value === "stock" ? "100" : "1",
                      strike: price(spot),
                    })
                  }
                >
                  <option value="call">Call</option>
                  <option value="put">Put</option>
                  <option value="stock">Stock</option>
                </select>
                <input
                  aria-label={"Leg " + (i + 1) + " quantity"}
                  className={+l.quantity > 0 ? "up" : "down"}
                  value={l.quantity}
                  type="number"
                  onChange={(e) => patch(i, { quantity: e.target.value })}
                />
                {l.kind === "stock" ? (
                  <span className="muted">Shares</span>
                ) : (
                  <input
                    aria-label={"Leg " + (i + 1) + " strike"}
                    type="number"
                    value={l.strike}
                    step="any"
                    onChange={(e) => patch(i, { strike: e.target.value })}
                  />
                )}
                <input
                  aria-label={"Leg " + (i + 1) + " entry"}
                  type="number"
                  value={l.entry}
                  step="any"
                  min="0"
                  placeholder={d ? fmt(d.entries[i]) : "Auto"}
                  onChange={(e) => patch(i, { entry: e.target.value })}
                />
                <button
                  title={"Remove leg " + (i + 1)}
                  className="icon"
                  onClick={() => {
                    choose("Custom");
                    edit(legs.filter((_, j) => j !== i));
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
          <p className="muted leg-help">
            Positive quantities buy, negative sell. Options use 100 shares per
            contract. Blank entries update with the model. Enter a price to lock
            it.
          </p>
          <div className="assumptions">
            <h2>Shared assumptions</h2>
            <div className="mini-inputs">
              <label>
                Days to expiry
                <input
                  type="number"
                  min="1"
                  value={days}
                  onChange={(e) => {
                    maturity(e.target.value);
                    move(0);
                  }}
                />
              </label>
              <label>
                Volatility %
                <input
                  type="number"
                  step=".5"
                  value={vol}
                  onChange={(e) => iv(e.target.value)}
                />
              </label>
              <label>
                Rate %
                <input
                  type="number"
                  step=".25"
                  value={rate}
                  onChange={(e) => interest(e.target.value)}
                />
              </label>
              <label>
                Dividend %
                <input
                  type="number"
                  step=".25"
                  value={div}
                  onChange={(e) => yieldRate(e.target.value)}
                />
              </label>
            </div>
            <label>
              Days elapsed{" "}
              <b>
                {elapsed} / {days}
              </b>
              <input
                type="range"
                value={elapsed}
                max={Math.max(1, +days)}
                onChange={(e) => move(+e.target.value)}
              />
            </label>
            <label>
              Volatility change{" "}
              <b>
                {shift > 0 ? "+" : ""}
                {shift} pp
              </b>
              <input
                type="range"
                min="-30"
                max="30"
                value={shift}
                onChange={(e) => shock(+e.target.value)}
              />
            </label>
          </div>
        </section>
        <div className="strategy-right">
          {!valid ? (
            <div className="panel flex-1 center">
              Add a leg and complete the inputs.
            </div>
          ) : !d ? (
            <Loading error={error} retry={retry} />
          ) : (
            <>
              <section className="model-scores">
                <div className="panel">
                  <small>Premium {d.premium < 0 ? "credit" : "debit"}</small>
                  <strong>{money(Math.abs(d.premium))}</strong>
                </div>
                <div className="panel">
                  <small>Max profit</small>
                  <strong className="up">{money(d.max_profit)}</strong>
                </div>
                <div className="panel">
                  <small>Max loss</small>
                  <strong className="down">{money(d.max_loss)}</strong>
                </div>
                <div className="panel">
                  <small>Break-even</small>
                  <strong className="roots">{breakEven(d)}</strong>
                </div>
              </section>
              <section className="panel convergence">
                <div className="panel-heading">
                  <h2>Profit & loss</h2>
                  <span className="muted">USD · Whole position</span>
                </div>
                <Plot
                  axis="Spot $"
                  xs={d.curve.map((p) => p.spot)}
                  reference={spot}
                  focus={spot}
                  payoff
                  lines={[
                    {
                      name: "Expiry",
                      color: mint,
                      values: d.curve.map((p) => p.expiry),
                    },
                    {
                      name: "Day " + elapsed,
                      color: amber,
                      values: d.curve.map((p) => p.scenario),
                      dashed: true,
                    },
                  ]}
                />
                <div className="legend">
                  <span>
                    <i />
                    Starting spot
                  </span>
                  <span>Stock cost {money(d.stock_cost)}</span>
                </div>
              </section>
              <section className="panel strategy-risk">
                <div className="panel-heading">
                  <h2>Combined Greeks</h2>
                  <small>At entry · position totals</small>
                </div>
                <div className="summary-strip">
                  {greekNames.map((k) => (
                    <div key={k} title={descriptions[k]}>
                      <small className="capitalize">{k}</small>
                      <b>{fmt(d.greeks[k], 3)}</b>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      </div>
      <p className="method-note">
        <Info size={14} />
        {t?.contract.issue
          ? "Quote excluded. Using model entry and 25% initial volatility. "
          : ""}
        Single expiry · European values · Expiry limits use all non-negative
        spots. Excludes fees, funding, dividends received and early assignment.
        Shocks apply to the dashed scenario only.
      </p>
    </main>
  );
}
