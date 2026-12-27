"""Local vector research notes. Render a trusted engine record without changing it."""

from datetime import UTC, datetime
from io import BytesIO
from pathlib import Path
from textwrap import wrap

import reportlab
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

for face, filename in [("Body", "Vera.ttf"), ("Strong", "VeraBd.ttf")]:
    pdfmetrics.registerFont(
        TTFont(face, str(Path(reportlab.__file__).parent / "fonts" / filename))
    )

INK = "#141C26"
GREY = "#4C5C6D"
PALE = "#F0F4F7"
RULE = "#D6DEE5"
ORANGE = "#FF972D"
RUST = "#AE4908"
BLUE = "#206692"
W, H = A4
L, R = 41, W - 41
WIDTH = R - L


def number(x, places=3):
    if x is None:
        return "n/a"
    if abs(x) >= 1e5 or 0 < abs(x) < 0.5 * 10**-places:
        return f"{x:.2e}"
    return f"{x:,.{places}f}"


def cash(x):
    return "n/a" if x is None else ("-$" if x < 0 else "$") + number(abs(x))


def clean(text):
    # Preserve unsupported glyphs as explicit code points, never blank boxes.
    chars = pdfmetrics.getFont("Body").face.charWidths
    return "".join(
        c if ord(c) in chars else f"[U+{ord(c):04X}]" for c in " ".join(text.split())
    )


class Note:
    def __init__(self, record):
        p = record["payload"]
        self.s, self.d = p["inputs"], p["result"]
        self.out = BytesIO()
        self.c = Canvas(self.out, pagesize=A4, pageCompression=1)
        self.c.setAuthor("JBTick Research Lab")
        self.when = datetime.now(UTC).strftime("%d %b %Y  %H:%M UTC")
        self.tag = f"JBTick {p['version']}   /   NumPy {p['numpy']}"
        self.saved = "Current run"
        if "updated" in record:
            self.saved = "Saved " + datetime.fromisoformat(
                record["updated"]
            ).astimezone(UTC).strftime("%d %b %Y  %H:%M UTC")
        self.name = clean(record.get("name", ""))
        self.page = 0

    def box(self, x, y, w, h, color):
        self.c.setFillColor(HexColor(color))
        self.c.rect(x, H - y - h, w, h, stroke=0, fill=1)

    def text(self, x, y, t, size=10, color=INK, b=False, align="left", width=None):
        t = str(t)
        face = "Strong" if b else "Body"
        if width:
            size = min(
                size, width * size / max(1, pdfmetrics.stringWidth(t, face, size))
            )
        self.c.setFillColor(HexColor(color))
        self.c.setFont(face, size)
        {
            "left": self.c.drawString,
            "right": self.c.drawRightString,
            "centre": self.c.drawCentredString,
        }[align](x, H - y, t)

    def para(self, y, t, size=10.5, color=GREY):
        lines = wrap(t, 90)
        while lines:
            line = lines.pop(0)
            while pdfmetrics.stringWidth(line, "Body", size) > WIDTH:
                if " " in line:
                    line, part = line.rsplit(" ", 1)
                else:
                    line, part = line[:-10], line[-10:]
                if lines:
                    lines[0] = part + " " + lines[0]
                else:
                    lines.append(part)
            self.text(L, y, line, size, color)
            y += size * 1.52
        return y

    def begin(self, label, title):
        self.page += 1
        self.box(0, 0, W, 63, INK)
        for j in range(3):
            x = L + j * 8
            path = self.c.beginPath()
            path.moveTo(x, H - 43)
            path.lineTo(x + 6, H - 37)
            path.lineTo(x + 6, H - 30 + j * 5)
            path.lineTo(x, H - 36 + j * 5)
            path.close()
            self.c.setFillColor(HexColor(ORANGE))
            self.c.drawPath(path, fill=1, stroke=0)
        self.text(L + 31, 39, "JBTick", 19, "#FFFFFF", True)
        self.text(
            R, 37, "DERIVATIVES    /    RESEARCH LAB", 9, "#FFFFFF", True, "right"
        )
        self.box(L, 92, 19, 3, ORANGE)
        self.text(L + 27, 97, label, 9, RUST, True)
        self.text(L, 134, title, 25, INK, True, width=WIDTH)
        if self.name:
            self.text(R, 97, self.name, 9, GREY, False, "right", 295)
        self.box(L, 789, WIDTH, 0.8, RULE)
        self.text(L, 809, "Generated " + self.when, 8, GREY)
        self.text(R - 43, 809, self.tag, 8, GREY, False, "right")
        self.text(R, 810, f"{self.page:02}", 11, INK, True, "right")

    def scores(self, items):
        w = WIDTH / 3
        self.box(L, 207, WIDTH, 72, PALE)
        for i, (title, value) in enumerate(items):
            x = L + i * w
            if i:
                self.box(x, 219, 1, 48, RULE)
            self.text(x + 13, 229, title, 9, GREY, True, width=w - 22)
            self.text(x + 13, 261, value, 18, INK if i else RUST, True, width=w - 24)

    def chart(self, title, keys, labels, lines):
        self.text(L, 319, title, 14, INK, True)
        colors = [RUST, BLUE]
        x = L
        for key, color in zip(keys, colors):
            self.box(x, 337, 12, 3, color)
            self.text(x + 18, 342, key, 9, GREY)
            x += max(154, pdfmetrics.stringWidth(key, "Body", 9) + 36)
        values = [v for series in lines for v in series if v is not None]
        if not values:
            self.text(
                L,
                424,
                "No usable estimates. See the diagnostics on the next page.",
                11,
                GREY,
            )
            return
        bottom, top = min(values), max(values)
        if self.s["mode"] != "models":
            bottom, top = min(bottom, 0), max(top, 0)
        if bottom == top:
            pad = max(0.01, abs(top) * 0.02)
            bottom -= pad
            top += pad
        start, end = L + 68, R - 26
        n = len(labels)

        def px(i):
            return start + (end - start) * (i / (n - 1) if n > 1 else 0.5)

        def py(v):
            return 509 - 140 * (v - bottom) / (top - bottom)

        for i in range(5):
            v = bottom + (top - bottom) * i / 4
            self.box(start, py(v), end - start, 0.6, RULE)
            self.text(start - 9, py(v) + 3, number(v), 8.5, GREY, False, "right", 56)
        for i in sorted(
            {round(j * (n - 1) / min(6, max(1, n - 1))) for j in range(min(7, n))}
        ):
            self.text(px(i), 530, labels[i], 8.5, GREY, False, "centre", 56)
        for series, color in zip(lines, colors):
            self.c.setStrokeColor(HexColor(color))
            self.c.setFillColor(HexColor(color))
            self.c.setLineWidth(1.75)
            for i, v in enumerate(series):
                if v is None:
                    continue
                if i and series[i - 1] is not None:
                    self.c.line(px(i - 1), H - py(series[i - 1]), px(i), H - py(v))
                self.c.circle(
                    px(i), H - py(v), 2.6 if n <= 20 else 1.65, stroke=0, fill=1
                )

    def finding(self, summary, source):
        self.box(L, 557, WIDTH, 1, RULE)
        self.text(L, 587, "Reading the result", 14, INK, True)
        self.para(610, summary, 10.7, INK)
        self.text(L, 700, "DATA AND PROVENANCE", 8.5, RUST, True)
        y = self.para(720, source, 9.2)
        if y > 771:
            raise ValueError(
                "Source label is too long for the PDF. Shorten it and retry."
            )
        self.text(
            L,
            y + 4,
            self.saved + "   /   USD per share   /   Educational analysis",
            8.5,
            GREY,
        )
        self.c.showPage()

    def details(self, cols, rows, params, method, limits):
        for start in range(0, max(1, len(rows)), 12):
            self.begin(
                "METHOD AND EVIDENCE",
                "Results and assumptions" if not start else "Quote results continued",
            )
            self.para(161, params, 9.8)
            w = WIDTH / len(cols)
            y = 210
            for i, row in enumerate([cols, *rows[start : start + 12]]):
                self.box(
                    L, y, WIDTH, 21, INK if not i else PALE if i % 2 else "#FFFFFF"
                )
                for j, v in enumerate(row):
                    self.text(
                        L + w * (j + 1) - 7,
                        y + 14,
                        v,
                        8.5,
                        "#FFFFFF" if not i else INK,
                        not i,
                        "right",
                        w - 12,
                    )
                y += 21
            y += 29
            self.text(L, y, "Method", 13, INK, True)
            y = self.para(y + 21, method, 9.8) + 18
            self.text(L, y, "Limits", 13, INK, True)
            y = self.para(y + 21, limits, 9.8)
            if y > 782:
                raise ValueError("Report exceeds the printable area.")
            self.c.showPage()

    def hedge(self):
        s, d = self.s, self.d
        rows = d["rows"]
        best = min(rows, key=lambda r: r["rmse"])
        daily = rows[0]

        def name(r):
            return (
                "Static"
                if r["interval"] == s["sessions"]
                else "Daily"
                if r["interval"] == 1
                else f"Every {r['interval']}"
            )

        self.begin("01    /    SIMULATED HEDGING", "How often should a seller hedge?")
        self.para(
            162,
            f"Compare the terminal profit or loss (P&L) of a short European {s['side']} across {len(rows)} hedge schedules on the same {s['paths']:,} simulated stock paths. Each stock trade costs {s['cost_bps']:g} basis points.",
        )
        tie = sum(r["rmse"] == best["rmse"] for r in rows) > 1
        self.scores(
            [
                (
                    "Lowest RMSE",
                    "Unreliable" if d.get("warning") else "Tie" if tie else name(best),
                ),
                ("Daily net P&L SD", cash(daily["sd"])),
                ("Daily mean cost", cash(daily["cost"])),
            ]
        )
        self.chart(
            "Risk and cost by schedule",
            ["Net P&L standard deviation ($)", "Mean trading cost ($)"],
            [name(r) for r in rows],
            [[r[k] for r in rows] for k in ["sd", "cost"]],
        )
        msg = (
            f"The smallest root mean squared error (RMSE) was {cash(best['rmse'])} per share. "
            + ("Several schedules tied. " if tie else "")
        )
        self.finding(
            (d.get("warning") or msg)
            + " "
            + f"Daily hedging had a mean net P&L of {cash(daily['net'])}, compared with {cash(rows[-1]['net'])} for a static hedge. Standard deviation (SD) measures dispersion around the mean. RMSE also penalises a persistent shortfall from zero.",
            f"JBTick simulation using NumPy PCG64, seed {s['seed']}. Intervals count trading sessions. Static means holding the opening hedge until expiry. No historical prices were used.",
        )
        self.details(
            [
                "Sessions",
                "Avg gross",
                "Avg cost",
                "Avg net",
                "Net SD",
                "RMSE",
                "5th pct",
                "95th pct",
            ],
            [
                [
                    name(r),
                    *[
                        number(r[k])
                        for k in ("gross", "cost", "net", "sd", "rmse", "p05", "p95")
                    ],
                ]
                for r in rows
            ],
            self.inputs()
            + f"  /  {s['sessions']} sessions  /  Path volatility {s['realised']:.4%}  /  No dividends. Opening premium {cash(d['premium'])}, opening delta {number(d['initial_delta'], 4)}.",
            "Simulate risk-neutral geometric Brownian motion with 252 sessions per year. Sell the option at its Black-Scholes-Merton value. Hold its long delta in shares, updating at each scheduled close. Accrue cash at the risk-free rate, unwind the shares at expiry and settle the option. Charge the stated fraction of absolute stock turnover at entry, each adjustment and exit. Carry fees to expiry. The table reports means, sample SD, RMSE about zero and net P&L percentiles.",
            "Fractional shares, constant volatility and equal borrowing and lending rates simplify execution. Jumps, dividends, liquidity constraints and changing spreads can materially alter the ranking. A finite simulation cannot establish an optimal trading policy.",
        )

    def models(self):
        s, d = self.s, self.d
        mc, tree = d["simulation"], d["tree"]
        m = mc[-1] if mc else {}
        t = tree[-1] if tree else {}
        self.begin("02    /    MODEL COMPARISON", "How close are the price estimates?")
        self.para(
            162,
            f"Compare the Black-Scholes-Merton (BSM) price of a European {s['side']} with a binomial tree and Monte Carlo estimates. Use the American tree to isolate the effect of early exercise.",
        )
        self.scores(
            [
                ("European BSM", cash(d["benchmark"])),
                ("European tree", cash(t.get("european"))),
                ("Monte Carlo", cash(m.get("price"))),
            ]
        )
        self.chart(
            "European value as the sample grows",
            ["Simulation ($)", "BSM reference ($)"],
            [f"{r['n']:,}" for r in mc],
            [[r["price"] for r in mc], [d["benchmark"]] * len(mc)] if mc else [[], []],
        )
        msg = ""
        if mc:
            msg += f"At {s['paths']:,} paths the estimate differs from BSM by {cash(m['price'] - d['benchmark'])}. "
            if m["low"] is not None:
                msg += f"The approximate 95% interval is {cash(m['low'])} to {cash(m['high'])}. "
        if tree:
            msg += f"The American tree price is {cash(t['american'])}. Early exercise adds {cash(t['american'] - t['european'])} versus the same European tree. "
        self.finding(
            msg + " ".join(filter(None, [d["tree_issue"], d["mc_issue"]])),
            f"Model assumptions only. Horizontal axis shows cumulative simulated path counts. NumPy PCG64 seed {s['seed']}. All estimates are discounted to the valuation date.",
        )
        rows = []
        for i in range(max(len(tree), len(mc), 1)):
            a = tree[i] if i < len(tree) else {}
            b = mc[i] if i < len(mc) else {}
            rows.append(
                [
                    a.get("n", "n/a"),
                    number(a.get("european")),
                    number(a.get("american")),
                    b.get("n", "n/a"),
                    number(b.get("price")),
                    number(b.get("low")),
                    number(b.get("high")),
                ]
            )
        self.details(
            [
                "Steps",
                "European",
                "American",
                "Paths",
                "Estimate",
                "95% low",
                "95% high",
            ],
            rows,
            self.inputs() + f"  /  {s['steps']} tree steps  /  {s['paths']:,} paths.",
            "The Cox-Ross-Rubinstein tree discounts up and down values at each step. The American holder can also exercise at a node. Monte Carlo averages discounted European payoffs over nested sample sizes. The two convergence series have independent grids. The interval uses the sample standard error times 1.96.",
            "Inputs assume constant carry and lognormal returns. The interval describes sampling error only. Adjacent estimates reuse draws. Early exercise, discrete dividends and jumps can make actual prices differ. Unavailable estimates or intervals are marked n/a.",
        )

    def quotes(self):
        s, d = self.s, self.d
        rows = d["rows"]
        origin = (
            "Synthetic" if s["origin"] == "synthetic" else "User-entered, unverified"
        )
        self.begin("03    /    QUOTE DIAGNOSTICS", "Where does the model miss?")
        self.para(
            162,
            f"Compare European {s['side']} values at one assumed volatility with {len(rows)} supplied premiums. Positive errors mean the model price exceeds the input premium.",
        )
        self.scores(
            [
                ("Usable premiums", f"{d['count']} of {len(rows)}"),
                ("Mean error", cash(d["bias"])),
                ("RMSE", cash(d["rmse"])),
            ]
        )
        self.chart(
            "Pricing error by strike",
            ["BSM less premium ($)"],
            [number(r["strike"], 2) for r in rows],
            [[r["error"] for r in rows]],
        )
        usable = [r for r in rows if r["iv"] is not None]
        msg = "No premiums passed the implied volatility checks. Review the source and assumptions."
        if usable:
            worst = max(usable, key=lambda r: abs(r["error"]))
            msg = f"The mean absolute error is {cash(d['mae'])}. The largest absolute gap occurs at strike {cash(worst['strike'])}, with signed error {cash(worst['error'])}. Differences may reflect volatility skew, exercise rights or stale inputs. An error alone does not establish a trading opportunity."
        self.finding(
            msg,
            origin
            + "  /  "
            + clean(s["source"])
            + ". The horizontal axis lists strikes in ascending order at equal spacing.",
        )

        def status(r):
            if r["iv"] is not None:
                return "Included"
            if "500%" in r["issue"]:
                return "IV > 500%"
            return "Outside bounds" if "Outside" in r["issue"] else "At bound"

        self.details(
            ["Strike", "Premium", "BSM", "Error", "Implied vol", "Screen"],
            [
                [
                    number(r["strike"]),
                    number(r["premium"]),
                    number(r["price"]),
                    number(r["error"]),
                    f"{r['iv']:.2%}" if r["iv"] is not None else "n/a",
                    status(r),
                ]
                for r in rows
            ],
            self.inputs(),
            "Compute Black-Scholes-Merton (BSM) value minus premium. Invert each premium by bisection. Omit rows with no reliable positive implied volatility up to 500%. Average errors with equal weights. RMSE is the square root of mean squared error.",
            "The screen can bias the sample. Check quote timing, dividend assumptions, liquidity and exercise style separately. The source label does not verify the premiums.",
        )

    def inputs(self):
        s = self.s
        msg = f"Spot {cash(s['spot'])}  /  Model volatility {s['volatility']:.4%}  /  Annual rate {s['rate']:.4%}"
        if "strike" in s:
            msg += f"  /  Strike {cash(s['strike'])}"
        if "days" in s:
            msg += f"  /  {s['days']:g} calendar days  /  Dividend yield {s['dividend']:.4%}"
        return msg

    def render(self):
        mode = self.s["mode"]
        self.c.setTitle("JBTick Research  /  " + mode.title())
        {"hedge": self.hedge, "quotes": self.quotes, "models": self.models}[mode]()
        self.c.save()
        return self.out.getvalue()
