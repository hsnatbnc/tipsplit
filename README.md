# Tipsplit

Split the bill and tip in seconds.

**Live app:** https://hsnatbnc.github.io/tipsplit/

![screenshot](screenshot.png)

Tipsplit is a small calculator for the end of a meal, laid out like a printed receipt. Enter the bill, tap a tip, set how many people are at the table, and it shows what each person pays.

## Features

- Large bill input that opens the numeric keypad (`inputmode="decimal"`); accepts both `12.50` and `12,50`
- Tip chips for 0, 10, 12.5, 15, 18, 20 and 25 %, plus a custom percentage
- People stepper (1–50)
- Results: tip amount, total, tip per person, and the per-person amount in large type
- Rounding: exact, or round each share up to the nearest 1 / 0.50 / 0.10 (100 / 10 / 1 for whole-unit currencies like JPY). Shows what is actually collected and the effective tip %
- Tax or service charge %, with the tip calculated before or after tax
- Uneven split: name each person and give them a number of shares or a fixed amount. Whatever is left is split among everyone else by their shares
- 38 currencies. The default is picked from your browser language, and amounts are formatted with `Intl.NumberFormat`
- Share summary (Web Share API) or copy it to the clipboard as plain text
- Remembers your last tip %, currency and rounding. Reset clears the bill and keeps those preferences
- Prefill with a link: `?bill=84.60&tip=18&people=4&tax=8&cur=EUR`
- Light and dark themes, works fully offline, installable

## Install on your phone

- **iPhone / iPad (Safari):** open the link, tap **Share**, then **Add to Home Screen**.
- **Android (Chrome):** open the link, tap the **⋮ menu**, then **Install app** (or **Add to Home screen**).

## Privacy

No accounts, no tracking, data stays on your device. The app makes no network requests after it loads. Preferences are kept in your browser's `localStorage`.

## Run locally

```sh
python3 -m http.server
```

Then open http://localhost:8000/.

## Tech notes

- Plain HTML, CSS and vanilla JavaScript. No build step, no dependencies, no external fonts or CDNs.
- `sw.js` precaches every file and serves cache-first, so the app works offline after the first visit. Bump `CACHE` in `sw.js` when you change files.
- All paths are relative (`./`), so it runs from any sub-path, such as GitHub Pages.
- The receipt look is CSS only: a zigzag `mask` for the torn edges, an SVG `feTurbulence` grain, dotted leaders and a gradient barcode.
- `localStorage` access is wrapped in `try/catch`. The app still works when storage is blocked.

## License

MIT. See [LICENSE](LICENSE).
