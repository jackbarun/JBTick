import { useState } from "react";
import {
  fmt,
  greekNames,
  descriptions,
  type Greeks,
  type Greek,
} from "./options";
import { Loading, useAnalysis } from "./Analytics";

type Grid = {
  spots: number[];
  levels: number[];
  grid: { price: number; greeks: Greeks | null }[][];
};
export function Heatmap({ inputs }: { inputs: string }) {
  const [axis, select] = useState("volatility");
  const [metric, measure] = useState<Greek | "price">("price");
  const [hover, inspect] = useState<[number, number] | null>(null);
  const {
    data: d,
    error,
    retry,
  } = useAnalysis<Grid>("sensitivities?axis=" + axis, inputs);
  const raw = inputs ? JSON.parse(inputs) : null;
  const layer = d?.grid.map((row) =>
    row.map((v) =>
      metric === "price" ? v.price : (v.greeks?.[metric] ?? null),
    ),
  );
  const vs = layer?.flat().filter((v): v is number => v != null) ?? [];
  const low = Math.min(...vs),
    high = Math.max(...vs);
  const print = (n: number | null) => fmt(n, metric === "price" ? 2 : 4);
  const label = (v: number) =>
    axis === "days" ? fmt(v, Number.isInteger(v) ? 0 : 2) : fmt(v * 100) + "%";
  return (
    <section className="panel heat">
      <div className="panel-heading">
        <h2>Sensitivity grid</h2>
        <div className="flex gap-2">
          <select
            aria-label="Sensitivity measure"
            value={metric}
            onChange={(e) => measure(e.target.value as Greek | "price")}
          >
            {["price", ...greekNames].map((g) => (
              <option key={g} value={g}>
                {g[0].toUpperCase() + g.slice(1)}
              </option>
            ))}
          </select>
          <select
            aria-label="Sensitivity axis"
            value={axis}
            onChange={(e) => select(e.target.value)}
          >
            <option value="volatility">Volatility</option>
            <option value="days">Days to expiry</option>
            <option value="rate">Risk-free rate</option>
          </select>
        </div>
      </div>
      {!inputs ? (
        <p className="center flex-1">Check model inputs.</p>
      ) : !d || !layer ? (
        <Loading error={error} retry={retry} />
      ) : (
        <>
          <p className="muted">
            {metric === "price"
              ? "Theoretical price per share in USD."
              : descriptions[metric]}{" "}
            Amber outline marks the current inputs.
          </p>
          <div className="heat-wrap">
            <div className="heat-grid" onPointerLeave={() => inspect(null)}>
              <span>Spot →</span>
              {d.spots.map((x) => (
                <span key={x}>{fmt(x)}</span>
              ))}
              {layer.map((row, i) => (
                <div className="heat-row" key={i}>
                  <span>{label(d.levels[i])}</span>
                  {row.map((v, j) => {
                    const intensity =
                      v == null ? 0 : (v - low) / (high - low || 1);
                    return (
                      <div
                        key={j}
                        className={
                          j === 4 && d.levels[i] === raw[axis]
                            ? "base-cell"
                            : ""
                        }
                        style={{
                          background:
                            v == null
                              ? "#15191f"
                              : "hsl(" +
                                (222 - 53 * intensity) +
                                " 59% " +
                                (18 + intensity * 24) +
                                "%)",
                        }}
                        onPointerMove={() => inspect([i, j])}
                      >
                        {print(v)}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className="legend">
            {hover ? (
              <>
                Spot ${fmt(d.spots[hover[1]])} · {label(d.levels[hover[0]])} ·{" "}
                {metric} {print(layer[hover[0]][hover[1]])}
              </>
            ) : vs.length ? (
              <>
                Low {print(low)} · High {print(high)} · Greys indicate undefined
                values
              </>
            ) : (
              "Undefined at expiry or zero volatility."
            )}
          </div>
        </>
      )}
    </section>
  );
}
