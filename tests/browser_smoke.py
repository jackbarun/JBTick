"""Optional end-to-end check against a temporary profile and compiled local UI."""

import os
import sys
from pathlib import Path
from shutil import which
from subprocess import Popen
from tempfile import TemporaryDirectory
from time import sleep
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = "http://127.0.0.1:18765"
BOOT = """
import os, pathlib, uvicorn
from backend.main import create_app, DemoProvider, Store
uvicorn.run(create_app(DemoProvider(), Store(pathlib.Path(os.environ['TEST_DB']))),
            host='127.0.0.1', port=18765, log_level='warning')
"""


def exercise(page):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(5000)
    page.goto(URL)
    find = page.locator
    press = page.keyboard.press

    def click(name):
        page.get_by_role("button", name=name, exact=True).first.click()

    def chart(symbol, period):
        expect(find(".plot svg")).to_have_attribute(
            "aria-label", f"{symbol} {period} synthetic price history"
        )

    chart("AAPL", "1M")
    for w, h in [
        (390, 844),
        (1024, 768),
        (1280, 720),
        (1366, 768),
        (1920, 1080),
        (1440, 900),
    ]:
        page.set_viewport_size({"width": w, "height": h})
        assert page.evaluate("document.body.scrollWidth <= innerWidth")
        if h >= 720 and w >= 1024:
            assert page.evaluate("document.body.scrollHeight <= innerHeight")
    for period in ["1D", "1W", "1M", "3M", "6M", "YTD", "1Y"]:
        click(period)
        chart("AAPL", period)
    find(".plot").hover()
    expect(find(".tip")).to_contain_text("Volume")
    click("Candlestick chart")
    click("Indicators")
    page.get_by_label("20-bar moving average").check()
    press("Escape")
    click("Expand chart")
    expect(find(".expanded")).to_contain_text("Synthetic demo data")
    press("Escape")
    find(".index-card").last.click()
    chart("VIX", "1Y")
    expect(find(".stats")).to_contain_text("—")
    find(".watch-row").nth(2).click()
    chart("NVDA", "1Y")
    press("Control+k")
    find(".find input").fill("zzz")
    expect(find(".results")).to_contain_text("No matching")
    find(".find input").fill("SPY")
    press("Enter")
    chart("SPY", "1Y")
    click("Add to watchlist")
    expect(find(".count")).to_have_text("9")
    click("Add symbols")
    find(".find input").fill("MSFT")
    find(".results button").first.click()
    press("Escape")
    click("Watchlist options")
    click("Highest price")
    expect(find(".watch-row").first).to_contain_text("NFLX")
    click("Settings")
    find(".initials").fill("db")
    with page.expect_response("**/api/preferences"):
        click("Save preferences")
    page.reload()
    chart("SPY", "1Y")
    expect(find(".avatar")).to_have_text("DB")
    expect(find(".count")).to_have_text("8")
    expect(find(".sma")).to_be_visible()
    expect(page.get_by_title("Candlestick chart")).to_have_attribute(
        "aria-pressed", "true"
    )
    click("Demo data")
    expect(find("dialog")).to_contain_text("synthetic")
    press("Escape")
    click("Options Chain")
    expect(find(".contract-detail")).to_contain_text("Implied volatility")
    expect(find(".contract-detail")).to_contain_text("21 days")
    click("18 Jul 2025")
    expect(find(".contract-detail")).to_contain_text("49 days")
    click("Greeks")
    expect(find("thead")).to_contain_text("Vega")
    click("Activity")
    find("thead").get_by_text("Volume").first.click()
    expect(find("thead")).to_contain_text("Volume ↓")
    click("Strike")
    find("select[aria-label='Strike range']").select_option("Above spot")
    click("Quotes")
    find("td.put button").first.click()
    expect(find(".side-label")).to_have_text("put")
    click("Open in Pricing Lab")
    expect(find(".origin")).to_contain_text("SPY")
    expect(find(".results-row")).to_contain_text("Theoretical put")
    find(".greek-row button").first.click()
    expect(find(".sensitivity svg")).to_have_attribute(
        "aria-label", "delta sensitivity to underlying price"
    )
    click("call")
    for label, v in [
        ("Underlying price", "100"),
        ("Strike price", "100"),
        ("Volatility", "20"),
        ("Days to expiry", "365"),
        ("Risk-free rate", "5"),
        ("Dividend yield", "0"),
        ("Target premium", "10.45058357"),
    ]:
        page.get_by_role("spinbutton", name=label, exact=True).fill(v)
    expect(find(".results-row")).to_contain_text("$10.4506")
    expect(find(".solver strong")).to_have_text("20.00%")
    click("Compare models")
    expect(find(".model-scores")).to_contain_text("$10.4506")
    click("Monte Carlo")
    expect(find(".convergence")).to_contain_text("Simulation")
    page.get_by_label("MC paths", exact=True).fill("20000")
    expect(find(".line-keys")).to_contain_text("20,000")
    click("Binomial tree")
    page.get_by_role("spinbutton", name="Volatility", exact=True).fill("0.01")
    expect(find(".model-compare")).to_contain_text("No usable points")
    page.get_by_role("spinbutton", name="Volatility", exact=True).fill("20")
    expect(find(".convergence")).to_contain_text("American")
    click("Heatmap")
    expect(find(".base-cell")).to_have_text("10.45")
    page.get_by_label("Sensitivity measure").select_option("gamma")
    page.get_by_label("Sensitivity axis").select_option("rate")
    expect(find(".base-cell")).to_have_text("0.0188")
    click("Pricing")
    click("Use IV")
    page.get_by_label("Days to expiry", exact=True).fill("0")
    expect(find(".solver")).to_contain_text("undefined at expiry")
    page.get_by_label("Strike price", exact=True).fill("-1")
    expect(find(".valuation")).to_contain_text("must be between")
    click("Reset")
    expect(find(".results-row")).to_contain_text("Theoretical put")
    find("nav").first.get_by_label("Options Chain").click()
    find("select[aria-label='Chain data source']").select_option("alpaca")
    expect(find("main")).to_contain_text("credentials are missing")
    click("Use synthetic demo")
    expect(find(".contract-detail")).to_be_visible()
    click("Start strategy with this leg")
    expect(find(".leg-row select")).to_have_count(1)
    page.get_by_label("Strategy template").select_option("Short call")
    expect(find(".strategy-right")).to_contain_text("Unlimited")
    click("Add leg")
    expect(find(".leg-row select")).to_have_count(2)
    page.get_by_label("Strategy template").select_option("Iron condor")
    expect(find(".leg-row select")).to_have_count(4)
    expect(find(".roots")).to_contain_text("/")
    page.get_by_label("Leg 1 quantity").fill("0")
    expect(find(".strategy-right")).to_contain_text("non-zero")
    click("Reset")
    expect(find(".strategy-risk")).to_be_visible()
    click("Volatility")
    expect(find(".mesh")).to_be_visible()
    poly = find(".mesh polygon").first
    before = poly.get_attribute("points")
    box = find(".mesh").bounding_box()
    x, y = box["x"] + 40, box["y"] + 70
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 80, y + 25, steps=6)
    page.mouse.up()
    assert poly.get_attribute("points") != before
    page.get_by_label("Smile expiration").select_option("2")
    expect(find(".vol-right")).to_contain_text("18 Jul 2025")
    page.get_by_label("Realised window").select_option("60")
    find(".vol-scores button").click()
    expect(find(".vol-page")).to_contain_text("OTM puts")
    click("Market Overview")
    chart("SPY", "1Y")
    click("Losers")
    expect(find(".mover").first).to_contain_text("XOM")
    click("Day change")
    click("Alphabetical")
    find(".tiles button").first.click()
    chart("XLC", "1Y")
    click("Watchlist options")
    click("Edit watchlist")
    for _ in range(8):
        find(".watch-row").first.click()
    expect(find(".watch-rows")).to_contain_text("empty")
    page.route("**/api/history/*", lambda route: route.abort(), times=1)
    click("1W")
    click("Chart unavailable · Retry")
    chart("XLC", "1W")
    snapshot = page.request.get(URL + "/api/workspace").json()
    prefs = snapshot["preferences"]
    prefs["watchlist"] = [q["symbol"] for q in snapshot["market"]["instruments"]]
    assert page.request.put(URL + "/api/preferences", data=prefs).ok
    page.reload()
    expect(find(".count")).to_have_text("35")
    assert find(".watch-rows").evaluate("el => el.scrollHeight > el.clientHeight")
    assert page.evaluate("document.body.scrollHeight <= innerHeight")
    click("Portfolio Risk")
    expect(find(".stress-grid button")).to_have_count(49)
    expect(find(".ledger tbody tr")).to_have_count(5)
    click("Greeks")
    expect(find(".ledger")).to_contain_text("gamma")
    click("Exposure")
    click("Flat")
    expect(find(".risk-scores strong").last).to_have_text("$0.00")
    expect(find(".net-row")).to_be_visible()
    page.get_by_label("Stress target").select_option("AAPL")
    page.get_by_role("slider", name="Days elapsed").fill("2")
    expect(find(".risk-matrix h2 + small")).to_contain_text("Day 2")
    find(".stress-grid button").first.click()
    expect(page.get_by_role("slider", name="Spot move")).to_have_value("-20")
    click("Positions")
    click("Add position")
    page.get_by_label("Entry $ per share").fill("4.52")
    page.get_by_label("Signed contracts").fill("-2")
    click("Apply position")
    expect(find(".ledger tbody tr")).to_have_count(6)
    expect(find(".ledger tbody tr").last).to_contain_text("4.52")
    click("Edit position 6")
    page.get_by_label("Days to expiry").fill("20")
    click("Apply position")
    expect(find(".ledger tbody tr").last).to_contain_text("20d")
    click("Save")
    page.get_by_role("dialog").get_by_label("Name").fill("Practice book")
    click("Save locally")
    expect(find(".workspace-bar h2")).to_have_text("Practice book")
    click("New")
    expect(find(".risk-page")).to_contain_text("Start a hypothetical")
    click("Research Lab")
    expect(find(".daily")).to_contain_text("0.444")
    page.get_by_label("Strike $", exact=True).first.fill("1000")
    click("Run experiment")
    expect(find(".study-output .model-scores")).to_contain_text("Unreliable")
    expect(find(".research-page")).to_contain_text("Fewer than 30")
    page.get_by_label("Strike $", exact=True).first.fill("100")
    click("Run experiment")
    expect(find(".daily")).to_contain_text("0.444")
    click("Every 10")
    expect(find(".research-page .line-keys")).to_contain_text("Every 10")
    click("Cost & risk")
    expect(find(".research-page .line-keys")).to_contain_text("Mean cost")
    page.get_by_label("Cost (bps)").fill("25")
    expect(page.get_by_role("button", name="Save experiment")).to_be_disabled()
    expect(page.get_by_role("button", name="PDF report")).to_be_disabled()
    click("Run experiment")
    expect(find(".study-output .model-scores")).to_contain_text("Every 3 sessions")
    click("Save experiment")
    page.get_by_role("dialog").get_by_label("Name").fill("High costs")
    click("Save locally")
    expect(find(".study-output")).to_contain_text("Saved · High costs")
    with page.expect_download() as downloaded:
        click("JSON")
    assert '"cost_bps": 25' in downloaded.value.path().read_text()
    click("Model comparison")
    expect(find(".research-page .trace:visible")).to_have_count(2)
    find(".study-output:visible").get_by_role("button", name="Volatility").click()
    expect(find(".study-output:visible")).to_contain_text("Volatility sensitivity")
    click("Quote errors")
    expect(find(".study-output:visible")).to_contain_text("11 / 11")
    page.get_by_label("Strike, premium").fill("215, 5.1\n220, 300")
    page.get_by_label("Source and timestamp").fill("Generated test, day 1")
    click("Run experiment")
    expect(find(".study-output:visible")).to_contain_text("1 / 2")
    expect(find(".study-output:visible")).to_contain_text("no-arbitrage")
    click("Portfolio Risk")
    click("Open")
    find(".file-row b").get_by_text("Practice book").click()
    expect(find(".ledger tbody tr")).to_have_count(6)
    page.reload()
    click("Research Lab")
    click("Open")
    find(".file-row b").get_by_text("High costs").click()
    expect(page.get_by_label("Cost (bps)")).to_have_value("25")
    with page.expect_download() as pdf:
        click("PDF report")
    assert pdf.value.path().read_bytes().startswith(b"%PDF-")
    click("Run experiment")
    expect(find(".daily")).to_contain_text("0.908")
    click("Strategy Builder")
    page.get_by_label("Strategy template").select_option("Iron condor")
    click("Open as portfolio")
    expect(find(".ledger tbody tr")).to_have_count(4)
    expect(find(".workspace-bar")).to_contain_text("Strategy draft")
    click("Explain Portfolio Risk")
    click("Delta")
    expect(find("dialog .equation")).to_contain_text("spot")
    click("Open lesson in Learning Centre")
    expect(find(".lesson-title")).to_contain_text("$1 move")
    click("Call options")
    expect(find(".lesson-slider")).to_contain_text("$10.00")
    page.get_by_role("slider", name="Expiry price $").fill("35")
    expect(find(".lesson-slider")).to_contain_text("$0.00")
    click("Reset")
    click("Advanced")
    expect(find(".note-copy")).to_contain_text("financing")
    find(".answers button").first.click()
    expect(find(".feedback")).to_contain_text("Try again")
    with page.expect_response("**/api/preferences"):
        find(".answers button").last.click()
    expect(find(".progress-heading")).to_contain_text("1 of 15")
    page.reload()
    click("Learning Centre")
    expect(find(".lesson-title")).to_contain_text("put valuable")
    expect(find(".progress-heading")).to_contain_text("1 of 15")
    for w, h in [(390, 844), (1280, 720), (1440, 900)]:
        page.set_viewport_size({"width": w, "height": h})
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if w >= 1280:
            assert page.evaluate("document.documentElement.scrollHeight <= innerHeight")
            assert find(".chapters").evaluate("e => e.scrollHeight <= e.clientHeight")
    for i in range(15):
        find(".chapters button").nth(i).click()
        expect(find(".example-chart .trace svg")).to_be_visible()
        expect(find(".answers button")).to_have_count(3)
    assert not errors, errors


if __name__ == "__main__":
    assert (ROOT / "frontend/dist/index.html").is_file(), "Build frontend first"
    python = ROOT / (
        ".venv/Scripts/python.exe" if os.name == "nt" else ".venv/bin/python"
    )
    with TemporaryDirectory() as temp:
        server = Popen(
            [python if python.exists() else sys.executable, "-c", BOOT],
            cwd=ROOT,
            env=dict(
                os.environ,
                TEST_DB=str(Path(temp) / "test.db"),
                APCA_API_KEY_ID="",
                APCA_API_SECRET_KEY="",
            ),
        )
        try:
            for _ in range(80):
                if server.poll() is not None:
                    raise RuntimeError("Test server failed to start")
                try:
                    with urlopen(URL, timeout=1):
                        break
                except OSError:
                    sleep(0.1)
            with sync_playwright() as pw:
                browser = pw.chromium.launch(executable_path=which("chromium"))
                exercise(browser.new_page())
                browser.close()
                print("Browser checks passed")
        finally:
            server.terminate()
            server.wait()
