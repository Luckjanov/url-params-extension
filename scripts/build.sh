#!/usr/bin/env bash
# Packages the extension into dist/url-params-<version>.zip, ready for the Chrome Web Store.
set -euo pipefail

cd "$(dirname "$0")/.."

version=$(sed -n 's/^ *"version": *"\([^"]*\)".*/\1/p' manifest.json | head -n 1)
if [ -z "$version" ]; then
  echo "Could not read version from manifest.json" >&2
  exit 1
fi

out="dist/url-params-${version}.zip"
mkdir -p dist
rm -f "$out"

zip -r -X -q "$out" manifest.json _locales icons src -x '*.DS_Store'

echo "$out"
