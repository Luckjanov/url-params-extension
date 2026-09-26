# URL Params — Chrome Extension

Chrome extension (Manifest V3) for working with URL query parameters.

## Structure

```
manifest.json                   Extension manifest
src/popup/                      Toolbar popup (HTML/CSS/JS)
src/popup/favorites.js          Saved favorite params (chrome.storage.sync)
src/background/                 Background service worker
_locales/<lang>/messages.json   UI strings (en = default, ru)
icons/                          Extension icons (16, 32, 48, 128 px)
```

## Install

1. Download `url-params-<version>.zip` from the [latest release](https://github.com/Luckjanov/url-params-extension/releases/latest) and unzip it
2. Open `chrome://extensions`
3. Enable **Developer mode**
4. Click **Load unpacked** and select the unzipped folder (or this repository folder, when developing)
5. Pin the extension via the puzzle-piece icon to show it on the toolbar

To update, download the new zip, replace the folder contents and click the reload icon on the extension card.

## Build and release

`scripts/build.sh` packages the extension into `dist/url-params-<version>.zip` (version is taken from `manifest.json`).

Every push to `main` runs the [Build workflow](.github/workflows/build.yml), which builds the zip and attaches it to the run
as an artifact. If the `version` in `manifest.json` has not been released yet, the workflow also creates a GitHub release
`v<version>` with the zip and notes generated from the commits since the previous release.
To publish a new release, bump `version` in `manifest.json` and push to `main`.

## Usage

- Open the popup with the toolbar button or **Alt+Shift+P** (**⌥⇧P** on Mac). Change the shortcut at `chrome://extensions/shortcuts`.
- Edits, additions and removals are collected as a draft and applied in one navigation with **Apply**, **Enter** in a field, or **⌘/Ctrl+Enter**. **Discard** drops them. Closing the popup also drops unapplied changes.

## Translations

The UI language follows Chrome's display language; English is used for anything else.
To add a language, create `_locales/<lang>/messages.json` with the same keys as `en`.
Counts use plural keys named by `Intl.PluralRules` categories (`params_one`, `params_few`, `params_many`, `params_other`); English only needs `_one` and `_other`.
To preview a language without changing system settings, run a separate Chrome instance with its own profile
(load the unpacked extension in it once):

- macOS (Chrome ignores `--lang` here): `open -na "Google Chrome" --args --user-data-dir=/tmp/chrome-ru -AppleLanguages '(ru)'`
- Windows/Linux: `chrome --user-data-dir=/tmp/chrome-ru --lang=ru`

## License

[MIT](LICENSE)
