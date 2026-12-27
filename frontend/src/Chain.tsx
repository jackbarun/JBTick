import { useState, useEffect, useRef } from "react";
import {
  ArrowDownUp,
  ArrowRight,
  ChevronDown,
  RefreshCw,
  FlaskConical,
  Info,
  TriangleAlert,
} from "lucide-react";
import { Mark } from "./Visuals";
import {
  descriptions,
  et,
  fmt,
  pct,
  date,
  greekNames,
  type Chain,
  type Context,
  type Contract,
  type Feed,
  type Row,
  type Side,
  type Transfer,
} from "./options";

const columns = {
  Quotes: ["bid", "ask", "mid", "last", "iv"],
  Activity: ["last", "volume", "oi", "iv"],
  Greeks: [...greekNames],
} as const;
type Field = (typeof columns)[keyof typeof columns][number];
const labels = {
  bid: "Bid",
  ask: "Ask",
  mid: "Mid",
  last: "Last",
  iv: "IV",
  volume: "Volume",
  oi: "OI",
  delta: "Delta",
  gamma: "Gamma",
  theta: "Theta",
  vega: "Vega",
  rho: "Rho",
};
const hints = {
  ...descriptions,
  bid: "Highest quoted buying price",
  ask: "Lowest quoted selling price",
  mid: "Calculated average of bid and ask",
  last: "Last trade price",
  iv: "Implied annual volatility from the midpoint",
  volume: "Contracts traded this session",
  oi: "Open interest, the number of outstanding contracts",
};
function cell(c: Contract | null, field: Field) {
  if (!c) return "—";
  if (field === "iv") return pct(c.iv);
  if (field === "volume" || field === "oi") return fmt(c[field], 0);
  if (field === "last" || field === "bid" || field === "ask" || field === "mid")
    return fmt(
      c[field],
      field === "mid" &&
        c.mid !== null &&
        Math.abs(c.mid * 100 - Math.round(c.mid * 100)) > 0.00001
        ? 3
        : 2,
    );
  return fmt(c.greeks?.[field], field === "gamma" ? 4 : 3);
}

function ContractPanel({
  chain,
  c,
  open,
  build,
}: {
  chain: Chain;
  c: Contract;
  open: () => void;
  build: () => void;
}) {
  const money = (chain.spot - c.strike) * (c.side === "call" ? 1 : -1);
  return (
    <section className="panel contract-detail">
      <div className="panel-heading">
        <h2>Contract details</h2>
        <span className={"side-label " + c.side}>{c.side}</span>
      </div>
      <div className="detail-body">
        <div className="flex justify-between items-center">
          <strong className="detail-price">
            ${fmt(c.strike, Number(c.strike.toFixed(2)) !== c.strike ? 3 : 2)}
          </strong>
          <span className="muted">
            {money === 0 ? "At" : money > 0 ? "In" : "Out of"} the money
          </span>
        </div>
        <p className="muted">
          {date(c.expiry)} · {chain.days} days to expiry
        </p>
        <div className="quote-strip">
          {(["bid", "mid", "ask"] as const).map((k) => (
            <div key={k}>
              <small>{labels[k]}</small>
              <b>{cell(c, k)}</b>
            </div>
          ))}
        </div>
        <div className="quote-strip">
          {(["last", "volume", "oi"] as const).map((k) => (
            <div key={k} title={hints[k]}>
              <small>{labels[k]}</small>
              <b>{cell(c, k)}</b>
            </div>
          ))}
        </div>
        <div className="details-heading">
          European model{" "}
          <span title="Greeks are calculated at the implied volatility of the midpoint, per share.">
            <Info size={14} />
          </span>
        </div>
        <div className="measure">
          <span>Implied volatility</span>
          <b className="accent">{pct(c.iv)}</b>
        </div>
        {greekNames.map((k) => (
          <div className="measure" key={k} title={descriptions[k]}>
            <span>{labels[k]}</span>
            <b>{fmt(c.greeks?.[k], 4)}</b>
          </div>
        ))}
        {c.issue && (
          <p className="caution">{c.issue} Using a 25% scenario in the lab.</p>
        )}
        <button className="primary launch-lab" onClick={open}>
          <FlaskConical size={17} /> Open in Pricing Lab{" "}
          <ArrowRight size={16} />
        </button>
        <button className="outlined build-leg" onClick={build}>
          Start strategy with this leg
        </button>
        <div className="time-notes">
          Quote · {et(c.quote_time)}
          <br />
          Trade · {et(c.trade_time)}
        </div>
      </div>
    </section>
  );
}

type Props = Context & {
  changeFeed: (f: Feed) => void;
  build: (t: Transfer) => void;
  send: (t: Transfer) => void;
  prior: Transfer | null;
};
export function ChainPage({
  q,
  feed,
  search,
  send,
  build,
  changeFeed,
  prior,
}: Props) {
  const [chain, set] = useState<Chain | null>(null);
  const [expiry, choose] = useState(prior?.chain.expiry ?? "");
  const [side, select] = useState<Side>(prior?.contract.side ?? "call");
  const [strike, pick] = useState<number | undefined>(prior?.contract.strike);
  const [filter, limit] = useState(prior ? "All strikes" : "Near spot");
  const [view, display] = useState<keyof typeof columns>("Quotes");
  const [reverse, flip] = useState(false);
  const [sort, order] = useState<{
    type: Side;
    field: Field;
    desc: boolean;
  } | null>(null);
  const [error, fail] = useState("");
  const [revision, reload] = useState(0);
  const scroll = useRef<HTMLDivElement>(null);
  const refresh = () => {
    choose("");
    reload((n) => n + 1);
  };
  useEffect(() => {
    if (q.kind === "Index") return;
    const abort = new AbortController();
    set(null);
    fail("");
    fetch(
      "/api/chain/" +
        q.symbol +
        "?feed=" +
        feed +
        (expiry ? "&expiry=" + expiry : ""),
      { signal: abort.signal },
    )
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok)
          throw Error(
            typeof body.detail === "string"
              ? body.detail
              : "Cannot retrieve chain.",
          );
        return body as Chain;
      })
      .then((book) => {
        if (!abort.signal.aborted) set(book);
      })
      .catch((e) => {
        if (!abort.signal.aborted) fail(e.message);
      });
    return () => abort.abort();
  }, [expiry, feed, q.symbol, revision, q.kind]);

  const nearest = (a: Row, b: Row) =>
    Math.abs(a.strike - (chain?.spot ?? 0)) -
    Math.abs(b.strike - (chain?.spot ?? 0));
  const sorted = chain ? [...chain.rows].sort(nearest) : [];
  const rows = (
    filter === "Near spot"
      ? sorted.slice(0, 21)
      : sorted.filter(
          (r) =>
            filter === "All strikes" ||
            (filter === "Above spot"
              ? r.strike > chain!.spot
              : r.strike < chain!.spot),
        )
  ).sort((a, b) => (a.strike - b.strike) * (reverse ? -1 : 1));
  if (sort) {
    const field = sort.field;
    const key = (r: Row) => {
      const c = r[sort.type];
      if (!c) return null;
      return field === "iv" ||
        field === "volume" ||
        field === "oi" ||
        field === "bid" ||
        field === "ask" ||
        field === "last" ||
        field === "mid"
        ? c[field]
        : c.greeks?.[field];
    };
    rows.sort((a, b) => {
      const x = key(a),
        y = key(b);
      return x == null
        ? Number(y != null)
        : y == null
          ? -1
          : (x - y) * (sort.desc ? -1 : 1);
    });
  }
  const current =
    rows.find((r) => r.strike === strike) ?? [...rows].sort(nearest)[0];
  const c = current && (current[side] ?? current.call ?? current.put);
  const fields = columns[view];
  useEffect(() => {
    const table = scroll.current;
    if (!table) return;
    const active = table.querySelector("tr.chosen") as HTMLElement | null;
    if (sort) table.scrollTop = 0;
    else if (active)
      table.scrollTop = active.offsetTop - table.clientHeight / 2;
  }, [chain, filter, reverse, sort]);
  function cells(row: Row, type: Side) {
    const contract = row[type];
    const itm =
      type === "call" ? row.strike < chain!.spot : row.strike > chain!.spot;
    const active = contract === c && c;
    return (type === "call" ? [...fields].reverse() : fields).map((k) => (
      <td
        key={type + k}
        className={type + (itm ? " itm" : "") + (active ? " picked" : "")}
      >
        <button
          disabled={!contract}
          tabIndex={k === fields[0] ? 0 : -1}
          title={
            contract
              ? (contract.issue ?? (itm ? "In the money" : "Select contract"))
              : "No contract returned"
          }
          aria-label={type + " " + row.strike + " " + labels[k]}
          onClick={() => {
            select(type);
            pick(row.strike);
          }}
        >
          {cell(contract, k)}
        </button>
      </td>
    ));
  }
  return (
    <main className="derivatives">
      <div className="panel chain-top">
        <div className="instrument-block">
          <button
            className="select-symbol flex gap-2 items-center"
            onClick={search}
          >
            <Mark symbol={q.symbol} />
            <b>{q.symbol}</b>
            <ChevronDown size={16} />
          </button>
          <span className="company">{q.name}</span>
          {chain && (
            <>
              <strong>${fmt(chain.spot)}</strong>
              <span className="muted">
                Spot · {feed === "demo" ? "Synthetic" : "IEX"} ·{" "}
                {et(chain.spot_time)}
              </span>
            </>
          )}
          <div className="source-choice">
            <select
              aria-label="Chain data source"
              value={feed}
              onChange={(e) => changeFeed(e.target.value as Feed)}
            >
              <option value="demo">Synthetic demo</option>
              <option value="alpaca">Alpaca · indicative</option>
            </select>
            <button
              className="outlined"
              onClick={refresh}
              title="Reload snapshot · Alpaca caches for 30 seconds"
            >
              <RefreshCw size={15} />
            </button>
          </div>
        </div>
        {chain && (
          <div className="expiries">
            <span>Expiration</span>
            {chain.expiries.map((d) => (
              <button
                key={d}
                aria-pressed={d === chain.expiry}
                onClick={() => {
                  pick(undefined);
                  choose(d);
                }}
              >
                {date(d)}
              </button>
            ))}
          </div>
        )}
      </div>
      {q.kind === "Index" ? (
        <section className="panel center flex-col gap-4 flex-1">
          Index options are outside this chain universe.
          <button className="outlined" onClick={search}>
            Choose an equity or ETF
          </button>
        </section>
      ) : error ? (
        <section className="panel center flex-1 flex-col gap-4 p-6 text-center">
          <TriangleAlert className="accent" />
          <h2>Chain unavailable</h2>
          <p>{error}</p>
          <div className="flex gap-3">
            <button className="outlined" onClick={refresh}>
              Retry
            </button>
            {feed === "alpaca" && (
              <button className="outlined" onClick={() => changeFeed("demo")}>
                Use synthetic demo
              </button>
            )}
          </div>
        </section>
      ) : !chain ? (
        <div className="panel center flex-1">Retrieving option contracts…</div>
      ) : (
        <>
          {feed === "alpaca" && (
            <p className="feed-warning">
              Indicative quotes modified by Alpaca · Trades delayed · 1–90 days,
              ±25% of spot · Captured {et(chain.as_of)} · Volume and OI
              unavailable. {chain.notes.join(" ")}
            </p>
          )}
          <div className="chain-layout">
            <section className="panel matrix">
              <div className="panel-heading">
                <div className="switch flex">
                  {(Object.keys(columns) as (keyof typeof columns)[]).map(
                    (name) => (
                      <button
                        key={name}
                        onClick={() => {
                          order(null);
                          display(name);
                        }}
                        aria-pressed={name === view}
                      >
                        {name}
                      </button>
                    ),
                  )}
                </div>
                <select
                  value={filter}
                  onChange={(e) => limit(e.target.value)}
                  aria-label="Strike range"
                >
                  {["Near spot", "All strikes", "Above spot", "Below spot"].map(
                    (t) => (
                      <option key={t}>{t}</option>
                    ),
                  )}
                </select>
              </div>
              <div className="table-area" ref={scroll}>
                <table>
                  <thead>
                    <tr>
                      <th colSpan={fields.length} className="call">
                        Calls
                      </th>
                      <th rowSpan={2} className="strike">
                        <button
                          onClick={() => {
                            order(null);
                            flip(!reverse);
                          }}
                        >
                          Strike <ArrowDownUp size={13} />
                        </button>
                      </th>
                      <th colSpan={fields.length} className="put">
                        Puts
                      </th>
                    </tr>
                    <tr>
                      {[...fields]
                        .reverse()
                        .concat([...fields])
                        .map((k, i) => {
                          const type = i < fields.length ? "call" : "put";
                          const sorted =
                            sort?.type === type && sort.field === k;
                          return (
                            <th key={i} title={hints[k]}>
                              <button
                                onClick={() =>
                                  order({
                                    type,
                                    field: k,
                                    desc: sorted ? !sort.desc : true,
                                  })
                                }
                              >
                                {labels[k]}
                                {sorted ? (sort.desc ? " ↓" : " ↑") : ""}
                              </button>
                            </th>
                          );
                        })}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr
                        key={row.strike}
                        className={row === current ? "chosen" : ""}
                      >
                        {cells(row, "call")}
                        <th
                          className="strike"
                          title={
                            row === sorted[0]
                              ? "Nearest strike to spot"
                              : undefined
                          }
                        >
                          {row === sorted[0] && <i />}
                          {fmt(
                            row.strike,
                            Number(row.strike.toFixed(2)) !== row.strike
                              ? 3
                              : 2,
                          )}
                        </th>
                        {cells(row, "put")}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!rows.length && (
                  <div className="center h-32">No strikes in this range.</div>
                )}
              </div>
              <div className="legend">
                <span>
                  <i /> Nearest strike
                </span>
                <span>Shaded cells are in the money</span>
                <span>USD per share</span>
              </div>
            </section>
            {c ? (
              <ContractPanel
                c={c}
                chain={chain}
                build={() => build({ chain, contract: c, symbol: q.symbol })}
                open={() => send({ chain, contract: c, symbol: q.symbol })}
              />
            ) : (
              <section className="panel center">No contract selected</section>
            )}
          </div>
          <p className="method-note">
            <Info size={14} /> Midpoints, IV and Greeks are calculated. European
            approximation · Rate {pct(chain.rate)} · Dividend yield{" "}
            {pct(chain.dividend)} · ACT/365. US equity and ETF options generally
            allow early exercise.
          </p>
        </>
      )}
    </main>
  );
}
