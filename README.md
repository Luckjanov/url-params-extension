# URL Params — Chrome Extension

Chrome extension for viewing and editing URL query parameters: long, encoded query strings become
a clean, editable list of names and values.

**[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/url-params/pojajacnjekgnnbgjapdjljocekknefn)**

![URL Params popup showing the current tab's query parameters as an editable list](docs/screenshot.png)

## Features

- **Readable view:** the current tab's query parameters, decoded, as a list of names and values
- **Inline editing:** change names and values, add new parameters or remove any of them, or all at once
- **Draft, then apply:** changes are highlighted and applied in a single navigation with **Apply** or **Enter**, or
  dropped with **Discard**; removed parameters can be restored before applying
- **Copy:** copy any parameter as URL-encoded `name=value`
- **Paste from clipboard:** `name=value`, `a=1&b=2` or `name: value` on the clipboard is offered as parameters to add
- **Favorites:** save frequently used parameters, add them in one click, and reorder them; they sync across your
  Chrome profile
- **Keyboard shortcut:** open the popup with **Alt+Shift+P** (**⌥⇧P** on Mac)
- **Languages:** English and Russian, following Chrome's display language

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

Install [URL Params](https://chromewebstore.google.com/detail/url-params/pojajacnjekgnnbgjapdjljocekknefn) from the
Chrome Web Store, then pin it via the puzzle-piece icon to show it on the toolbar.

### Manual install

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
