# Working on JBTick

Read PROJECT_STATUS.md first and consult ROADMAP.md, DECISIONS.md and docs/DATA.md as needed. Keep these and README.md current. Work autonomously within the approved milestone. Run, test, visually inspect, fix significant problems, update docs and commit locally before reporting limitations and pausing for approval between milestones. No public push, purchases, unrelated system changes, cryptocurrency or order entry.

Prioritise financial accuracy and accessible explanations for a first-year economics student. Never present generated or indicative data as market observations. Preserve provider, as-of, quality and units. Explicitly handle missing data and invalid parameters. Keep provider code, pure financial logic, storage and views separate. Test financial invariants as each model lands.

Maintain the single-screen desktop design and one-click Windows path. Use targeted tests in development and a comprehensive suite at release. Avoid new dependencies without a clear benefit. Keep credentials, local data, caches and built bundles out of Git.

For research changes, retain versioned inputs, seeds and data labels. Rebuild docs/hedge-results.csv with the study script if its methodology changes and reconcile the case study. Use disposable databases for automated checks.

Keep lesson IDs stable across versions. Update the numerical examples and course copy together. Check saved and current PDF exports, including page breaks and exclusions. Only commit demonstration assets generated from synthetic inputs.

Follow docs/VALIDATION.md for release checks. Keep app, UI, package and lock versions consistent. Review the Windows archive allowlist when adding documentation. Run the packaged installation check and keep checksums and ZIPs outside version control. Distinguish native Windows testing from Wine and authenticated data from mock responses.
