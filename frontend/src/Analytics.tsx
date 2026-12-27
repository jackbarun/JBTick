import { useState, useEffect, useRef } from "react";
import { fmt } from "./options";

export function useAnalysis<T>(endpoint: string, body?: string) {
  const [record, save] = useState<{
    key: string;
    result?: T;
    error?: string;
  }>();
  const [retry, reload] = useState(0);
  const key = endpoint + body + retry;
  useEffect(() => {
    if (!endpoint || body === "") return;
    const ctrl = new AbortController();
    const timer = setTimeout(
      async () => {
        try {
          const r = await fetch("/api/" + endpoint, {
            signal: ctrl.signal,
            ...(body
              ? {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body,
                }
              : {}),
          });
          const data = await r.json();
          if (!r.ok) {
            const d = data.detail;
            throw Error(
              typeof d === "string"
                ? d
                : Array.isArray(d)
                  ? d
                      .map((e) => e.loc.slice(1).join(" ") + " " + e.msg)
                      .join(" · ")
                  : "Calculation failed.",
            );
          }
          if (!ctrl.signal.aborted) save({ key, result: data });
        } catch (e) {
          if (!ctrl.signal.aborted)
            save({
              key,
              error: e instanceof Error ? e.message : "Connection unavailable.",
            });
        }
      },
      body ? 130 : 0,
    );
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [key, endpoint, body]);
  return {
    data: record?.key === key ? record.result : undefined,
    error: record?.key === key ? record.error : undefined,
    retry: () => reload((n) => n + 1),
  };
}

type Line = {
  name: string;
  color: string;
  values: (number | null)[];
  dashed?: boolean;
  area?: boolean;
  dots?: boolean;
};
export const amber = "#ff9a38",
  mint = "#38dba1",
  blue = "#76adff";
export function Plot({
  xs,
  lines,
  axis,
  digits = 2,
  suffix = "",
  reference,
  band,
  payoff = false,
  focus,
  onPick,
}: {
  xs: number[];
  lines: Line[];
  axis: string;
  digits?: number;
  suffix?: string;
  reference?: number;
  band?: [number[], number[]];
  payoff?: boolean;
  focus?: number;
  onPick?: (n: number) => void;
}) {
  const values = lines
    .flatMap((l) => l.values)
    .filter((v): v is number => v != null);
  const ref = useRef<HTMLDivElement>(null);
  const [{ width: w, height: h }, size] = useState({ width: 670, height: 300 });
  const [hover, inspect] = useState<number | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([e]) =>
      size({
        width: Math.max(160, e.contentRect.width),
        height: Math.max(85, e.contentRect.height),
      }),
    );
    if (!ref.current) return;
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [values.length]);
  if (!values.length)
    return <div className="center flex-1">No usable points</div>;
  const all = values.concat(band?.flat() ?? [], payoff ? [0] : []);
  const lo = Math.min(...all),
    hi = Math.max(...all),
    span = hi - lo || Math.max(0.01, Math.abs(hi) * 0.1);
  const low = lo - 0.12 * span,
    high = hi + 0.12 * span;
  const start = xs[0],
    end = xs.at(-1)!;
  const left = Math.min(
    w * 0.32,
    Math.max(
      52,
      (Math.max(fmt(lo, digits).length, fmt(hi, digits).length) +
        suffix.length) *
        7 +
        13,
    ),
  );
  const x = (v: number) =>
    left +
    (w - left - 24) * (start === end ? 0.5 : (v - start) / (end - start));
  const y = (v: number) => 10 + ((high - v) / (high - low)) * (h - 40);
  const path = (vs: (number | null)[]) =>
    vs
      .map((v, i) =>
        v == null
          ? ""
          : (i === 0 || vs[i - 1] == null ? "M" : "L") + x(xs[i]) + " " + y(v),
      )
      .join("");
  const near = (v: number) =>
    xs.reduce((a, b, i) => (Math.abs(b - v) < Math.abs(xs[a] - v) ? i : a), 0);
  const index = hover != null && hover < xs.length ? hover : near(focus ?? end);
  const count = Math.max(2, Math.min(8, Math.floor(w / 85)));
  const rows = Math.max(2, Math.min(6, Math.floor(h / 48)));
  const tickFormat = (v: number) =>
    Math.abs(v) >= 1e6 ? v.toExponential(2) : fmt(v, digits) + suffix;
  return (
    <div className="analytics-chart">
      <div className="line-keys">
        {lines.map((l) => (
          <span key={l.name}>
            <i
              style={{
                borderTop: "2px " + (l.dashed ? "dashed " : "solid ") + l.color,
              }}
            />
            {l.name}{" "}
            <b>
              {l.values[index] == null ? "—" : tickFormat(l.values[index]!)}
            </b>
          </span>
        ))}
        <span>
          {axis} <b>{fmt(xs[index], Number.isInteger(xs[index]) ? 0 : 2)}</b>
        </span>
      </div>
      <div
        ref={ref}
        className="trace"
        onPointerMove={(e) => {
          const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
          inspect(
            near(start + ((px - left) * (end - start)) / (w - left - 24)),
          );
        }}
        onPointerLeave={() => inspect(null)}
        onClick={() => onPick?.(index)}
      >
        <svg
          width="100%"
          height="100%"
          role="img"
          aria-label={lines.map((l) => l.name).join(" and ") + " by " + axis}
        >
          {Array.from({ length: rows + 1 }, (_, i) => {
            const v = lo + ((hi - lo) * i) / rows;
            return hi === lo && i ? null : (
              <g key={i}>
                <line
                  x1={left}
                  x2={w - 24}
                  y1={y(v)}
                  y2={y(v)}
                  className="gridline"
                />
                <text x={left - 9} y={y(v) + 4} textAnchor="end">
                  {tickFormat(v)}
                </text>
              </g>
            );
          })}
          {Array.from({ length: count + 1 }, (_, i) => {
            const v = start + ((end - start) * i) / count;
            return start === end && i ? null : (
              <g key={i}>
                <line
                  x1={x(v)}
                  x2={x(v)}
                  y1={10}
                  y2={h - 30}
                  className="gridline"
                />
                <text
                  x={x(v)}
                  y={h - 8}
                  textAnchor={i === count ? "end" : "middle"}
                >
                  {fmt(
                    v,
                    Math.abs(end - start) < 10 ||
                      !Number.isInteger(start) ||
                      !Number.isInteger(end)
                      ? 2
                      : 0,
                  )}
                </text>
              </g>
            );
          })}
          {band && (
            <polygon
              fill={blue}
              opacity=".14"
              points={[
                ...band[0].map((v, i) => [x(xs[i]), y(v)]),
                ...band[1].map((v, i) => [x(xs[i]), y(v)]).reverse(),
              ].join(" ")}
            />
          )}
          {payoff && (
            <>
              <defs>
                <linearGradient
                  id="pl"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                  gradientUnits="userSpaceOnUse"
                  gradientTransform={"scale(1 " + h + ")"}
                >
                  <stop offset={y(0) / h} stopColor={mint} />
                  <stop offset={y(0) / h} stopColor="#ff6476" />
                </linearGradient>
              </defs>
              <path
                d={
                  path(lines[0].values) +
                  "L" +
                  x(end) +
                  " " +
                  y(0) +
                  "H" +
                  x(start) +
                  "Z"
                }
                opacity=".14"
                fill="url(#pl)"
              />
              <line
                x1={left}
                x2={w - 24}
                y1={y(0)}
                y2={y(0)}
                stroke="#69717e"
              />
            </>
          )}
          {reference != null && reference >= start && reference <= end && (
            <line
              x1={x(reference)}
              x2={x(reference)}
              y1={8}
              y2={h - 30}
              stroke="#ff962e88"
              strokeDasharray="5 4"
            />
          )}
          {lines.map((l, j) => (
            <g key={l.name}>
              {l.area && (
                <path
                  d={
                    path(l.values) +
                    "L" +
                    x(end) +
                    " " +
                    y(0) +
                    "H" +
                    x(start) +
                    "Z"
                  }
                  fill={l.color}
                  opacity=".115"
                />
              )}
              <path
                d={path(l.values)}
                fill="none"
                stroke={payoff && !j ? "url(#pl)" : l.color}
                strokeWidth={l.dashed ? 1.65 : 2.3}
                strokeDasharray={l.dashed ? "6 4" : undefined}
                strokeLinejoin="round"
              />
              {l.dots &&
                l.values.map(
                  (v, i) =>
                    v != null && (
                      <circle
                        key={i}
                        cx={x(xs[i])}
                        cy={y(v)}
                        r="3.2"
                        fill={l.color}
                        stroke="#12161e"
                      />
                    ),
                )}
              {l.values[index] != null && (
                <circle
                  cx={x(xs[index])}
                  cy={y(l.values[index]!)}
                  r="4.5"
                  fill={l.color}
                  stroke="#12161e"
                />
              )}
            </g>
          ))}
          {hover !== null && (
            <line
              x1={x(xs[index])}
              x2={x(xs[index])}
              y1="7"
              y2={h - 30}
              stroke="#888"
              strokeDasharray="3 3"
            />
          )}
        </svg>
      </div>
    </div>
  );
}

export function Loading({
  error,
  retry,
}: {
  error?: string;
  retry: () => void;
}) {
  return (
    <div className="center panel flex-col gap-3 flex-1 p-5 text-center">
      {error ?? "Calculating…"}
      {error && (
        <button className="outlined" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  );
}
