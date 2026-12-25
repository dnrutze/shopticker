# CLAUDE.md — shopping-list

## Project
- SPEC.md is the source of truth; NOTES.md is my log. Do not change either unless I ask.

## Running and testing
- Desktop: `python3 -m http.server 8000 --bind 127.0.0.1`, then http://localhost:8000 in Firefox.
- Automated tests (Playwright, dev tool only; starts its own server on 127.0.0.1:8002): `npx playwright test`
- Never change or delete a committed test without asking me first.
- After each step, give numbered checks for what the tests do not cover; every check that involves a number states the expected value.

## Hard constraints
- Files: index.html, manifest.json, icon PNGs, and sw.js (last step only). Plain HTML, CSS and JavaScript; no libraries, no build tools.
- Development-only files (not part of the app, never loaded by it): package.json, package-lock.json, playwright.config.js and tests/.
- All paths relative (./...): the app is served from /shopping-list/ on GitHub Pages.
- localStorage only inside try/catch, key ShopTicker.
- Tunable values in one settings block at the top of the script (max quantity 5000, confirm time 5 s, max 3 saved lists, list name max 20 characters).

## Working style
- One plan step at a time. After each step: stop, give the checks, wait for "next". I run Git myself.
- List every decision that is not in SPEC.md and ask for approval before implementing it.
- Ask clarifying questions if a major design change is required 
