# Kilonova Demo

Session-only live demo for [kyroli/kyroli.github.io](https://github.com/kyroli/kyroli.github.io), published via GitHub Pages at <https://kyroli.github.io/kilonova-demo/>.

## How It Works

- Loads [`shim.js`](./shim.js) first to isolate storage to `sessionStorage`, block cross-tab `storage` events, preload sample bookmarks, and intercept `https://api.github.com/repos/` requests locally in the browser tab.
- Fetches the same-origin main site entry (`https://kyroli.github.io/`) at runtime in [`index.html`](./index.html) and loads its built stylesheets and module scripts directly, keeping the demo synchronized with the main site without rebuilding.
