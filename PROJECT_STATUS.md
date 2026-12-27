# Project status

**JBTick 1.0.0 · Public release snapshot**

- All six planned milestones implemented. Eight workspaces cover synthetic markets, chains, pricing and Greeks, strategies, volatility, portfolios, reproducible research and 15 lessons. Research Lab exports JSON and branded PDFs. See README.md, docs/INTERVIEW.md and docs/CASE_STUDY.md.
- TypeScript build, Ruff, 43 backend tests on Linux and Windows Python under Wine, Chromium workflows, visual inspection and the offline installation check passed. Regenerated all 72 study rows without differences. See docs/VALIDATION.md for scope and outstanding checks.
- The default snapshot is synthetic as of 30 May 2025. Optional Alpaca access uses IEX and indicative options. Authenticated access and native Windows 11 browser startup remain unverified. No live portfolio marks, external realised history, index options, historical backtest or trading.
- Keep ZIPs, checksums, personal exports, credentials and SQLite data out of Git. Preserve the data folder when upgrading. The public snapshot excludes local development history. No project-wide licence has been selected. Review rights and obtain owner approval for future releases. Future work is in ROADMAP.md.
