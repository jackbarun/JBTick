import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Info,
  ListFilter,
  Plus,
  X,
} from "lucide-react";
import {
  change,
  direction,
  number,
  percent,
  signed,
  type Quote,
} from "./market";
import { Mark, Spark } from "./Visuals";

type Select = (symbol: string) => void;

export function IndexCard({
  q,
  select,
  active,
}: {
  q: Quote;
  select: Select;
  active: boolean;
}) {
  return (
    <button
      className={"panel index-card " + (active ? "active" : "")}
      onClick={() => select(q.symbol)}
    >
      <div className="flex gap-2 items-baseline">
        <b>{q.name}</b>
        <span>{q.symbol}</span>
      </div>
      <strong>{number(q.latest[4])}</strong>
      <div className={"movement " + direction(q)}>
        {change(q) > 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
        {signed(change(q))} ({signed(percent(q))}%)
      </div>
      <Spark q={q} fill />
    </button>
  );
}

export function Watchlist({
  quotes,
  active,
  select,
  add,
  toggle,
}: {
  quotes: Quote[];
  active: string;
  select: Select;
  add: () => void;
  toggle: Select;
}) {
  const [edit, editing] = useState(false);
  const [sort, order] = useState<"custom" | "symbol" | "price" | "change">(
    "custom",
  );
  const [menu, open] = useState(false);
  const rows = [...quotes];
  if (sort === "symbol") rows.sort((a, b) => a.symbol.localeCompare(b.symbol));
  if (sort === "price") rows.sort((a, b) => b.latest[4] - a.latest[4]);
  if (sort === "change") rows.sort((a, b) => percent(b) - percent(a));
  return (
    <section className="panel watch">
      <div className="panel-heading">
        <h2>
          Watchlist <span className="count">{quotes.length}</span>
        </h2>
        <div className="relative flex items-center gap-1.5">
          {edit ? (
            <button className="accent" onClick={() => editing(false)}>
              Done
            </button>
          ) : (
            <>
              <button title="Add symbols" className="icon" onClick={add}>
                <Plus size={19} />
              </button>
              <button
                title="Watchlist options"
                className="icon"
                onClick={() => open(true)}
              >
                <ListFilter size={17} />
              </button>
            </>
          )}
          {menu && (
            <>
              <div className="dismiss" onClick={() => open(false)} />
              <div className="popover">
                {(["custom", "symbol", "price", "change"] as const).map(
                  (key, i) => (
                    <button
                      key={key}
                      onClick={() => {
                        order(key);
                        open(false);
                      }}
                    >
                      {
                        [
                          "List order",
                          "Symbol A–Z",
                          "Highest price",
                          "Highest change",
                        ][i]
                      }
                      {key === sort && <Check size={15} />}
                    </button>
                  ),
                )}
                <button
                  onClick={() => {
                    editing(true);
                    open(false);
                  }}
                >
                  Edit watchlist
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      <div className="columns watch-grid">
        <span>Symbol</span>
        <span />
        <span>Last</span>
        <span>{edit ? "Remove" : "Chg %"}</span>
      </div>
      <div className="watch-rows">
        {rows.map((q) => (
          <button
            key={q.symbol}
            onClick={() => (edit ? toggle(q.symbol) : select(q.symbol))}
            className={
              "watch-grid watch-row " + (active === q.symbol ? "selected" : "")
            }
            title={edit ? "Remove " + q.symbol : q.name}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Mark symbol={q.symbol} />
              <span className="identity">
                <b>{q.symbol}</b>
                <small>{q.name}</small>
              </span>
            </span>
            <Spark q={q} />
            <b className="numeric">{number(q.latest[4])}</b>
            {edit ? (
              <X className="ml-auto" size={16} />
            ) : (
              <b className={"numeric " + direction(q)}>{signed(percent(q))}%</b>
            )}
          </button>
        ))}
        {!rows.length && (
          <div className="center flex-col gap-4 h-full">
            Your watchlist is empty
            <button className="outlined" onClick={add}>
              Add symbols
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

export function Movers({
  quotes,
  select,
}: {
  quotes: Quote[];
  select: Select;
}) {
  const [gainers, gain] = useState(true);
  const top = quotes
    .filter(
      (q) => q.kind === "Equity" && (gainers ? change(q) > 0 : change(q) < 0),
    )
    .sort((a, b) => (gainers ? -1 : 1) * (percent(a) - percent(b)))
    .slice(0, 4);
  return (
    <section className="panel movers">
      <div className="panel-heading">
        <h2>Market Movers</h2>
        <div className="flex switch">
          <button aria-pressed={gainers} onClick={() => gain(true)}>
            Gainers
          </button>
          <button aria-pressed={!gainers} onClick={() => gain(false)}>
            Losers
          </button>
        </div>
      </div>
      {top.map((q) => (
        <button
          key={q.symbol}
          className="mover"
          onClick={() => select(q.symbol)}
        >
          <Mark symbol={q.symbol} />
          <b>{q.symbol}</b>
          <small>{q.name}</small>
          <span className="numeric">{number(q.latest[4])}</span>
          <b className={"numeric " + direction(q)}>{signed(percent(q))}%</b>
        </button>
      ))}
    </section>
  );
}

export function Sectors({
  quotes,
  select,
}: {
  quotes: Quote[];
  select: Select;
}) {
  const [alphabetical, setAlphabetical] = useState(false);
  const [menu, open] = useState(false);
  return (
    <section className="panel sectors">
      <div className="panel-heading">
        <h2>
          Sector Performance{" "}
          <span title="Each tile shows the daily price change of a synthetic US sector ETF. Size is for layout only.">
            <Info size={14} />
          </span>
        </h2>
        <div className="relative">
          <button className="period-menu" onClick={() => open(true)}>
            {alphabetical ? "Alphabetical" : "Day change"}
            <ChevronDown size={14} />
          </button>
          {menu && (
            <>
              <div className="dismiss" onClick={() => open(false)} />
              <div className="popover">
                <button
                  onClick={() => {
                    setAlphabetical(false);
                    open(false);
                  }}
                >
                  Day change
                </button>
                <button
                  onClick={() => {
                    setAlphabetical(true);
                    open(false);
                  }}
                >
                  Alphabetical
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      <div className="tiles">
        {quotes
          .filter((q) => q.symbol.startsWith("XL"))
          .sort((a, b) =>
            alphabetical
              ? a.name.localeCompare(b.name)
              : percent(b) - percent(a),
          )
          .map((q) => (
            <button
              key={q.symbol}
              title={q.symbol + " · " + q.name + " ETF"}
              onClick={() => select(q.symbol)}
              style={{
                backgroundColor:
                  "color-mix(in srgb, " +
                  (change(q) > 0 ? "#118657" : "#b23945") +
                  " " +
                  (28 + Math.min(70, Math.abs(percent(q)) * 30)) +
                  "%, #14191e)",
              }}
            >
              <span>{q.name}</span>
              <strong>{signed(percent(q))}%</strong>
            </button>
          ))}
      </div>
    </section>
  );
}
