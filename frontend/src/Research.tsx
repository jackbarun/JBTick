import { useEffect, useState } from "react";
import {
  FileText,
  FolderOpen,
  Save,
  Download,
  Play,
  RotateCcw,
  Info,
} from "lucide-react";
import { Plot, amber, blue, mint } from "./Analytics";
import { fmt, pct } from "./options";
import {
  api,
  Library,
  SaveDialog,
  failure,
  usd,
  download,
  type Saved,
} from "./projects";

const modes = {
  hedge: "Hedge frequency",
  models: "Model comparison",
  quotes: "Quote errors",
};
type Mode = keyof typeof modes;
type Settings = {
  mode: Mode;
  side: string;
  [key: string]: string | number | number[][] | null;
};
type Schedule = {
  interval: number;
  trades: number;
  gross: number;
  cost: number;
  net: number;
  sd: number;
  rmse: number;
  p05: number;
  p95: number;
  counts: number[];
};
type HedgeStats = {
  warning?: string | null;
  rows: Schedule[];
  premium: number;
  initial_delta: number;
  edges: number[];
};
type ModelStats = {
  tree: { n: number; european: number; american: number }[];
  simulation: {
    n: number;
    price: number;
    low: number | null;
    high: number | null;
  }[];
  benchmark: number;
  tree_issue: string | null;
  mc_issue: string | null;
  sensitivity: { volatility: number; price: number }[];
};
type QuoteStats = {
  rows: {
    strike: number;
    price: number;
    premium: number;
    error: number | null;
    iv: number | null;
    issue: string | null;
  }[];
  count: number;
  bias: number | null;
  mae: number | null;
  rmse: number | null;
};
type Run = {
  inputs: Settings;
  result: HedgeStats | ModelStats | QuoteStats;
  version: string;
  numpy: string;
};
const defaults: Record<Mode, Settings> = {
  hedge: {
    mode: "hedge",
    side: "call",
    spot: 100,
    strike: 100,
    sessions: 63,
    volatility: 0.2,
    realised: 0.2,
    rate: 0.04,
    cost_bps: 5,
    paths: 10000,
    seed: 42,
  },
  models: {
    mode: "models",
    side: "put",
    spot: 100,
    strike: 100,
    days: 365,
    volatility: 0.2,
    rate: 0.05,
    dividend: 0,
    steps: 400,
    paths: 100000,
    seed: 42,
  },
  quotes: {
    mode: "quotes",
    side: "call",
    spot: 214.63,
    days: 21,
    volatility: 0.25,
    rate: 0.0425,
    dividend: 0.005,
    origin: "synthetic",
    source: "Demo AAPL · 30 May 2025, 16:00 ET",
    quotes: [
      [202.5, 14.06],
      [205, 12.06],
      [207.5, 10.2],
      [210, 8.48],
      [212.5, 6.94],
      [215, 5.57],
      [217.5, 4.4],
      [220, 3.41],
      [222.5, 2.59],
      [225, 1.94],
      [227.5, 1.42],
    ],
  },
};
const labels: Record<string, string> = {
  spot: "Spot $",
  strike: "Strike $",
  sessions: "Sessions",
  volatility: "Model vol %",
  realised: "Path vol %",
  rate: "Rate %",
  cost_bps: "Cost (bps)",
  paths: "Paths",
  seed: "Seed",
  days: "Calendar days",
  dividend: "Dividend %",
  steps: "Tree steps",
};
const hints: Record<string, string> = {
  spot: "Current share price in USD.",
  strike: "Price at which the contract allows the stock to be bought or sold.",
  sessions: "Trading days to expiry. The hedge study assumes 252 per year.",
  volatility:
    "Annual volatility used to calculate the option premium and hedge.",
  realised:
    "Annual volatility used to simulate future stock prices. Change this to test model error.",
  rate: "Annual continuously compounded rate earned or paid on cash.",
  cost_bps:
    "One basis point is 0.01% of the absolute value of each share trade.",
  paths:
    "Number of simulated outcomes. More paths generally reduce sampling error.",
  seed: "Controls the sequence of random draws. Keep it fixed to compare scenarios.",
  days: "Calendar days until expiry using a 365-day year.",
  dividend: "Continuous annual dividend yield as a percentage of spot.",
  steps: "Number of time intervals in the binomial tree.",
};
const percent = (key: string) =>
  ["volatility", "realised", "rate", "dividend"].includes(key);
function fields(s: Settings): Record<string, string> {
  return Object.fromEntries(
    Object.keys(defaults[s.mode]).map((k) => [
      k,
      Array.isArray(s[k])
        ? s[k].map((pair) => pair.join(", ")).join("\n")
        : String(percent(k) ? +(+s[k]! * 100).toFixed(10) : s[k]),
    ]),
  );
}
function parse(f: Record<string, string>) {
  const s: Settings = { mode: f.mode as Mode, side: f.side };
  for (const [key, v] of Object.entries(f)) {
    if (!v.trim()) throw Error("Complete all fields before running.");
    if (key === "quotes") {
      s.quotes = v
        .trim()
        .split(/\r?\n/)
        .map((line, i) => {
          const pair = line.split(",");
          if (
            pair.length !== 2 ||
            pair.some((n) => !n.trim() || !Number.isFinite(Number(n)))
          )
            throw Error("Check line " + (i + 1) + ". Use strike, premium.");
          return pair.map(Number);
        });
    } else if (key in labels) s[key] = +v / (percent(key) ? 100 : 1);
    else s[key] = v;
  }
  return s;
}
function Scores({ items }: { items: [string, string][] }) {
  return (
    <div className="model-scores">
      {items.map(([name, value]) => (
        <div className="panel" key={name}>
          <small>{name}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
function HeaderRow({ labels }: { labels: string[] }) {
  return (
    <thead>
      <tr>
        {labels.map((l) => (
          <th key={l}>{l}</th>
        ))}
      </tr>
    </thead>
  );
}
const money = (n: number | null | undefined) => (n == null ? "—" : usd(n, 3));
function Hedging({ d, s }: { d: HedgeStats; s: Settings }) {
  const [interval, choose] = useState(5);
  const [cost, showCost] = useState(false);
  const daily = d.rows[0],
    other = d.rows.find((x) => x.interval === interval) ?? d.rows[1];
  const best = d.rows.reduce((a, b) => (a.rmse < b.rmse ? a : b));
  const title = (r: Schedule) =>
    r.interval === 1
      ? "Daily"
      : r.interval === s.sessions
        ? "Static"
        : "Every " + r.interval;
  const percentBins = (r: Schedule) =>
    r.counts.map((v) => (100 * v) / Number(s.paths));
  const used = daily.counts.map((v, i) => v + other.counts[i]);
  const left = Math.max(0, used.findIndex(Boolean) - 1),
    right = used.length - [...used].reverse().findIndex(Boolean) + 1;
  const mid = d.edges
    .slice(1)
    .map((x, i) => (x + d.edges[i]) / 2)
    .slice(left, right);
  return (
    <>
      <Scores
        items={[
          ["BSM premium", money(d.premium)],
          ["Opening delta", fmt(d.initial_delta, 4)],
          ["Daily net P&L · SD", money(daily.sd)],
          [
            "Lowest RMSE",
            d.warning
              ? "Unreliable"
              : d.rows.filter((r) => r.rmse === best.rmse).length > 1
                ? "Tie"
                : title(best) +
                  (best.interval === 1 || best.interval === s.sessions
                    ? ""
                    : " sessions"),
          ],
        ]}
      />
      <section className="panel convergence">
        <div className="panel-heading">
          <h2>{cost ? "Cost and risk by interval" : "Terminal hedge P&L"}</h2>
          <div className="switch flex">
            <button aria-pressed={!cost} onClick={() => showCost(false)}>
              Distribution
            </button>
            <button aria-pressed={cost} onClick={() => showCost(true)}>
              Cost & risk
            </button>
          </div>
        </div>
        {cost ? (
          <Plot
            xs={d.rows.map((r) => r.interval)}
            axis="Sessions"
            digits={3}
            lines={[
              {
                name: "Mean cost $",
                color: amber,
                dots: true,
                values: d.rows.map((r) => r.cost),
              },
              {
                name: "Net SD $",
                color: blue,
                dots: true,
                values: d.rows.map((r) => r.sd),
              },
            ]}
          />
        ) : (
          <Plot
            xs={mid}
            axis="P&L $ · bin centre"
            reference={0}
            focus={0}
            suffix="%"
            lines={[daily, other].map((r, i) => ({
              name: title(r),
              area: true,
              values: percentBins(r).slice(left, right),
              color: i ? blue : amber,
            }))}
          />
        )}
      </section>
      <section className="panel results-table">
        <div className="panel-heading">
          <h2>Rebalancing intervals</h2>
          <small>
            USD per share · Select an interval to compare with daily
          </small>
        </div>
        <div className="table-area">
          <table>
            <HeaderRow
              labels={[
                "Sessions",
                "Trade dates",
                "Avg gross",
                "Avg cost",
                "Avg net",
                "Net SD",
                "RMSE",
                "5th pct",
                "95th pct",
              ]}
            />
            <tbody>
              {d.rows.map((r) => (
                <tr
                  key={r.interval}
                  className={
                    r === daily ? "daily" : r === other ? "compare-row" : ""
                  }
                  onClick={() => {
                    if (r !== daily) choose(r.interval);
                    showCost(false);
                  }}
                >
                  <td>
                    <button aria-pressed={r === daily || r === other}>
                      {title(r)}
                    </button>
                  </td>
                  <td>{r.trades}</td>
                  {[r.gross, r.cost, r.net, r.sd, r.rmse, r.p05, r.p95].map(
                    (v, i) => (
                      <td key={i}>{fmt(Math.abs(v) < 0.0005 ? 0 : v, 3)}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
function Models({ d }: { d: ModelStats }) {
  const mc = d.simulation,
    tree = d.tree,
    last = mc.at(-1),
    lastTree = tree.at(-1);
  const [sensitivity, choose] = useState(false);
  return (
    <>
      <Scores
        items={[
          ["European BSM", money(d.benchmark)],
          ["European tree", money(lastTree?.european)],
          ["American tree", money(lastTree?.american)],
          ["European MC", money(last?.price)],
        ]}
      />
      <section className="panel convergence">
        <div className="panel-heading">
          <h2>Monte Carlo convergence</h2>
          <small>
            {last?.low == null
              ? "No interval"
              : "Approx. 95% CI · " +
                money(last.low) +
                " to " +
                money(last.high)}
          </small>
        </div>
        {d.mc_issue && <p className="caution">{d.mc_issue}</p>}
        {mc.length > 0 && (
          <Plot
            axis="Paths"
            digits={3}
            xs={mc.map((x) => x.n)}
            lines={[
              {
                name: "Simulation $",
                color: amber,
                dots: true,
                values: mc.map((x) => x.price),
              },
              {
                name: "BSM $",
                color: mint,
                dashed: true,
                values: mc.map(() => d.benchmark),
              },
            ]}
            band={
              mc.every((x) => x.low != null)
                ? [mc.map((x) => x.low!), mc.map((x) => x.high!)]
                : undefined
            }
          />
        )}
      </section>
      <section className="panel convergence">
        <div className="panel-heading">
          <h2>
            {sensitivity ? "Volatility sensitivity" : "Binomial convergence"}
          </h2>
          <div className="switch flex">
            <button aria-pressed={!sensitivity} onClick={() => choose(false)}>
              CRR tree
            </button>
            <button aria-pressed={sensitivity} onClick={() => choose(true)}>
              Volatility
            </button>
          </div>
        </div>
        {sensitivity ? (
          <Plot
            axis="Volatility %"
            xs={d.sensitivity.map((v) => v.volatility * 100)}
            lines={[
              {
                name: "BSM $",
                color: amber,
                dots: true,
                values: d.sensitivity.map((v) => v.price),
              },
            ]}
          />
        ) : d.tree_issue ? (
          <p className="caution">{d.tree_issue}</p>
        ) : (
          <Plot
            axis="Steps"
            digits={3}
            xs={tree.map((x) => x.n)}
            lines={[
              {
                name: "American $",
                color: blue,
                dots: true,
                values: tree.map((x) => x.american),
              },
              {
                name: "European $",
                color: amber,
                dots: true,
                values: tree.map((x) => x.european),
              },
              {
                name: "BSM $",
                color: mint,
                dashed: true,
                values: tree.map(() => d.benchmark),
              },
            ]}
          />
        )}
      </section>
    </>
  );
}
function Quotes({ d, s }: { d: QuoteStats; s: Settings }) {
  const [iv, choose] = useState(false);
  return (
    <>
      <Scores
        items={[
          ["Usable quotes", d.count + " / " + d.rows.length],
          ["Mean error", money(d.bias)],
          ["Mean absolute error", money(d.mae)],
          ["RMSE", money(d.rmse)],
        ]}
      />
      <section className="panel convergence">
        <div className="panel-heading">
          <h2>{iv ? "Implied volatility" : "Model minus premium"}</h2>
          <div className="switch flex">
            <button aria-pressed={!iv} onClick={() => choose(false)}>
              Error
            </button>
            <button aria-pressed={iv} onClick={() => choose(true)}>
              Volatility
            </button>
          </div>
        </div>
        <Plot
          axis="Strike $"
          digits={iv ? 2 : 3}
          xs={d.rows.map((x) => x.strike)}
          suffix={iv ? "%" : ""}
          lines={[
            {
              name: iv ? "Implied" : "Error $",
              color: amber,
              dots: true,
              values: d.rows.map((x) =>
                iv ? (x.iv == null ? null : x.iv * 100) : x.error,
              ),
            },
            {
              name: iv ? "Assumption" : "Zero",
              color: blue,
              dashed: true,
              values: d.rows.map(() => (iv ? Number(s.volatility) * 100 : 0)),
            },
          ]}
        />
      </section>
      <section className="panel results-table">
        <div className="panel-heading">
          <h2>
            {s.origin === "manual"
              ? "User input · unverified"
              : "Synthetic quotes"}
          </h2>
          <small className="truncate">{s.source}</small>
        </div>
        <div className="table-area">
          <table>
            <HeaderRow
              labels={[
                "Strike $",
                "Premium $",
                "BSM $",
                "Error $",
                "Implied vol",
                "Validation",
              ]}
            />
            <tbody>
              {d.rows.map((r) => (
                <tr key={r.strike}>
                  <td>{fmt(r.strike)}</td>
                  <td>{fmt(r.premium, 3)}</td>
                  <td>{fmt(r.price, 3)}</td>
                  <td>{fmt(r.error, 3)}</td>
                  <td>{pct(r.iv)}</td>
                  <td className={r.issue ? "caution" : ""}>
                    {r.issue || "Included"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
const notes = {
  hedge:
    "Short European option · Risk-neutral paths · No dividends · Costs on share turnover including entry and exit. Static holds the opening delta until expiry.",
  models:
    "European simulation and BSM use the same inputs. The American tree permits early exercise. The confidence interval measures sampling uncertainty only.",
  quotes:
    "Use one expiry and side. Enter only permitted premiums. Errors exclude rows without a valid European implied volatility. Check exercise style and quote timing.",
};
function Experiment({
  mode,
  load,
  open,
  busy,
  setBusy,
}: {
  mode: Mode;
  load?: Saved<Run>;
  open: () => void;
  busy: boolean;
  setBusy: (b: boolean) => void;
}) {
  const [f, set] = useState(() =>
    fields(load?.payload.inputs ?? defaults[mode]),
  );
  const [record, show] = useState<
    { payload: Run; name?: string; updated?: string; id?: number } | undefined
  >(load);
  const [error, warn] = useState("");
  const [dirty, mark] = useState(false);
  const [saving, save] = useState(false);
  async function run(inputs: Settings) {
    setBusy(true);
    mark(true);
    warn("");
    try {
      show(await api<{ payload: Run }>("research", { inputs }));
      mark(false);
    } catch (e) {
      warn(failure(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!load) void run(defaults[mode]);
  }, []);
  function edit(k: string, v: string) {
    const next = { ...f, [k]: v };
    if (
      mode === "quotes" &&
      ["quotes", "spot", "side", "days", "source"].includes(k)
    ) {
      if (f.origin === "synthetic" && k !== "source") next.source = "";
      next.origin = "manual";
    }
    set(next);
    mark(true);
    warn("");
  }
  const d = record?.payload;
  const [printing, print] = useState(false);
  async function report() {
    if (!d) return;
    print(true);
    warn("");
    try {
      const r = record?.id
        ? await fetch("/api/reports/" + record.id)
        : await fetch("/api/reports", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(d.inputs),
          });
      if (!r.ok) {
        const detail = (await r.json()).detail;
        throw Error(
          typeof detail === "string" ? detail : "Report could not be created.",
        );
      }
      download("JBTick-" + mode + ".pdf", await r.blob(), "application/pdf");
    } catch (e) {
      warn(failure(e));
    } finally {
      print(false);
    }
  }
  return (
    <>
      <div className="workspace-actions flex gap-2">
        <button className="outlined" disabled={busy} onClick={open}>
          <FolderOpen size={15} />
          Open
        </button>
        <button
          className="outlined"
          disabled={!d || dirty || busy}
          onClick={() =>
            download(
              "JBTick-" + mode + ".json",
              JSON.stringify(record, null, 2),
              "application/json",
            )
          }
        >
          <Download size={14} />
          JSON
        </button>
        <button
          className="outlined pdf-button"
          disabled={!d || dirty || busy || printing}
          onClick={report}
          title="Download research report"
        >
          <FileText size={15} />
          {printing ? "Building…" : "PDF report"}
        </button>
        <button
          className="outlined"
          disabled={!d || dirty || busy}
          onClick={() => save(true)}
        >
          <Save size={14} />
          Save experiment
        </button>
      </div>
      <div className="study-layout">
        <form
          className="panel study-form"
          onSubmit={(e) => {
            e.preventDefault();
            try {
              void run(parse(f));
            } catch (err) {
              warn(failure(err));
            }
          }}
        >
          <div className="panel-heading">
            <h2>Parameters</h2>
            <button
              type="button"
              className="icon"
              title="Reset and run defaults"
              disabled={busy}
              onClick={() => {
                set(fields(defaults[mode]));
                void run(defaults[mode]);
              }}
            >
              <RotateCcw size={15} />
            </button>
          </div>
          <fieldset disabled={busy} className="project-inputs">
            <label>
              {mode === "hedge" ? "Short option" : "Option type"}
              <select
                value={f.side}
                onChange={(e) => edit("side", e.target.value)}
              >
                <option value="call">Call</option>
                <option value="put">Put</option>
              </select>
            </label>
            {Object.keys(f)
              .filter((k) => k in labels)
              .map((k) => (
                <label key={k} title={hints[k]}>
                  {labels[k]}
                  <input
                    type="number"
                    step="any"
                    required
                    value={f[k]}
                    onChange={(e) => edit(k, e.target.value)}
                  />
                </label>
              ))}
            {mode === "quotes" && (
              <>
                <label className="col-span-2">
                  Source and timestamp
                  <input
                    required
                    maxLength={120}
                    placeholder="Enter a label for your data"
                    value={f.source}
                    onChange={(e) => edit("source", e.target.value)}
                  />
                </label>
                <label className="col-span-2">
                  Strike, premium ($ per share)
                  <textarea
                    rows={7}
                    required
                    value={f.quotes}
                    onChange={(e) => edit("quotes", e.target.value)}
                  />
                </label>
              </>
            )}
          </fieldset>
          {mode === "hedge" && (
            <div className="study-guide">
              <strong>Reading the results</strong>
              <p>
                Net SD measures how widely outcomes vary. RMSE also penalises a
                consistent loss. Each basis point costs 0.01% of the shares
                traded by value.
              </p>
            </div>
          )}
          {mode === "models" && (
            <div className="study-guide">
              <strong>Comparing prices</strong>
              <p>
                Increase paths to reduce sampling noise. More tree steps give
                the holder more opportunities to exercise early.
              </p>
            </div>
          )}
          <div className="study-run">
            {error && (
              <p role="alert" className="caution">
                {error}
              </p>
            )}
            {dirty && (
              <p className="accent">Inputs changed · Run to update results</p>
            )}
            <button className="primary w-full" disabled={busy}>
              <Play size={14} fill="currentColor" />
              {busy ? "Calculating…" : "Run experiment"}
            </button>
            {d && (
              <small>
                JBTick {d.version} · NumPy {d.numpy}
              </small>
            )}
          </div>
        </form>
        <div className="study-output" aria-busy={busy}>
          {record?.name && (
            <small className="truncate">
              Saved · {record.name} ·{" "}
              {new Date(record.updated!).toLocaleString()}
            </small>
          )}
          {d ? (
            mode === "hedge" ? (
              <Hedging d={d.result as HedgeStats} s={d.inputs} />
            ) : mode === "models" ? (
              <Models d={d.result as ModelStats} />
            ) : (
              <Quotes d={d.result as QuoteStats} s={d.inputs} />
            )
          ) : (
            <div className="panel center flex-1">
              {busy
                ? "Running experiment…"
                : "Run an experiment to see results"}
            </div>
          )}
        </div>
      </div>
      <p className="method-note">
        <Info size={14} />
        {mode === "hedge" && (d?.result as HedgeStats | undefined)?.warning ? (
          <span className="caution">{(d!.result as HedgeStats).warning}</span>
        ) : (
          notes[mode]
        )}
      </p>
      {saving && d && (
        <SaveDialog
          name={record?.name ?? modes[mode]}
          close={() => save(false)}
          title="Save experiment"
          save={async (name) => {
            show(
              await api<Saved<Run>>("research", {
                inputs: d.inputs,
                save_as: name,
              }),
            );
          }}
        />
      )}
    </>
  );
}
export function Research() {
  const [mode, choose] = useState<Mode>("hedge");
  const [loaded, set] = useState<{ [key: string]: Saved<Run> | undefined }>({
    hedge: undefined,
  });
  const [library, open] = useState(false),
    [busy, wait] = useState(false);
  const [serial, bump] = useState<Record<string, number>>({});
  function select(m: Mode, record?: Saved<Run>) {
    choose(m);
    if (record || !(m in loaded)) set({ ...loaded, [m]: record });
    if (record) bump((n) => ({ ...n, [m]: (n[m] ?? 0) + 1 }));
  }
  return (
    <main className="derivatives work-page research-page">
      <div className="switch flex study-tabs">
        {(Object.keys(modes) as Mode[]).map((m) => (
          <button
            disabled={busy}
            key={m}
            aria-pressed={m === mode}
            onClick={() => select(m)}
          >
            {modes[m]}
          </button>
        ))}
      </div>
      {(Object.keys(loaded) as Mode[]).map((m) => (
        <div hidden={mode !== m} className="experiment" key={m}>
          <Experiment
            key={serial[m] ?? 0}
            load={loaded[m]}
            mode={m}
            open={() => open(true)}
            busy={busy}
            setBusy={wait}
          />
        </div>
      ))}
      {library && (
        <Library<Run>
          kind="research"
          close={() => open(false)}
          select={(r) => select(r.payload.inputs.mode, r)}
        />
      )}
    </main>
  );
}
