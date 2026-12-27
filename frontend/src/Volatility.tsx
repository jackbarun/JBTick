import { useState, useRef, useMemo } from "react";
import { Info, RotateCcw, RefreshCw, Move3d } from "lucide-react";
import { Plot, amber, blue, Loading, useAnalysis } from "./Analytics";
import { Mark } from "./Visuals";
import { date, et, fmt, pct, type Feed, type Context } from "./options";

type Node = {
  strike: number;
  iv: number | null;
  time: string | null;
  side: string;
  issue: string | null;
};
type Slice = {
  expiry: string;
  days: number;
  nearest: Node | null;
  points: Node[];
};
type Surface = {
  slices: Slice[];
  spot: number;
  as_of: string;
  spot_time: string;
  notes: string[];
  rejected: Record<string, number>;
  realised: Record<string, number | null>;
};
type Vector = [number, number, number];
const colors = [
  [91, 68, 201],
  [49, 117, 228],
  [21, 179, 212],
  [47, 206, 169],
  [182, 220, 110],
  [255, 181, 67],
  [255, 104, 56],
];
function shade(frac: number) {
  const u = Math.min(
    colors.length - 1.001,
    Math.max(0, frac * (colors.length - 1)),
  );
  const i = Math.floor(u);
  return (
    "rgb(" +
    colors[i]
      .map((v, j) => Math.round(v + (u - i) * (colors[i + 1][j] - v)))
      .join(",") +
    ")"
  );
}
function Mesh({
  data,
  selected,
  choose,
}: {
  data: Surface;
  selected: number;
  choose: (n: number) => void;
}) {
  const [[yaw, tilt], rotate] = useState([0.54, 0.48]);
  const [dots, markers] = useState(true);
  const [hover, inspect] = useState<{ p: Node; row: Slice } | null>(null);
  const drag = useRef<{
    x: number;
    y: number;
    yaw: number;
    tilt: number;
  } | null>(null);
  const chart = useMemo(() => {
    const rows = data.slices;
    const nodes = rows.flatMap((row) => row.points.filter((p) => p.iv != null));
    if (!nodes.length) return null;
    const strikes = nodes.map((p) => p.strike),
      ivs = nodes.map((p) => p.iv!);
    const minX = Math.min(...strikes),
      maxX = Math.max(...strikes);
    const minY = rows[0].days,
      maxY = rows.at(-1)!.days;
    const lo = Math.floor(Math.min(...ivs) * 100) / 100;
    const hi = Math.max(lo + 0.01, Math.ceil(Math.max(...ivs) * 100) / 100);
    const x = (k: number) => (maxX > minX ? (k - minX) / (maxX - minX) : 0.5);
    const y = (d: number) => (maxY > minY ? (d - minY) / (maxY - minY) : 0.5);
    const z = (v: number) => (v - lo) / (hi - lo);
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw);
    const depth = ([a, b]: Vector) =>
      -sin * (a - 0.5) * 540 + cos * (b - 0.5) * 325;
    const point = (v: Vector) => [
      393 + cos * (v[0] - 0.5) * 540 + sin * (v[1] - 0.5) * 325,
      312 - depth(v) * tilt - v[2] * 172,
    ];
    const pos = (p: Node, r: Slice): Vector => [
      x(p.strike),
      y(r.days),
      z(p.iv!),
    ];
    const polygons: {
      key: string;
      coords: string;
      color: string;
      depth: number;
    }[] = [];
    for (let j = 0; j < rows.length - 1; j++) {
      const a = rows[j],
        b = rows[j + 1];
      const indexes = new Map(b.points.map((p, i) => [p.strike, i]));
      for (let i = 1; i < a.points.length; i++) {
        const l = a.points[i - 1],
          r = a.points[i],
          k = indexes.get(l.strike);
        if (
          k == null ||
          b.points[k + 1]?.strike !== r.strike ||
          [l, r, b.points[k], b.points[k + 1]].some((p) => p.iv == null)
        )
          continue;
        const A = pos(l, a),
          B = pos(r, a),
          C = pos(b.points[k + 1], b),
          D = pos(b.points[k], b);
        const steps = Math.ceil(14 * (D[1] - A[1]));
        const lerp = (u: Vector, v: Vector, t: number): Vector => [
          u[0],
          u[1] + (v[1] - u[1]) * t,
          u[2] + (v[2] - u[2]) * t,
        ];
        for (let h = 0; h < steps; h++) {
          const pts = [
            lerp(A, D, h / steps),
            lerp(B, C, h / steps),
            lerp(B, C, (h + 1) / steps),
            lerp(A, D, (h + 1) / steps),
          ];
          polygons.push({
            key: [i, j, h].join("-"),
            coords: pts.map(point).join(" "),
            color: shade(pts.reduce((s, v) => s + v[2], 0) / 4),
            depth: depth(pts[0]),
          });
        }
      }
    }
    polygons.sort((a, b) => b.depth - a.depth);
    return { minX, maxX, minY, maxY, lo, hi, point, polygons, pos };
  }, [data, yaw, tilt]);
  if (!chart)
    return (
      <section className="panel center flex-col gap-2 p-6">
        <h2>No usable IV points</h2>Inspect quote exclusions or refresh during
        the session.
      </section>
    );
  const { point, polygons, minX, maxX, minY, maxY, lo, hi, pos } = chart;
  const grid = (a: Vector, b: Vector) => {
    const [x, y] = point(a),
      [u, v] = point(b);
    return (
      <line x1={x} y1={y} x2={u} y2={v} stroke="#303a47" strokeWidth=".9" />
    );
  };
  function label(v: Vector, text: string, dx = 0, dy = 0) {
    const [x, y] = point(v);
    return (
      <text x={x + dx} y={y + dy} textAnchor="middle">
        {text}
      </text>
    );
  }
  return (
    <section className="panel vol-surface">
      <div className="panel-heading">
        <h2>Implied volatility surface</h2>
        <div className="flex gap-3 items-center">
          <button
            aria-pressed={dots}
            className="outlined"
            onClick={() => markers(!dots)}
          >
            IV points
          </button>
          <button
            className="icon"
            title="Reset rotation"
            onClick={() => rotate([0.54, 0.48])}
          >
            <RotateCcw size={16} />
          </button>
        </div>
      </div>
      <div className="mesh-frame">
        <svg
          className="mesh"
          viewBox="0 0 800 505"
          role="img"
          aria-label="Rotatable implied volatility surface by strike and days to expiry"
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, y: e.clientY, yaw, tilt };
            e.currentTarget.setPointerCapture(e.pointerId);
            inspect(null);
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (d)
              rotate([
                Math.min(1.24, Math.max(0.19, d.yaw + (e.clientX - d.x) / 220)),
                Math.min(
                  0.56,
                  Math.max(0.14, d.tilt + (e.clientY - d.y) / 260),
                ),
              ]);
          }}
          onPointerCancel={() => (drag.current = null)}
          onPointerUp={() => (drag.current = null)}
        >
          {Array.from({ length: 6 }, (_, i) => i / 5).map((f) => (
            <g key={f}>
              {grid([f, 0, 0], [f, 1, 0])}
              {grid([0, f, 0], [1, f, 0])}
              {grid([0, 0, f], [0, 1, f])}
              {grid([0, 1, f], [1, 1, f])}
              {grid([f, 1, 0], [f, 1, 1])}
              {grid([0, f, 0], [0, f, 1])}
              {label([f, 0, 0], fmt(minX + (maxX - minX) * f, 1), -6, 19)}
              {label(
                [1, f, 0],
                String(Math.round(minY + (maxY - minY) * f)),
                24,
                6,
              )}
              {label(
                [0, 0, f],
                fmt(100 * (lo + (hi - lo) * f), 1) + "%",
                -32,
                3,
              )}
            </g>
          ))}
          {label([0.5, 0, 0], "Strike ($)", -20, 48)}
          {label([1, 0.5, 0], "Days", 45, 32)}
          {label([0, 0, 1], "IV", -30, -21)}
          {polygons.map((face) => (
            <polygon
              key={face.key}
              points={face.coords}
              fill={face.color}
              stroke="#0c172656"
              strokeWidth=".85"
            />
          ))}
          {data.slices.map((r, i) => (
            <g key={r.expiry}>
              <path
                d={r.points
                  .map((p, j) =>
                    p.iv == null
                      ? ""
                      : (r.points[j - 1]?.iv == null ? "M" : "L") +
                        point(pos(p, r)).join(" "),
                  )
                  .join("")}
                stroke={i === selected ? "#fff" : "#12182290"}
                strokeWidth={i === selected ? 2 : 1}
                fill="none"
              />
              {(dots || i === selected) &&
                r.points.map((p) => {
                  if (p.iv == null) return null;
                  const [x, y] = point(pos(p, r));
                  return (
                    <circle
                      key={p.strike}
                      cx={x}
                      cy={y}
                      r={p === hover?.p ? 5 : i === selected ? 3.7 : 2.6}
                      stroke="#e4fbff"
                      strokeWidth="1"
                      fill={i === selected ? amber : "#192339"}
                      onPointerEnter={() => {
                        if (!drag.current) inspect({ p, row: r });
                      }}
                      onPointerLeave={() => inspect(null)}
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        choose(i);
                      }}
                    />
                  );
                })}
            </g>
          ))}
        </svg>
        {hover && (
          <div className="mesh-tip">
            <b>
              {date(hover.row.expiry)} · {hover.p.side}
            </b>
            <span>
              Strike ${fmt(hover.p.strike)} · IV {pct(hover.p.iv)}
            </span>
            <small>{et(hover.p.time)}</small>
          </div>
        )}
      </div>
      <div className="colorbar">
        <span>{pct(lo)}</span>
        <i />
        <span>{pct(hi)}</span>
      </div>
      <div className="legend">
        <span className="flex items-center gap-2">
          <Move3d size={16} />
          Drag to rotate
        </span>
        <span>Dots · Quote-derived IV</span>
        <span>
          {polygons.length ? "Mesh · Interpolated" : "No connected cells"}
        </span>
      </div>
    </section>
  );
}

type Props = Context & { changeFeed: (f: Feed) => void };
export function Volatility({ q, feed, search, changeFeed }: Props) {
  const [choice, choose] = useState(1);
  const [lookback, look] = useState("20");
  const [issues, show] = useState(false);
  const { data, error, retry } = useAnalysis<Surface>(
    q.kind !== "Index" ? "volatility/" + q.symbol + "?feed=" + feed : "",
  );
  const index = Math.min(choice, (data?.slices.length ?? 0) - 1);
  const row = data?.slices[index];
  const near = row?.nearest;
  const rv = data?.realised[lookback];
  const count = data?.slices
    .flatMap((r) => r.points)
    .filter((p) => p.iv != null).length;
  const bad = Object.values(data?.rejected ?? {}).reduce((a, b) => a + b, 0);
  const below = row?.points.filter(
    (p) => p.iv != null && p.strike < data!.spot,
  );
  const above = row?.points.filter(
    (p) => p.iv != null && p.strike > data!.spot,
  );
  const nearest = (points: Node[] | undefined, k: number) =>
    points?.reduce<Node | undefined>(
      (best, p) =>
        !best || Math.abs(p.strike - k) < Math.abs(best.strike - k) ? p : best,
      undefined,
    );
  const put = nearest(below, (data?.spot ?? 0) * 0.95),
    call = nearest(above, (data?.spot ?? 0) * 1.05);
  return (
    <main className="derivatives advanced vol-page">
      <div className="panel instrument-block">
        <button
          className="select-symbol flex gap-2 items-center"
          onClick={search}
          title="Change instrument"
        >
          <Mark symbol={q.symbol} />
          <b>{q.symbol}</b>
        </button>
        {data && (
          <>
            <strong>${fmt(data.spot)}</strong>
            <span className="muted">
              {feed === "demo" ? "Synthetic" : "IEX"} · {et(data.spot_time)}
            </span>
          </>
        )}
        <div className="source-choice">
          {row && (
            <select
              aria-label="Smile expiration"
              value={index}
              onChange={(e) => choose(+e.target.value)}
            >
              {data?.slices.map((r, i) => (
                <option key={i} value={i}>
                  {date(r.expiry)} · {r.days}d
                </option>
              ))}
            </select>
          )}
          <select
            aria-label="Volatility data source"
            value={feed}
            onChange={(e) => changeFeed(e.target.value as Feed)}
          >
            <option value="demo">Synthetic demo</option>
            <option value="alpaca">Alpaca · indicative</option>
          </select>
          <button
            title="Reload volatility"
            className="outlined"
            onClick={retry}
          >
            <RefreshCw size={15} />
          </button>
        </div>
      </div>
      {q.kind === "Index" ? (
        <div className="panel center flex-1">
          <button className="outlined" onClick={search}>
            Choose a supported stock or ETF
          </button>
        </div>
      ) : !data ? (
        <Loading error={error} retry={retry} />
      ) : !row ? (
        <section className="panel center flex-1">
          No contracts available for this symbol.
        </section>
      ) : (
        <>
          <div className="model-scores vol-scores">
            <div className="panel">
              <small>Nearest-strike IV</small>
              <strong className="accent">{pct(near?.iv)}</strong>
              <small>
                {near
                  ? "$" + fmt(near.strike) + " · " + row.days + " days"
                  : "Unavailable"}
              </small>
            </div>
            <div className="panel">
              <small>Realised volatility</small>
              <strong>{pct(rv)}</strong>
              <select
                value={lookback}
                aria-label="Realised window"
                onChange={(e) => look(e.target.value)}
              >
                {["20", "60", "120"].map((n) => (
                  <option value={n} key={n}>
                    {n} sessions
                  </option>
                ))}
              </select>
            </div>
            <div className="panel">
              <small>IV − realised</small>
              <strong>
                {near?.iv != null && rv != null
                  ? fmt((near.iv - rv) * 100) + " pp"
                  : "—"}
              </strong>
              <small>Annualised</small>
            </div>
            <div
              className="panel"
              title="Nearest valid strikes on opposite sides to 95% and 105% of spot"
            >
              <small>Put − call skew</small>
              <strong>
                {put && call ? fmt((put.iv! - call.iv!) * 100) + " pp" : "—"}
              </strong>
              <small>
                {put && call
                  ? "$" + fmt(put.strike) + " / $" + fmt(call.strike)
                  : "Missing wing"}
              </small>
            </div>
            <button
              className="panel"
              onClick={() => show(!issues)}
              aria-expanded={issues}
            >
              <small>Quote quality</small>
              <strong>{count} valid</strong>
              <small className="accent">
                {bad} excluded · {issues ? "Hide" : "Details"}
              </small>
            </button>
          </div>
          {(issues || data.notes.length > 0) && (
            <div className="method-note">
              {data.notes.join(" ")}{" "}
              {issues && (
                <>
                  OTM puts below spot, calls otherwise.{" "}
                  {Object.entries(data.rejected)
                    .map(([reason, n]) => n + " × " + reason)
                    .join(" ") || "No preferred-side quotes rejected."}
                </>
              )}
            </div>
          )}
          <div className="vol-layout">
            <Mesh data={data} selected={index} choose={choose} />
            <div className="vol-right">
              <section className="panel convergence">
                <div className="panel-heading">
                  <h2>Volatility smile</h2>
                  <small>{date(row.expiry)}</small>
                </div>
                <Plot
                  axis="Strike $"
                  focus={data.spot}
                  reference={data.spot}
                  xs={row.points.map((p) => p.strike)}
                  suffix="%"
                  lines={[
                    {
                      name: "IV",
                      color: amber,
                      values: row.points.map((p) =>
                        p.iv == null ? null : p.iv * 100,
                      ),
                      dots: true,
                    },
                  ]}
                />
              </section>
              <section className="panel convergence">
                <div className="panel-heading">
                  <h2>Term structure</h2>
                  <small>Nearest strikes</small>
                </div>
                <Plot
                  axis="Days"
                  focus={row.days}
                  reference={row.days}
                  xs={data.slices.map((r) => r.days)}
                  suffix="%"
                  onPick={choose}
                  lines={[
                    {
                      name: "IV",
                      color: blue,
                      values: data.slices.map((r) =>
                        r.nearest?.iv == null ? null : r.nearest.iv * 100,
                      ),
                      dots: true,
                    },
                  ]}
                />
              </section>
            </div>
          </div>
          <p className="method-note">
            <Info size={14} />{" "}
            {feed === "demo"
              ? "Synthetic chain and historical closes."
              : "Modified Alpaca quotes. Realised data unavailable. Captured " +
                et(data.as_of) +
                "."}{" "}
            European midpoint IV · 4.25% rate · 0.50% dividend yield · Shading
            between points is illustrative. Select a dot or term to change
            expiry.
          </p>
        </>
      )}
    </main>
  );
}
