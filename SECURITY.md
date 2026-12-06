# Security and data handling

The workbench runs locally in browser memory, with no telemetry, login, remote AI calls or automatic persistence. Imports are parsed as data, rendered as text and validated before replacing the active dataset. Exports contain portfolio records and notes; handle them as private files. Spreadsheet-facing exports escape leading formula characters.

GitHub Pages distributes static application assets and a synthetic fixture. Use a local checkout for sensitive records. No actual broker or client data is included. Do not commit private input/output; `.gitignore` includes `private-data/`, `reports/` and `.env*` but cannot protect files you force-add or save elsewhere.

Fingerprints are not signatures or tamper-proof audit logs. The app has not undergone an independent security, accounting, accessibility or regulatory audit. Report security issues privately through GitHub private vulnerability reporting when enabled; do not post credentials or sensitive records in public issues.
