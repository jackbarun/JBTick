import { useState, useEffect } from "react";
import {
  Save,
  Copy,
  FolderOpen,
  Plus,
  Pencil,
  Trash2,
  Info,
  FilePlus2,
} from "lucide-react";
import { api, Library, SaveDialog, usd, tone, type Saved } from "./projects";
import { useAnalysis, Plot, amber } from "./Analytics";
import { Mark } from "./Visuals";
import { Dialog } from "./Dialog";
import { fmt, greekNames, type Greeks } from "./options";
import type { Quote } from "./market";

export type Position = {
  kind: "call" | "put" | "stock";
  symbol: string;
  quantity: number;
  entry: number;
  strike: number;
  days: number;
  volatility: number;
  rate: number;
  dividend: number;
};
type Book = {
  positions: Position[];
  move: number;
  shift: number;
  elapsed: number;
  target: string;
};
type Document = { inputs: Book; version: string; as_of: string };
type Measures = Greeks & {
  pnl: number;
  value: number;
  stress: number;
  dollar_delta: number;
  gamma_1pct: number;
};
type Risk = {
  totals: Measures & { gross: number };
  rows: (Measures & { spot: number; mark: number })[];
  exposures: (Measures & { symbol: string })[];
  decay: { day: number; change: number }[];
  moves: number[];
  shifts: number[];
  matrix: (number | null)[][];
};
const empty = (positions: Position[] = []): Book => ({
  positions,
  move: positions.length ? -0.1 : 0,
  shift: positions.length ? 0.05 : 0,
  elapsed: 0,
  target: "",
});
const position = (
  symbol: string,
  kind: Position["kind"],
  quantity: number,
  entry: number,
  strike: number,
  days: number,
  volatility: number,
): Position => ({
  symbol,
  kind,
  quantity,
  entry,
  strike,
  days,
  volatility,
  rate: 0.0425,
  dividend: 0.005,
});
const example = empty([
  position("AAPL", "call", 4, 6.15, 215, 49, 0.25),
  position("AAPL", "put", 2, 3.75, 205, 49, 0.27),
  position("MSFT", "stock", 30, 445, 460, 30, 0.23),
  position("NVDA", "call", -2, 9.2, 145, 77, 0.39),
  position("SPY", "put", 1, 14, 575, 112, 0.2),
]);
const pct = (n: number) => +(n * 100).toFixed(6);
function PositionEditor({
  quotes,
  item,
  close,
  apply,
  remove,
}: {
  quotes: Quote[];
  item?: Position;
  close: () => void;
  apply: (p: Position) => void;
  remove: () => void;
}) {
  const [p, set] = useState(
    item ?? position("AAPL", "call", 1, 5, 215, 30, 0.25),
  );
  const stock = p.kind === "stock";
  const price = quotes.find((q) => q.symbol === p.symbol)!.latest[4];
  const [error, warn] = useState("");
  return (
    <Dialog title={item ? "Edit position" : "Add position"} close={close}>
      <form
        className="body project-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!p.quantity) {
            warn("Quantity cannot be zero.");
            return;
          }
          apply(
            stock
              ? position(
                  p.symbol,
                  "stock",
                  p.quantity,
                  p.entry,
                  price,
                  30,
                  0.25,
                )
              : p,
          );
          close();
        }}
      >
        <div className="project-inputs">
          <label>
            Symbol
            <select
              value={p.symbol}
              onChange={(e) => {
                const symbol = e.target.value;
                const spot = quotes.find((q) => q.symbol === symbol)!.latest[4];
                set({
                  ...p,
                  symbol,
                  strike: +spot.toFixed(2),
                  entry: stock ? spot : 0,
                });
              }}
            >
              {quotes
                .filter((q) => q.kind !== "Index")
                .map((q) => (
                  <option key={q.symbol}>{q.symbol}</option>
                ))}
            </select>
          </label>
          <label>
            Instrument
            <select
              value={p.kind}
              onChange={(e) =>
                set({
                  ...p,
                  kind: e.target.value as Position["kind"],
                  entry: e.target.value === "stock" ? price : 0,
                })
              }
            >
              <option value="call">Call</option>
              <option value="put">Put</option>
              <option value="stock">Stock</option>
            </select>
          </label>
          <label>
            Signed {stock ? "shares" : "contracts"}
            <input
              type="number"
              required
              min={-10000}
              max={10000}
              defaultValue={p.quantity}
              onChange={(e) => set({ ...p, quantity: +e.target.value })}
            />
          </label>
          <label>
            Entry $ per share
            <input
              type="number"
              step="any"
              min={0}
              max={1e7}
              required
              key={p.symbol + p.kind}
              defaultValue={p.entry}
              onChange={(e) => set({ ...p, entry: +e.target.value })}
            />
          </label>
          {!stock && (
            <>
              <label>
                Strike $
                <input
                  type="number"
                  min={0.01}
                  max={1e6}
                  required
                  step="any"
                  key={p.symbol}
                  defaultValue={p.strike}
                  onChange={(e) => set({ ...p, strike: +e.target.value })}
                />
              </label>
              <label>
                Days to expiry
                <input
                  type="number"
                  min={1}
                  max={3650}
                  required
                  defaultValue={p.days}
                  onChange={(e) => set({ ...p, days: +e.target.value })}
                />
              </label>
              {(["volatility", "rate", "dividend"] as const).map((k, i) => (
                <label key={k}>
                  {["Volatility %", "Rate %", "Dividend yield %"][i]}
                  <input
                    type="number"
                    step="any"
                    min={[0.01, -20, 0][i]}
                    max={i === 0 ? 500 : 100}
                    required
                    defaultValue={pct(p[k])}
                    onChange={(e) => set({ ...p, [k]: +e.target.value / 100 })}
                  />
                </label>
              ))}
            </>
          )}
        </div>
        <p>
          Synthetic spot {usd(price)}. Negative quantities are short. Each
          option contract represents 100 shares.
        </p>
        {error && <span className="caution">{error}</span>}
        <div className="flex gap-3">
          {item && (
            <button
              type="button"
              className="outlined"
              onClick={() => {
                remove();
                close();
              }}
            >
              <Trash2 size={14} />
              Remove
            </button>
          )}
          <button className="primary flex-1">Apply position</button>
        </div>
      </form>
    </Dialog>
  );
}

function Positions({
  book,
  data,
  edit,
  view,
  set,
}: {
  view: string;
  set: (v: string) => void;
  book: Book;
  data: Risk;
  edit: (i: number) => void;
}) {
  return (
    <section className="panel ledger">
      <div className="panel-heading">
        <div className="switch flex">
          {["Positions", "Greeks", "Exposure"].map((v) => (
            <button key={v} aria-pressed={view === v} onClick={() => set(v)}>
              {v}
            </button>
          ))}
        </div>
        <small>
          {book.positions.length} positions · {data.exposures.length} symbols
        </small>
      </div>
      <div className="table-area">
        {view === "Exposure" ? (
          <table>
            <thead>
              <tr>
                {[
                  "Underlying",
                  "Net value",
                  "Delta",
                  "Gamma",
                  "Delta $",
                  "1% gamma $",
                  "Rho / pp",
                  "Stress P&L",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.exposures.map((r) => (
                <tr key={r.symbol}>
                  <td>{r.symbol}</td>
                  <td>{usd(r.value)}</td>
                  <td>{fmt(r.delta)}</td>
                  <td>{fmt(r.gamma, 3)}</td>
                  <td>{usd(r.dollar_delta)}</td>
                  <td>{usd(r.gamma_1pct)}</td>
                  <td>{usd(r.rho)}</td>
                  <td className={tone(r.stress)}>{usd(r.stress)}</td>
                </tr>
              ))}
              <tr className="net-row">
                <td>Portfolio</td>
                <td>{usd(data.totals.value)}</td>
                <td>—</td>
                <td>—</td>
                <td>{usd(data.totals.dollar_delta)}</td>
                <td>{usd(data.totals.gamma_1pct)}</td>
                <td>{usd(data.totals.rho)}</td>
                <td className={tone(data.totals.stress)}>
                  {usd(data.totals.stress)}
                </td>
              </tr>
            </tbody>
          </table>
        ) : (
          <table>
            <thead>
              <tr>
                {[
                  "Position",
                  "Qty",
                  ...(view === "Positions"
                    ? ["Entry", "Mark", "Value", "Open P&L", "Stress P&L"]
                    : greekNames),
                  "",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {book.positions.map((p, i) => {
                const r = data.rows[i];
                return (
                  <tr key={i}>
                    <td>
                      <button
                        className="flex gap-2 items-center"
                        onClick={() => edit(i)}
                      >
                        <Mark symbol={p.symbol} />
                        <b>{p.symbol}</b>
                        <span>
                          {p.kind === "stock"
                            ? "Stock"
                            : p.strike +
                              (p.kind === "call" ? "C" : "P") +
                              " · " +
                              p.days +
                              "d"}
                        </span>
                      </button>
                    </td>
                    <td className={tone(p.quantity)}>{p.quantity}</td>
                    {view === "Positions" ? (
                      <>
                        <td>{fmt(p.entry)}</td>
                        <td>{fmt(r.mark)}</td>
                        <td>{usd(r.value)}</td>
                        <td className={tone(r.pnl)}>{usd(r.pnl)}</td>
                        <td className={tone(r.stress)}>{usd(r.stress)}</td>
                      </>
                    ) : (
                      greekNames.map((k) => <td key={k}>{fmt(r[k], 3)}</td>)
                    )}
                    <td>
                      <button
                        title={"Edit position " + (i + 1)}
                        className="icon"
                        onClick={() => edit(i)}
                      >
                        <Pencil size={13} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

function Matrix({
  d,
  book,
  patch,
}: {
  d: Risk;
  book: Book;
  patch: (p: Partial<Book>) => void;
}) {
  const scale = Math.max(1, ...d.matrix.flat().map((v) => Math.abs(v ?? 0)));
  return (
    <section className="panel risk-matrix">
      <div className="panel-heading">
        <h2>Stress matrix</h2>
        <small>Spot → · Volatility ↓ · Day {book.elapsed}</small>
      </div>
      <div className="risk-scroll">
        <div className="stress-grid">
          <span>USD</span>
          {d.moves.map((x) => (
            <span key={x}>{pct(x)}%</span>
          ))}
          {d.matrix.map((row, i) => (
            <div className="contents" key={i}>
              <span>{pct(d.shifts[i])} pp</span>
              {row.map((v, j) => (
                <button
                  key={j}
                  disabled={v == null}
                  className={
                    book.move === d.moves[j] && book.shift === d.shifts[i]
                      ? "base-cell"
                      : ""
                  }
                  title={v == null ? "Invalid shocked volatility" : usd(v)}
                  style={{
                    background: v
                      ? "color-mix(in srgb," +
                        (v >= 0 ? "#139a68" : "#c63c50") +
                        " " +
                        (18 + 72 * Math.sqrt(Math.abs(v) / scale)) +
                        "%, #11151b)"
                      : "#20252c",
                  }}
                  onClick={() =>
                    patch({ move: d.moves[j], shift: d.shifts[i] })
                  }
                >
                  {v == null ? "—" : fmt(v, 0)}
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Portfolio({
  quotes,
  start,
  onDirty,
}: {
  quotes: Quote[];
  start?: Position[];
  onDirty: (value: boolean) => void;
}) {
  const [view, setView] = useState("Positions");
  const [book, set] = useState(
    start ? { ...empty(start), shift: 0, move: 0 } : example,
  );
  const [saved, record] = useState<Saved<Document>>();
  const [dirty, setDirty] = useState(!!start);
  const mark = (value: boolean) => {
    setDirty(value);
    onDirty(value);
  };
  const [modal, open] = useState<
    "new" | "library" | "save" | "copy" | number | null
  >(null);
  const { data: current, error } = useAnalysis<Risk>(
    "risk",
    JSON.stringify(book),
  );
  const [previous, keep] = useState<{ data: Risk; positions: Position[] }>();
  useEffect(() => {
    if (current) keep({ data: current, positions: book.positions });
  }, [current, book.positions]);
  const d =
    current ??
    (!error && previous?.positions === book.positions
      ? previous.data
      : undefined);
  const close = () => open(null);
  const patch = (p: Partial<Book>) => {
    set({ ...book, ...p });
    mark(true);
  };
  const positions = book.positions;
  const limit = Math.min(
    ...positions.filter((p) => p.kind !== "stock").map((p) => p.days),
    3650,
  );
  const maxDays = positions.some((p) => p.kind !== "stock") ? limit : 365;
  const replace = (rows: Position[]) => {
    const options = rows.filter((p) => p.kind !== "stock");
    const target = rows.some((p) => p.symbol === book.target)
      ? book.target
      : "";
    const shift = options.some(
      (p) =>
        (!target || p.symbol === target) &&
        (p.volatility + book.shift < 0 || p.volatility + book.shift > 5),
    )
      ? 0
      : book.shift;
    patch({
      positions: rows,
      elapsed: Math.min(
        book.elapsed,
        options.length ? Math.min(...options.map((p) => p.days)) : 365,
      ),
      target,
      shift,
    });
  };
  const load = (s: Saved<Document>) => {
    set(s.payload.inputs);
    record(s);
    mark(false);
  };
  const title =
    saved?.name ??
    (start && positions === start
      ? "Strategy draft"
      : positions === example.positions
        ? "Demo portfolio"
        : "Untitled portfolio");
  function clear() {
    if (!dirty || window.confirm("Discard unsaved portfolio changes?")) {
      record(undefined);
      set(empty());
      mark(false);
    }
  }
  return (
    <main className="derivatives work-page risk-page">
      <section className="workspace-bar">
        <button
          className="outlined"
          title="Open saved portfolios"
          onClick={() => open("library")}
        >
          <FolderOpen size={16} />
          Open
        </button>
        <h2>{title}</h2>
        {dirty && <small className="accent unsaved">Unsaved</small>}
        <div className="ml-auto flex items-center gap-2">
          <button className="outlined" onClick={clear}>
            <FilePlus2 size={15} />
            New
          </button>
          {saved && (
            <button className="outlined" onClick={() => open("copy")}>
              <Copy size={14} />
              Save copy
            </button>
          )}
          <button
            className="outlined"
            disabled={!current}
            onClick={() => open("save")}
          >
            <Save size={14} />
            Save
          </button>
          <button
            className="primary"
            disabled={positions.length >= 100}
            onClick={() => open(-1)}
          >
            <Plus size={16} />
            Add position
          </button>
        </div>
      </section>
      {!positions.length ? (
        <section className="panel center flex-1 flex-col gap-3">
          <h2>Start a hypothetical portfolio</h2>Add a stock, call or put to
          calculate your exposures.
          <button
            className="outlined"
            onClick={() => {
              record(undefined);
              set(example);
              mark(false);
            }}
          >
            Load demo portfolio
          </button>
        </section>
      ) : (
        <>
          {!current && !error && (
            <small className="risk-repricing">Repricing…</small>
          )}
          <div className="model-scores risk-scores">
            {(
              [
                "value",
                "pnl",
                "dollar_delta",
                "theta",
                "vega",
                "stress",
              ] as const
            ).map((k, i) => (
              <div
                key={k}
                className="panel"
                title={
                  [
                    "Net signed model value, excluding cash",
                    "Model value less signed entry cost",
                    "Approximate change for a 1% parallel rise equals 1% of this value",
                    "Change for one calendar day, holding spot and volatility fixed",
                    "Change for a one percentage point volatility rise",
                    "Repriced value less current value",
                  ][i]
                }
              >
                <small>
                  {
                    [
                      "Net value",
                      "Open P&L",
                      "Dollar delta",
                      "Theta / day",
                      "Vega / pp",
                      "Stress P&L",
                    ][i]
                  }
                </small>
                <strong
                  className={d && [1, 5].includes(i) ? tone(d.totals[k]) : ""}
                >
                  {d ? usd(d.totals[k]) : "—"}
                </strong>
              </div>
            ))}
          </div>
          <div className="risk-middle">
            {d ? (
              <Positions
                view={view}
                set={setView}
                book={book}
                data={d}
                edit={open}
              />
            ) : (
              <div className="panel center p-5 text-center">
                {error ?? "Repricing…"}
              </div>
            )}
            <section className="panel shock-panel">
              <div className="panel-heading">
                <h2>Scenario</h2>
                <select
                  aria-label="Stress target"
                  value={book.target}
                  onChange={(e) => patch({ target: e.target.value })}
                >
                  <option value="">All symbols</option>
                  {[...new Set(positions.map((p) => p.symbol))].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="shock-fields">
                {(["move", "shift", "elapsed"] as const).map((k, i) => (
                  <label key={k}>
                    {["Spot move", "Volatility shift", "Days elapsed"][i]}
                    <b>
                      {i === 2
                        ? book.elapsed
                        : pct(book[k]) + (i ? " pp" : "%")}
                    </b>
                    <input
                      aria-label={
                        ["Spot move", "Volatility shift", "Days elapsed"][i]
                      }
                      type="range"
                      min={i === 2 ? 0 : -30}
                      max={i === 2 ? maxDays : 30}
                      value={i === 2 ? book.elapsed : pct(book[k])}
                      onChange={(e) =>
                        patch({ [k]: +e.target.value / (i === 2 ? 1 : 100) })
                      }
                    />
                  </label>
                ))}
                <div className="switch flex">
                  {[
                    ["Flat", 0, 0],
                    ["Sell-off", -0.1, 0.05],
                    ["Crash", -0.2, 0.15],
                    ["Rally", 0.1, -0.05],
                  ].map(([n, x, y]) => (
                    <button
                      key={n}
                      aria-pressed={book.move === x && book.shift === y}
                      onClick={() => patch({ move: +x, shift: +y, elapsed: 0 })}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </div>
          <div className="risk-bottom">
            {d && (
              <>
                <Matrix d={d} book={book} patch={patch} />
                <section className="panel convergence">
                  <div className="panel-heading">
                    <h2>Time decay</h2>
                    <small>Constant spot and volatility</small>
                  </div>
                  <Plot
                    xs={d.decay.map((p) => p.day)}
                    axis="Day"
                    reference={book.elapsed}
                    focus={book.elapsed}
                    lines={[
                      {
                        name: "P&L ($)",
                        values: d.decay.map((p) => p.change),
                        color: amber,
                      },
                    ]}
                  />
                </section>
              </>
            )}
          </div>
          <p className="method-note">
            <Info size={14} />
            Synthetic marks · European options ×100 · Stress is relative to
            current marks. Time advances for every position to first expiry. No
            financing, cash balance or dividend receipts.
          </p>
        </>
      )}
      {typeof modal === "number" && (
        <PositionEditor
          quotes={quotes}
          item={positions[modal]}
          close={close}
          apply={(p) =>
            replace(
              modal === -1
                ? [...positions, p]
                : positions.map((old, i) => (modal === i ? p : old)),
            )
          }
          remove={() => replace(positions.filter((_, i) => i !== modal))}
        />
      )}
      {modal === "library" && (
        <Library<Document>
          kind="portfolio"
          close={close}
          select={(s) => {
            if (
              !dirty ||
              window.confirm(
                "Replace the unsaved portfolio with this saved one?",
              )
            )
              load(s);
          }}
          deleted={(id) => {
            if (saved?.id === id) {
              record(undefined);
              mark(true);
            }
          }}
        />
      )}
      {(modal === "save" || modal === "copy") && (
        <SaveDialog
          title="Save portfolio"
          name={modal === "copy" ? title + " copy" : title}
          close={close}
          save={async (name) => {
            load(
              await api<Saved<Document>>("portfolios", {
                name,
                inputs: book,
                ...(modal === "save" && saved
                  ? { id: saved.id, revision: saved.revision }
                  : {}),
              }),
            );
          }}
        />
      )}
    </main>
  );
}
