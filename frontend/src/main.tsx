import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  BookOpen,
  BriefcaseBusiness,
  Check,
  ChevronRight,
  CircleHelp,
  Clock3,
  Database,
  FlaskConical,
  Layers3,
  LayoutGrid,
  Plus,
  Search,
  Settings,
  TableProperties,
  Telescope,
} from "lucide-react";
import {
  request,
  type Workspace,
  type Preferences,
  type Update,
} from "./market";
import { IndexCard, Movers, Sectors, Watchlist } from "./MarketPanels";
import { Chart } from "./Chart";
import { Mark } from "./Visuals";
import { ChainPage } from "./Chain";
import { PricingLab } from "./Lab";
import type { Feed, Transfer } from "./options";
import "./style.css";
import "./derivatives.css";
import { Strategy } from "./Strategy";
import { Volatility } from "./Volatility";
import "./advanced.css";
import { Dialog } from "./Dialog";
import { Portfolio, type Position } from "./Portfolio";
import { Research } from "./Research";
import "./work.css";
import { Learning, Help, tip } from "./Learning";
import { lessons } from "./course";
import "./learning.css";
const pages = [
  "chain",
  "lab",
  "strategy",
  "volatility",
  "portfolio",
  "research",
  "learn",
] as const;

const modules = [
  {
    title: "Options Chain",
    icon: TableProperties,
  },
  {
    title: "Pricing Lab",
    icon: FlaskConical,
  },
  {
    title: "Strategy Builder",
    icon: Layers3,
  },
  {
    title: "Volatility",
    icon: Activity,
  },
  {
    title: "Portfolio Risk",
    icon: BriefcaseBusiness,
  },
  {
    title: "Research Lab",
    icon: Telescope,
  },
  {
    title: "Learning Centre",
    icon: BookOpen,
  },
];
type Mode = "search" | "add" | "settings" | "guide" | "data";
function SettingsPanel({
  p,
  update,
  close,
}: {
  p: Preferences;
  update: Update;
  close: () => void;
}) {
  const [draft, set] = useState(p);
  return (
    <form
      className="body"
      onSubmit={(e) => {
        e.preventDefault();
        update({ ...draft, initials: draft.initials.toUpperCase() });
        close();
      }}
    >
      <label>
        Profile initials
        <input
          className="initials"
          pattern="[a-zA-Z]{1,3}"
          required
          maxLength={3}
          value={draft.initials}
          onChange={(e) => set({ ...draft, initials: e.target.value })}
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={draft.volume}
          onChange={() => set({ ...draft, volume: !draft.volume })}
        />
        Show trading volume when available
      </label>
      <label>
        <input
          type="checkbox"
          checked={draft.average}
          onChange={() => set({ ...draft, average: !draft.average })}
        />
        Show 20-bar simple moving average
      </label>
      <p>
        One local profile. Changes to your chart and watchlist are saved on the
        device running JBTick.
      </p>
      <button className="primary">Save preferences</button>
    </form>
  );
}

function Terminal({ market, preferences }: Workspace) {
  const [p, set] = useState(preferences);
  const [lesson, chooseLesson] = useState(() =>
    Math.max(
      0,
      lessons.findIndex((l) => !preferences.completed.includes(l.id)),
    ),
  );
  const [screen, navigate] = useState<"markets" | (typeof pages)[number]>(
    "markets",
  );
  const [feed, source] = useState<Feed>("demo");
  const [ticket, transfer] = useState<Transfer | null>(null);
  const [starter, seedStrategy] = useState<Transfer | null>(null);
  const [dirty, setDirty] = useState(false);
  const [draft, create] = useState<{ rows?: Position[]; id: number }>({
    id: 0,
  });
  const [seen, visit] = useState({ portfolio: false, research: false });
  useEffect(() => {
    if (screen === "portfolio" || screen === "research")
      visit((s) => ({ ...s, [screen]: true }));
  }, [screen]);
  const external =
    screen === "chain" || screen === "volatility"
      ? feed === "alpaca"
      : screen === "strategy"
        ? starter?.chain.source === "alpaca"
        : screen === "lab" && ticket?.chain.source === "alpaca";
  const title =
    screen === "markets"
      ? "Market Overview"
      : modules[pages.indexOf(screen)].title;
  function changeFeed(f: Feed) {
    source(f);
    transfer(null);
    seedStrategy(null);
  }
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = "JBTick · " + title;
  }, [title]);
  const [modal, open] = useState<Mode | null>(null);
  const [query, search] = useState("");
  const [failed, fail] = useState(false);
  const pending = useRef(Promise.resolve());
  const update: Update = (values) => {
    const prefs = { ...p, ...values };
    set(prefs);
    pending.current = pending.current.then(async () => {
      try {
        await request("preferences", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(prefs),
        });
        fail(false);
      } catch {
        fail(true);
      }
    });
  };
  const quotes = market.instruments;
  const lookup = (symbol: string) => quotes.find((q) => q.symbol === symbol)!;
  const selected = lookup(p.symbol);
  const toggle = (s: string) =>
    update({
      watchlist: p.watchlist.includes(s)
        ? p.watchlist.filter((k) => k !== s)
        : [...p.watchlist, s],
    });
  const close = () => {
    open(null);
    search("");
  };
  const select = (symbol: string) => {
    if (symbol !== p.symbol) {
      transfer(null);
      seedStrategy(null);
    }
    if (screen === "lab") navigate("chain");
    if (screen === "portfolio" || screen === "research" || screen === "learn")
      navigate("markets");
    update({ symbol });
    close();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const results = quotes.filter((q) =>
    (q.symbol + " " + q.name + " " + q.kind)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (document.querySelector("dialog[open]")) return;
        search("");
        open("search");
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const asOf =
    new Date(market.as_of).toLocaleString("en-GB", {
      timeZone: "America/New_York",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }) + " ET";
  const action = modal === "add" ? toggle : select;
  return (
    <>
      <header>
        <div className="brand">
          <img src="/mark.svg" alt="" />
          JBTick
        </div>
        <h1>{title}</h1>
        <button
          className="learn-tip"
          aria-label={"Explain " + title}
          onClick={() => open("guide")}
        >
          <CircleHelp size={16} />
          <span role="tooltip">{tip(screen)}</span>
        </button>
        <button className="search" onClick={() => open("search")}>
          <Search size={17} />
          Search instruments…<kbd>Ctrl K</kbd>
        </button>
        {screen === "markets" && (
          <button
            className="session"
            title="Session at demo snapshot"
            onClick={() => open("data")}
          >
            <span />
            {market.session}
          </button>
        )}
        <button className="demo" onClick={() => open("data")}>
          <Database size={14} />
          {screen === "learn"
            ? "Examples"
            : screen === "research"
              ? "Research inputs"
              : external
                ? "Indicative data"
                : screen === "lab" && !ticket
                  ? "Model scenario"
                  : "Demo data"}
        </button>
        <button
          className="avatar"
          title="Profile settings"
          onClick={() => open("settings")}
        >
          {p.initials}
        </button>
      </header>
      <aside>
        <nav aria-label="Workspace">
          <button
            className={screen === "markets" ? "current" : ""}
            aria-label="Market Overview"
            data-label="Market Overview"
            onClick={() => {
              navigate("markets");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            <LayoutGrid />
          </button>
          {modules.map(({ icon: Icon, title }, i) => (
            <button
              key={title}
              aria-label={title}
              data-label={title}
              className={pages[i] === screen ? "current" : ""}
              onClick={() => navigate(pages[i])}
            >
              <Icon />
            </button>
          ))}
        </nav>
        <nav aria-label="Support">
          <button
            aria-label="Quick guide"
            data-label="Quick guide"
            onClick={() => open("guide")}
          >
            <CircleHelp />
          </button>
          <button
            aria-label="Settings"
            data-label="Settings"
            onClick={() => open("settings")}
          >
            <Settings />
          </button>
        </nav>
      </aside>
      <div hidden={screen !== "portfolio"}>
        {(seen.portfolio || screen === "portfolio") && (
          <Portfolio
            onDirty={setDirty}
            key={draft.id}
            quotes={quotes}
            start={draft.rows}
          />
        )}
      </div>
      <div hidden={screen !== "research"}>
        {(seen.research || screen === "research") && <Research />}
      </div>
      {screen === "learn" ? (
        <Learning
          n={lesson}
          go={chooseLesson}
          done={p.completed}
          update={update}
        />
      ) : screen === "research" ||
        screen === "portfolio" ? null : selected.kind === "Index" &&
        ["strategy", "chain", "volatility"].includes(screen) ? (
        <main className="derivatives">
          <section className="panel center flex-1 flex-col gap-4 p-5 text-center">
            <h2>
              {selected.name} · {selected.symbol}
            </h2>
            <p>
              Index options are unavailable. Choose an equity or ETF for this
              workspace.
            </p>
            <div className="flex gap-2">
              <button className="outlined" onClick={() => select("AAPL")}>
                Use AAPL
              </button>
              <button className="outlined" onClick={() => select("SPY")}>
                Use SPY ETF
              </button>
              <button className="outlined" onClick={() => open("search")}>
                Search
              </button>
            </div>
          </section>
        </main>
      ) : screen === "strategy" ? (
        <Strategy
          key={selected.symbol}
          q={selected}
          t={starter}
          onPortfolio={(rows) => {
            if (
              dirty &&
              !window.confirm(
                "Replace unsaved portfolio changes with these legs?",
              )
            )
              return;
            setDirty(true);
            create({ rows, id: draft.id + 1 });
            navigate("portfolio");
          }}
          search={() => open("search")}
        />
      ) : screen === "volatility" ? (
        <Volatility
          key={selected.symbol + feed}
          q={selected}
          feed={feed}
          search={() => open("search")}
          changeFeed={changeFeed}
        />
      ) : screen === "chain" ? (
        <ChainPage
          key={selected.symbol + feed}
          q={selected}
          feed={feed}
          prior={ticket}
          search={() => open("search")}
          changeFeed={changeFeed}
          build={(t) => {
            seedStrategy(t);
            navigate("strategy");
          }}
          send={(t) => {
            transfer(t);
            navigate("lab");
          }}
        />
      ) : screen === "lab" ? (
        <PricingLab transfer={ticket} back={() => navigate("chain")} />
      ) : (
        <main>
          <div className="indices">
            {quotes
              .filter((q) => q.kind === "Index")
              .map((q) => (
                <IndexCard
                  key={q.symbol}
                  q={q}
                  select={select}
                  active={q.symbol === p.symbol}
                />
              ))}
          </div>
          <div className="dashboard">
            <Chart
              chain={() => navigate("chain")}
              q={selected}
              p={p}
              update={update}
              search={() => open("search")}
              star={() => toggle(p.symbol)}
            />
            <Watchlist
              quotes={p.watchlist.map(lookup)}
              active={p.symbol}
              select={select}
              toggle={toggle}
              add={() => open("add")}
            />
            <Sectors quotes={quotes} select={select} />
            <Movers quotes={quotes} select={select} />
          </div>
        </main>
      )}
      <footer>
        <button onClick={() => open("data")}>
          <span className="status-dot" />
          Local workspace
        </button>
        <span className="foot-note">
          {screen === "learn"
            ? "Illustrative inputs"
            : screen === "research"
              ? "Local research"
              : external
                ? "Alpaca · Modified quotes"
                : "Synthetic data"}
        </span>
        <span className="ml-auto flex gap-2 items-center">
          <Clock3 size={13} />
          {screen === "learn"
            ? "Learning Centre"
            : screen === "research"
              ? "Model experiment"
              : external
                ? "Indicative snapshot"
                : screen === "lab" && !ticket
                  ? "Model scenario"
                  : asOf}
        </span>
        <span className="foot-note">JBTick v1.0.0</span>
      </footer>
      {failed && (
        <button className="warning" onClick={() => update({})}>
          Preferences unsaved · Retry
        </button>
      )}
      {(modal === "search" || modal === "add") && (
        <Dialog
          close={close}
          title={modal === "add" ? "Manage watchlist" : "Find an instrument"}
        >
          <div className="find">
            <Search size={18} />
            <input
              aria-label="Search instruments"
              placeholder="Search by symbol or name"
              value={query}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && results[0]) action(results[0].symbol);
              }}
            />
          </div>
          <div className="results">
            {results.map((q) => (
              <button key={q.symbol} onClick={() => action(q.symbol)}>
                <Mark symbol={q.symbol} />
                <b>{q.symbol}</b>
                {q.name}
                <small>{q.kind}</small>
                {modal === "search" ? (
                  <ChevronRight size={16} />
                ) : p.watchlist.includes(q.symbol) ? (
                  <Check size={16} className="accent" />
                ) : (
                  <Plus size={16} />
                )}
              </button>
            ))}
            {!results.length && (
              <p className="center h-28">
                No matching instruments in the demo universe.
              </p>
            )}
          </div>
        </Dialog>
      )}
      {modal === "settings" && (
        <Dialog close={close} title="Workspace settings">
          <SettingsPanel close={close} p={p} update={update} />
        </Dialog>
      )}
      {modal === "data" && external && (
        <Dialog close={close} title="Alpaca data">
          <div className="body">
            <p>
              Spot is the last reported IEX trade, which covers one exchange.
              Alpaca modifies indicative option quotes and delays trades. Prices
              are snapshots and can be stale.
            </p>
            <p>
              IV and Greeks use a European approximation. Trade volume and open
              interest are unavailable from this endpoint. Refresh after 30
              seconds for a new snapshot.
            </p>
          </div>
        </Dialog>
      )}
      {modal === "data" && screen === "research" && (
        <Dialog title="Research inputs" close={close}>
          <div className="body">
            <p>
              Prices and hedging paths are model outputs. Quote studies use
              synthetic premiums or values you enter. JBTick cannot verify their
              source or freshness.
            </p>
            <p>
              Save a run to retain its inputs, output and engine versions
              locally. Download JSON to keep a separate copy.
            </p>
          </div>
        </Dialog>
      )}
      {modal === "data" &&
        !external &&
        screen !== "research" &&
        screen !== "learn" && (
          <Dialog close={close} title="Demo data">
            <div className="body">
              <strong>
                {market.source} · {market.quality} snapshot
              </strong>
              <p>
                {asOf} · {market.session}
              </p>
              <p>
                All prices, volumes and changes are generated examples. The
                session indicator refers to this fixed snapshot. There is no
                live feed or trading connection.
              </p>
              <p>
                Use the demo to explore the interface. These figures cannot be
                used as evidence of historical performance.
              </p>
            </div>
          </Dialog>
        )}
      {(modal === "guide" || (modal === "data" && screen === "learn")) && (
        <Help
          screen={screen}
          close={close}
          go={(n) => {
            chooseLesson(n);
            close();
            navigate("learn");
          }}
        />
      )}
    </>
  );
}

function App() {
  const [data, load] = useState<Workspace>();
  const [error, fail] = useState(false);
  useEffect(() => {
    request<Workspace>("workspace")
      .then(load)
      .catch(() => fail(true));
  }, []);
  if (!data)
    return (
      <div className="center flex-col h-screen gap-5">
        <img width="42" src="/mark.svg" alt="JBTick" />
        {error ? (
          <>
            <p>Couldn’t load the local workspace. Check the JBTick server.</p>
            <button className="outlined" onClick={() => location.reload()}>
              Retry
            </button>
          </>
        ) : (
          "Preparing market overview…"
        )}
      </div>
    );
  return <Terminal {...data} />;
}
createRoot(document.getElementById("root")!).render(<App />);
