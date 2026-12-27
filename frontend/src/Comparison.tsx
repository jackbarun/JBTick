import { useState } from "react";
import { amber, blue, mint, Loading, Plot, useAnalysis } from "./Analytics";
import { fmt } from "./options";

type Series = {
  benchmark: number;
  tree: { n: number; european: number; american: number }[];
  simulation: {
    n: number;
    price: number;
    low: number | null;
    high: number | null;
    se: number | null;
  }[];
  mc_issue: string | null;
  tree_issue: string | null;
};
export function Comparison({ inputs }: { inputs: string }) {
  const [steps, treeSize] = useState("300");
  const [paths, samples] = useState("50000");
  const [seed, seedWith] = useState("42");
  const [mc, mode] = useState(false);
  const valid = inputs && steps && paths && seed;
  const {
    data: d,
    error,
    retry,
  } = useAnalysis<Series>(
    "compare",
    valid
      ? JSON.stringify({
          ...JSON.parse(inputs),
          steps: +steps,
          paths: +paths,
          seed: +seed,
        })
      : "",
  );
  const t = d?.tree.at(-1),
    s = d?.simulation.at(-1);
  const interval = d?.simulation.every((p) => p.low != null);
  return (
    <div className="model-compare">
      <section className="panel settings-line">
        <label title="Tree exercise opportunities. More steps reduce the time interval.">
          Tree steps
          <input
            type="number"
            min="2"
            max="1500"
            value={steps}
            onChange={(e) => treeSize(e.target.value)}
          />
        </label>
        <label title="How many independent terminal stock prices to simulate.">
          MC paths
          <input
            type="number"
            min="1000"
            max="1000000"
            step="1000"
            value={paths}
            onChange={(e) => samples(e.target.value)}
          />
        </label>
        <label title="Repeat the same random draws with the same seed.">
          Seed
          <input
            type="number"
            min="0"
            value={seed}
            onChange={(e) => seedWith(e.target.value)}
          />
        </label>
      </section>
      {!valid ? (
        <div className="center panel flex-1">
          Complete all inputs with valid values.
        </div>
      ) : !d ? (
        <Loading error={error} retry={retry} />
      ) : (
        <>
          <section className="model-scores">
            {[
              ["BSM · European", d.benchmark],
              ["CRR · European", t?.european],
              ["CRR · American", t?.american],
              ["MC · European", s?.price],
            ].map(([l, v]) => (
              <div key={l} className="panel">
                <small>{l}</small>
                <strong>{v == null ? "—" : "$" + fmt(+v, 4)}</strong>
              </div>
            ))}
          </section>
          <section className="panel convergence">
            <div className="panel-heading">
              <h2>Convergence</h2>
              <div className="switch flex">
                <button aria-pressed={!mc} onClick={() => mode(false)}>
                  Binomial tree
                </button>
                <button aria-pressed={mc} onClick={() => mode(true)}>
                  Monte Carlo
                </button>
              </div>
            </div>
            {mc ? (
              <Plot
                xs={d.simulation.map((p) => p.n)}
                digits={4}
                axis="Paths"
                lines={[
                  {
                    name: "Simulation",
                    color: blue,
                    values: d.simulation.map((p) => p.price),
                    dots: true,
                  },
                  {
                    name: "BSM",
                    color: amber,
                    dashed: true,
                    values: d.simulation.map(() => d.benchmark),
                  },
                ]}
                band={
                  interval
                    ? [
                        d.simulation.map((p) => p.low!),
                        d.simulation.map((p) => p.high!),
                      ]
                    : undefined
                }
              />
            ) : (
              <Plot
                xs={d.tree.map((p) => p.n)}
                digits={4}
                axis="Steps"
                lines={[
                  {
                    name: "American",
                    color: mint,
                    values: d.tree.map((p) => p.american),
                    dots: true,
                  },
                  {
                    name: "European",
                    color: blue,
                    values: d.tree.map((p) => p.european),
                    dots: true,
                  },
                  {
                    name: "BSM",
                    color: amber,
                    dashed: true,
                    values: d.tree.map(() => d.benchmark),
                  },
                ]}
              />
            )}
            <div className="legend">
              {mc
                ? interval
                  ? "Shading shows the approximate 95% confidence interval for each estimate."
                  : "No band shown when a sample has insufficient variation."
                : "Exercise allowed at each American node. Invalid step counts are omitted."}
            </div>
          </section>
          <section className="panel summary-strip">
            <div title="American minus European price on the same tree">
              <small>Early exercise premium</small>
              <b>{t ? "$" + fmt(t.american - t.european, 5) : "—"}</b>
            </div>
            <div>
              <small>MC standard error</small>
              <b>{fmt(s?.se, 5)}</b>
            </div>
            <div>
              <small>Approx. 95% interval</small>
              <b>
                {s?.low != null
                  ? "$" + fmt(s.low, 4) + " – $" + fmt(s.high, 4)
                  : "—"}
              </b>
            </div>
          </section>
          {(d.tree_issue || d.mc_issue) && (
            <p className="caution">
              {d.tree_issue} {d.mc_issue}
            </p>
          )}
        </>
      )}
    </div>
  );
}
