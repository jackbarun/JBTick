import { useState } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Check,
  ChevronRight,
  BookOpen,
  Lightbulb,
  RotateCcw,
  Calculator,
  GraduationCap,
} from "lucide-react";
import { Plot, amber, Loading, useAnalysis } from "./Analytics";
import { lessons, type Lesson } from "./course";
import { fmt } from "./options";
import { usd } from "./projects";
import { Dialog } from "./Dialog";
import type { Update } from "./market";

const guide = {
  markets: [
    "Read the market overview",
    "Daily change compares the synthetic close with the prior close, even when you switch chart ranges. Hover over a candle to inspect its open, high, low and close. The blue moving average uses 20 bars.",
    "Sector tiles show daily ETF moves. Sparklines have independent scales. Use Ctrl K to find an instrument, then choose View chain for an equity or ETF.",
    ["call", "put", "quotes"],
  ],
  chain: [
    "Compare contracts",
    "Start with the expiration date. Read across one strike to compare calls and puts. A call gives the right to buy, a put the right to sell.",
    "A midpoint sits halfway between bid and ask. Select a contract to check its source and any quote warnings before sending it to Pricing Lab.",
    ["quotes", "money", "iv"],
  ],
  lab: [
    "Understand the model inputs",
    "Spot is today's share price. Strike is the exercise price. Days measure time to expiry. Volatility is annual uncertainty. Rate and dividend yield are annual, continuously compounded assumptions.",
    "Use the Greeks to estimate the effect of a small change. Compare models to inspect simulation uncertainty and American exercise. More steps refine the tree. More paths reduce sampling noise. A seed reproduces the random draws.",
    ["bsm", "delta", "theta", "vega", "rho", "tree", "mc"],
  ],
  strategy: [
    "Separate payoff from profit",
    "Positive quantities buy a leg. Negative quantities sell it. One stock unit is a share. One standard option contract covers 100 shares. Lock entry prices to keep the original cost fixed.",
    "The expiry chart subtracts the entry cost. Before expiry the model includes time value. Transfer demo legs into Portfolio Risk before leaving to keep your work.",
    ["spread", "call", "put", "gamma"],
  ],
  volatility: [
    "Read the volatility surface",
    "Each dot represents an implied volatility recovered from a screened premium. The mesh fills space between valid points. A gap indicates missing coverage.",
    "Compare strikes at one expiry for skew. Compare expiries near the same moneyness for term structure. Historical volatility uses past returns.",
    ["iv", "vega", "quotes"],
  ],
  portfolio: [
    "Interpret portfolio risk",
    "Dollar delta times 0.01 approximates the dollar impact of a 1% parallel price rise. The 1% gamma column estimates the extra effect of curvature. Exposure groups raw delta by symbol.",
    "Stress P&L compares shocked marks with today's marks. Open P&L measures gains relative to entry. A shift of 5 pp takes volatility from 20% to 25%. Time advances for every leg.",
    ["delta", "gamma", "theta", "vega", "hedge"],
  ],
  research: [
    "Judge a research result",
    "Keep the seed fixed to compare scenarios on identical paths. Standard deviation measures dispersion. Root mean squared error measures distance from zero, including any persistent cost.",
    "Model comparison separates sampling uncertainty from early exercise. Quote errors are model price minus premium. Use PDF report for a summary and JSON for the full run.",
    ["hedge", "mc", "tree", "iv"],
  ],
  learn: [
    "Use the Learning Centre",
    "Choose a topic and move the slider to explore the chart. The worked example stays fixed so you can return to its starting point with Reset.",
    "Answer the question to mark a lesson complete. Progress is saved to your local profile. The examples use illustrative assumptions and the same pricing models as the terminal.",
    ["call", "delta", "hedge"],
  ],
} as const;
export type Screen = keyof typeof guide;
export function Help({
  screen,
  close,
  go,
}: {
  screen: Screen;
  close: () => void;
  go: (n: number) => void;
}) {
  const [title, one, two, ids] = guide[screen];
  const [preview, set] = useState<Lesson>();
  return (
    <Dialog title={title} close={close}>
      <div className="body lesson-help">
        <p>{one}</p>
        <p>{two}</p>
        <strong>Explore a concept</strong>
        <div className="flex gap-2 flex-wrap">
          {ids.map((id) => {
            const l = lessons.find((x) => x.id === id)!;
            return (
              <button
                className="outlined"
                key={id}
                aria-pressed={preview === l}
                onClick={() => set(l)}
              >
                {l.name}
              </button>
            );
          })}
        </div>
        {preview && (
          <>
            <p>{preview.intro}</p>
            <div className="equation">{preview.formula}</div>
            <p>{preview.example}</p>
          </>
        )}
        <button
          className="primary"
          onClick={() =>
            go(
              preview
                ? lessons.indexOf(preview)
                : lessons.findIndex((x) => x.id === ids[0]),
            )
          }
        >
          <BookOpen size={16} />
          Open lesson in Learning Centre
        </button>
      </div>
    </Dialog>
  );
}
export const tip = (screen: Screen) => guide[screen][0];
type Curve = { xs: number[]; index: number; values: number[] };
const sections: Record<number, string> = {
  0: "Option basics",
  4: "The Greeks",
  9: "Models & volatility",
  13: "Strategies & risk",
};
function Example({ l, curve }: { l: Lesson; curve: Curve }) {
  const [i, pick] = useState(curve.index);
  const digits = l.digits ?? 2;
  const v = curve.values[i],
    payoff = ["call", "put", "spread"].includes(l.id);
  const unit = l.unit === undefined ? "$" : l.unit;
  return (
    <section className="panel convergence example-chart">
      <div className="panel-heading">
        <h2>{payoff ? "Profit at expiry" : l.metric}</h2>
        {payoff && <small className="break-point">Break-even ${l.focus}</small>}
        <button className="outlined" onClick={() => pick(curve.index)}>
          <RotateCcw size={13} />
          Reset
        </button>
      </div>
      <Plot
        xs={curve.xs}
        axis={l.axis}
        digits={digits}
        suffix={unit === "%" ? "%" : ""}
        payoff={payoff}
        reference={l.focus}
        focus={curve.xs[i]}
        onPick={pick}
        lines={[
          {
            name: l.metric + (unit === "$" ? " $" : ""),
            color: amber,
            values: curve.values,
            dots: curve.xs.length < 20,
          },
        ]}
      />
      <div className="lesson-slider">
        <label>
          {l.axis}
          <b>{fmt(curve.xs[i], 0)}</b>
        </label>
        <input
          type="range"
          aria-label={l.axis}
          aria-valuetext={String(curve.xs[i])}
          min="0"
          max={curve.xs.length - 1}
          value={i}
          onChange={(e) => pick(+e.target.value)}
        />
        <div>
          {l.metric}
          <b
            className={payoff ? (v > 0 ? "up" : v < 0 ? "down" : "") : "accent"}
          >
            {unit === "$" ? usd(v, digits) : fmt(v, digits) + unit}
          </b>
        </div>
      </div>
      <small>{l.facts}</small>
    </section>
  );
}
function Notes({ l }: { l: Lesson }) {
  const [deep, toggle] = useState(false);
  return (
    <section className="panel lesson-notes">
      <div className="panel-heading">
        <div className="switch flex">
          <button aria-pressed={!deep} onClick={() => toggle(false)}>
            Worked example
          </button>
          <button aria-pressed={deep} onClick={() => toggle(true)}>
            Advanced
          </button>
        </div>
      </div>
      <div className="note-copy" key={String(deep)}>
        <h3>
          <Calculator size={16} />
          Formula
        </h3>
        <div className="equation">{l.formula}</div>
        <h3>
          <Lightbulb size={16} />
          {deep ? "Assumptions & detail" : "In practice"}
        </h3>
        <p>{deep ? l.advanced : l.example}</p>
        {!deep && (
          <div className="lesson-prompt">
            <strong>Try it</strong>
            {l.tryIt}
          </div>
        )}
      </div>
    </section>
  );
}
function Quiz({
  l,
  done,
  complete,
}: {
  l: Lesson;
  done: boolean;
  complete: () => void;
}) {
  const [pick, answer] = useState<number>();
  return (
    <section className="panel quiz">
      <div>
        <h3>
          <GraduationCap size={18} />
          {done ? "Knowledge check · Completed" : "Knowledge check"}
        </h3>
        <p>{l.question}</p>
      </div>
      <div className="answers">
        {l.options.map((o, j) => (
          <button
            className={
              pick === j ? (j === l.answer ? "correct" : "incorrect") : ""
            }
            key={o}
            onClick={() => {
              answer(j);
              if (j === l.answer && !done) complete();
            }}
          >
            <span>{String.fromCharCode(65 + j)}</span>
            {o}
          </button>
        ))}
      </div>
      <div className="feedback" role="status">
        {pick === undefined ? (
          ""
        ) : pick === l.answer ? (
          <span className="up">Correct. {l.why}</span>
        ) : (
          <span className="down">Try again. {l.why}</span>
        )}
      </div>
    </section>
  );
}
export function Learning({
  n,
  go,
  done,
  update,
}: {
  n: number;
  go: (n: number) => void;
  done: string[];
  update: Update;
}) {
  const { data, error, retry } = useAnalysis<Record<string, Curve>>("lessons");
  const l = lessons[n],
    next =
      n === lessons.length - 1
        ? lessons.findIndex((r) => !done.includes(r.id))
        : n + 1;
  const group = Object.entries(sections)
    .filter(([i]) => +i <= n)
    .at(-1)![1];
  return (
    <main className="derivatives course">
      <section className="panel syllabus">
        <div className="progress-heading">
          <h2>Options essentials</h2>
          <small>
            {done.length} of {lessons.length} completed
          </small>
          <progress
            aria-label="Lessons complete"
            max={lessons.length}
            value={done.length}
          />
        </div>
        <div className="chapters">
          {lessons.map((item, i) => (
            <div key={item.id}>
              {sections[i] && <h3>{sections[i]}</h3>}
              <button
                className={n === i ? "active-lesson" : ""}
                aria-label={item.name}
                aria-current={i === n ? "step" : undefined}
                onClick={() => go(i)}
              >
                {done.includes(item.id) ? (
                  <Check size={17} className="up" />
                ) : (
                  <span>{String(i + 1).padStart(2, "0")}</span>
                )}
                {item.name}
                {i === n && <ChevronRight size={15} />}
              </button>
            </div>
          ))}
        </div>
      </section>
      <div className="lesson-view" key={l.id}>
        <div className="lesson-title">
          <div className="lesson-meta">
            <span>Lesson {String(n + 1).padStart(2, "0")}</span>
            <span>{group}</span>
            <button
              className="outlined ml-auto"
              disabled={!n}
              aria-label="Previous lesson"
              onClick={() => go(n - 1)}
            >
              <ArrowLeft size={15} />
            </button>
            <button className="primary" onClick={() => go(next < 0 ? 0 : next)}>
              {n === lessons.length - 1
                ? next < 0
                  ? "Review course"
                  : "Resume course"
                : "Next lesson"}
              <ArrowRight size={15} />
            </button>
          </div>
          <h2>{l.title}</h2>
          <p>{l.intro}</p>
        </div>
        <div className="example-layout">
          {data ? (
            <Example curve={data[l.id]} l={l} />
          ) : (
            <Loading error={error} retry={retry} />
          )}
          <Notes l={l} />
        </div>
        <Quiz
          l={l}
          done={done.includes(l.id)}
          complete={() => update({ completed: [...done, l.id] })}
        />
      </div>
    </main>
  );
}
