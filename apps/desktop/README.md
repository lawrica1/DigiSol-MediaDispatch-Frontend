# DigiSol MediaDispatch for desktop

A small Tauri 2 app for Windows, macOS and Linux. It opens your organisation's MediaDispatch server in its own
window. All features, data and sign-in stay on the server: the desktop app stores only the server address.

What it adds over a browser tab:

- one window per computer. Starting the app again brings the open window forward.
- a tray icon (Open, Reload, Change server address, Quit). Closing the window keeps the app in the tray.
- `mediadispatch://open/<path>` links open the matching page, for example
  `mediadispatch://open/en/inbox/conversations?thread=42`. A link can only open a page on the configured server.
- links to other sites (platform help pages, payment pages, mail) open in the person's own browser.
- window size and position are remembered.

## First start

The app asks for the server address, for example `https://mediadispatch.digisolgroup.com`. Only `https://`
addresses are accepted, except `http://localhost` for local development. The address is saved in the app's
configuration folder (`settings.json`) and can be changed from the tray menu.

To ship installers that already know the address, set `MEDIADISPATCH_SERVER` when building:

```bash
MEDIADISPATCH_SERVER=https://mediadispatch.digisolgroup.com pnpm --filter @md/desktop build:linux
```

## Build

Needs Node 26, pnpm, Rust (stable) and, on Linux, `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`.

| Installer | Command | Where it can be built |
|---|---|---|
| Linux `.deb` and `.AppImage` | `pnpm --filter @md/desktop build:linux` | Linux |
| Windows `.exe` (NSIS, per-user, EN/FR) | `pnpm --filter @md/desktop build:windows-gnu` | Linux (needs `mingw-w64`, `nsis`) or Windows (`tauri build --bundles nsis`) |
| macOS `.dmg` (Apple silicon and Intel) | `pnpm --filter @md/desktop build:macos` | a Mac, or the `desktop` GitHub workflow |

Output goes to `src-tauri/target/<target>/release/bundle/`. The `desktop` workflow in `.github/workflows/`
builds all three on GitHub runners and can bake in the server address.

Tests: `pnpm --filter @md/desktop test` (setup page) and `cargo test` in `src-tauri` (address checks, link rules).

## Before a public release

- **Code signing.** Unsigned installers work, but Windows SmartScreen and macOS Gatekeeper warn people first.
  Windows needs a code signing certificate; macOS needs an Apple Developer ID and notarisation (the workflow
  reads the `APPLE_*` secrets).
- **Automatic updates** are not switched on. They need an update signing key pair (`tauri signer generate`) and
  a place to host the update file. Until then, people install a new version over the old one.
- Windows 10 machines without the WebView2 runtime get it installed by the installer (needs internet once).

## Security notes

- The server's pages get no access to the computer: the app's IPC is only available to the bundled setup page.
- Only the configured server's origin is loaded inside the window. Everything else goes to the system browser.
- The setup page refuses addresses with a user name or password in them.
