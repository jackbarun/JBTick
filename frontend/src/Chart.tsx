import { useEffect, useMemo, useRef, useState } from "react";
import {
  TableProperties,
  ChartCandlestick,
  ChartNoAxesCombined,
  ChartSpline,
  ChevronDown,
  Maximize,
  Minimize,
  SlidersHorizontal,
  Star,
} from "lucide-react";
import {
  change,
  dateET,
  direction,
  number,
  percent,
  periods,
  request,
  signed,
  vol,
  type Bar,
  type Preferences,
  type Quote,
  type Update,
} from "./market";
import { Mark } from "./Visuals";

function Plot({ bars, p }: { bars: Bar[]; p: Preferences }) {
  const ref = useRef<HTMLDivElement>(null);
  const [{ width: w, height: h }, resize] = useState({
    width: 800,
    height: 300,
  });
  const [hover, inspect] = useState<number | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([e]) =>
      resize({ width: e.contentRect.width, height: e.contentRect.height }),
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  const candles = p.style === "candles";
  const right = Math.max(10, w - 76),
    bottom = h - 30;
  const volume = p.volume && bars[0][5] != null;
  const low = Math.min(...bars.map((b) => b[3])),
    high = Math.max(...bars.map((b) => b[2]));
  const span = high - low || 1,
    min = low - span * (volume ? 0.29 : 0.065),
    max = high + span * 0.085;
  const dx = (right - 8) / bars.length;
  const x = (i: number) => 4 + (i + 0.5) * dx;
  const y = (v: number) => 4 + ((max - v) / (max - min)) * (bottom - 6);
  const close = bars.at(-1)![4];
  const vmax = Math.max(1, ...bars.map((b) => b[5] || 0));
  const tick = (max - min) / Math.max(4, Math.round(bottom / 46));
  const base = 10 ** Math.floor(Math.log10(tick));
  const step =
    base * ([1, 2, 2.5, 4, 5, 10].find((s) => s * base >= tick * 0.78) ?? 10);
  const ticks = Array.from(
    { length: Math.ceil((max - min) / step) },
    (_, i) => (Math.ceil(min / step) + i) * step,
  ).filter((v) => v < max);
  const day = p.period === "1D",
    short = day || p.period === "1W" || p.period === "1M";
  const dates = useMemo(() => {
    const format = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      ...(day
        ? ({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" } as const)
        : ({ month: "short", day: "numeric" } as const)),
    });
    return bars.map((bar) => format.format(bar[0] * 1000));
  }, [bars, day]);
  const labels: number[] = [];
  bars.forEach((b, i) => {
    if (day && new Date(b[0] * 1000).getUTCMinutes() !== 0) return;
    if (i && !day && dates[i] === dates[i - 1]) return;
    if (
      (!labels.length || x(i) - x(labels.at(-1)!) > Math.max(74, right / 10)) &&
      x(i) < right - 18
    )
      labels.push(i);
  });
  const line = bars
    .map((b, i) => (i ? "L" : "M") + x(i).toFixed(2) + " " + y(b[4]).toFixed(2))
    .join("");
  const average = p.average
    ? bars
        .slice(19)
        .map(
          (_, i) =>
            (i ? "L" : "M") +
            x(i + 19) +
            " " +
            y(bars.slice(i, i + 20).reduce((s, b) => s + b[4], 0) / 20),
        )
        .join("")
    : "";
  const b = hover === null ? null : bars[hover];
  return (
    <div
      ref={ref}
      className="plot"
      onPointerLeave={() => inspect(null)}
      onPointerMove={(e) => {
        const pos = e.clientX - e.currentTarget.getBoundingClientRect().x;
        inspect(
          pos > right
            ? null
            : Math.max(
                0,
                Math.min(bars.length - 1, Math.floor((pos - 4) / dx)),
              ),
        );
      }}
    >
      <svg
        width="100%"
        height="100%"
        role="img"
        aria-label={p.symbol + " " + p.period + " synthetic price history"}
      >
        <defs>
          <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="#ff8c19" stopOpacity=".29" />
            <stop offset="1" stopColor="#ff8c19" stopOpacity=".008" />
          </linearGradient>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line x2={right} y1={y(v)} y2={y(v)} className="gridline" />
            {Math.abs(y(v) - y(close)) > 18 && (
              <text x={w - 3} y={y(v) + 4} textAnchor="end">
                {number(v)}
              </text>
            )}
          </g>
        ))}
        {labels.map((i) => (
          <g key={i}>
            <line x1={x(i)} x2={x(i)} y2={bottom} className="gridline" />
            <text x={Math.max(21, x(i))} y={h - 7} textAnchor="middle">
              {dates[i]}
            </text>
          </g>
        ))}
        {!candles && (
          <path
            d={
              line + "L" + x(bars.length - 1) + " " + bottom + "H" + x(0) + "Z"
            }
            fill="url(#area)"
          />
        )}
        {bars.map((b, i) => {
          const color = b[4] >= b[1] ? "var(--green)" : "var(--red)";
          const size = ((b[5] || 0) / vmax) * bottom * 0.2;
          return (
            <g key={b[0]} fill={color}>
              {volume && (
                <rect
                  x={x(i) - 0.39 * dx}
                  y={bottom - size}
                  width={0.78 * dx}
                  height={size}
                  opacity=".45"
                />
              )}
              {candles && (
                <>
                  <line
                    x1={x(i)}
                    x2={x(i)}
                    y1={y(b[2])}
                    y2={y(b[3])}
                    stroke={color}
                  />
                  <rect
                    x={x(i) - dx * 0.34}
                    y={y(Math.max(b[1], b[4]))}
                    width={0.68 * dx}
                    height={Math.max(1, Math.abs(y(b[1]) - y(b[4])))}
                  />
                </>
              )}
            </g>
          );
        })}
        {!candles && (
          <path
            d={line}
            fill="none"
            stroke="var(--amber)"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        )}
        {average && (
          <path d={average} fill="none" stroke="#79bfff" strokeWidth="1.6" />
        )}
        <line
          y1={y(close)}
          y2={y(close)}
          x2={right + 10}
          stroke="var(--amber)"
          strokeOpacity=".7"
          strokeDasharray="4 4"
        />
        {!candles && (
          <>
            <circle
              cx={x(bars.length - 1)}
              cy={y(close)}
              r="7"
              fill="var(--amber)"
              opacity=".22"
            />
            <circle
              cx={x(bars.length - 1)}
              cy={y(close)}
              r="3.5"
              fill="var(--amber)"
            />
          </>
        )}
        <rect
          x={w - 68}
          y={y(close) - 11}
          width="68"
          height="22"
          rx="4"
          fill="var(--amber)"
        />
        <text x={w - 34} y={y(close) + 4} textAnchor="middle" className="last">
          {number(close)}
        </text>
        {b && (
          <g stroke="#9ca3af" strokeDasharray="4 4">
            <line x1={x(hover!)} x2={x(hover!)} y2={bottom} />
            <line x2={right} y1={y(b[4])} y2={y(b[4])} />
            <circle
              cx={x(hover!)}
              cy={y(b[4])}
              r="4"
              fill="var(--amber)"
              stroke="#fff"
              strokeDasharray="none"
            />
          </g>
        )}
      </svg>
      {b && (
        <div
          className="tip"
          style={{ left: x(hover!) > w / 2 ? x(hover!) - 182 : x(hover!) + 12 }}
        >
          <strong>
            {dateET(
              b[0],
              short
                ? {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                    hourCycle: "h23",
                  }
                : { month: "short", day: "numeric", year: "numeric" },
            )}
            {short ? " ET" : ""}
          </strong>
          {["Open", "High", "Low", "Close", "Volume"].map((key, i) => (
            <div key={key} className="flex justify-between">
              {key}
              <b>{i === 4 ? vol(b[5]) : number(b[i + 1]!)}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function History({ p }: { p: Preferences }) {
  const [bars, set] = useState<Bar[]>();
  const [error, fail] = useState(false);
  const [retry, attempt] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    request<Bar[]>("history/" + p.symbol + "?period=" + p.period, {
      signal: ctrl.signal,
    })
      .then((rows) => {
        if (rows.length) set(rows);
        else fail(true);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, [retry, p.symbol, p.period]);
  return bars ? (
    <Plot bars={bars} p={p} />
  ) : (
    <div className="center flex-1">
      {error ? (
        <button
          onClick={() => {
            fail(false);
            attempt(retry + 1);
          }}
        >
          Chart unavailable · Retry
        </button>
      ) : (
        "Loading chart…"
      )}
    </div>
  );
}

export function Chart({
  q,
  p,
  update,
  search,
  star,
  chain,
}: {
  q: Quote;
  p: Preferences;
  update: Update;
  search: () => void;
  star: () => void;
  chain: () => void;
}) {
  const [full, expand] = useState(false);
  const [options, show] = useState(false);
  useEffect(() => {
    const dismiss = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        show(false);
        expand(false);
      }
    };
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, []);
  const held = p.watchlist.includes(q.symbol);
  const stats = [
    ["Open", number(q.latest[1])],
    ["High", number(q.latest[2])],
    ["Low", number(q.latest[3])],
    ["Prev. close", number(q.previous)],
    ["Volume", vol(q.latest[5])],
  ];
  return (
    <section className={"panel chart " + (full ? "expanded" : "")}>
      <div className="chart-head flex items-center justify-between">
        <div>
          {full && (
            <div className="accent mb-2 text-xs">Synthetic demo data</div>
          )}
          <div className="flex items-center gap-2.5">
            <button
              onClick={search}
              className="flex items-center gap-2.5 select-symbol"
              title="Change instrument"
            >
              <Mark symbol={q.symbol} />
              <b>{q.symbol}</b>
              <ChevronDown size={15} />
            </button>
            <span className="company">{q.name}</span>
            <span className="exchange">{q.exchange}</span>
            <button
              className={"icon " + (held ? "accent" : "")}
              onClick={star}
              title={held ? "Remove from watchlist" : "Add to watchlist"}
            >
              <Star size={16} fill={held ? "currentColor" : "none"} />
            </button>
          </div>
          <div className="flex items-baseline gap-3 price">
            <strong>{number(q.latest[4])}</strong>
            <b className={direction(q)}>
              {signed(change(q))} ({signed(percent(q))}%)
            </b>
            <span>{q.kind === "Index" ? "Points" : "USD"}</span>
          </div>
        </div>
        <div className="tools flex items-center gap-2">
          {q.kind !== "Index" && (
            <button className="outlined open-chain" onClick={chain}>
              <TableProperties size={15} />
              View chain
            </button>
          )}
          <div className="relative">
            <button className="outlined" onClick={() => show(!options)}>
              <SlidersHorizontal size={15} /> Indicators
            </button>
            {options && (
              <>
                <div className="dismiss" onClick={() => show(false)} />
                <div className="popover">
                  <label>
                    <input
                      type="checkbox"
                      checked={p.average}
                      onChange={() => update({ average: !p.average })}
                    />
                    20-bar moving average
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={p.volume}
                      disabled={q.kind === "Index"}
                      onChange={() => update({ volume: !p.volume })}
                    />
                    Volume {q.kind === "Index" && "unavailable"}
                  </label>
                </div>
              </>
            )}
          </div>
          <button
            className="outlined"
            title={full ? "Exit full chart" : "Expand chart"}
            onClick={() => expand(!full)}
          >
            {full ? <Minimize size={16} /> : <Maximize size={16} />}
          </button>
        </div>
      </div>
      <div className="ranges flex justify-between items-center">
        <div className="flex gap-1">
          {periods.map((t) => (
            <button
              key={t}
              aria-pressed={p.period === t}
              onClick={() => update({ period: t })}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          {p.average && (
            <span className="sma">
              <ChartNoAxesCombined size={14} /> SMA 20
            </span>
          )}
          <button
            title="Area chart"
            aria-pressed={p.style === "area"}
            onClick={() => update({ style: "area" })}
          >
            <ChartSpline size={17} />
          </button>
          <button
            title="Candlestick chart"
            aria-pressed={p.style === "candles"}
            onClick={() => update({ style: "candles" })}
          >
            <ChartCandlestick size={17} />
          </button>
        </div>
      </div>
      <History key={p.symbol + p.period} p={p} />
      <div className="stats">
        {stats.map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <b>{value}</b>
          </div>
        ))}
      </div>
    </section>
  );
}
