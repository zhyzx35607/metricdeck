#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
repo_root="$(cd -- "$script_dir/.." && pwd)"
cd "$repo_root"

if [[ ! -x "$repo_root/node_modules/.bin/playwright" ]]; then
  printf '%s\n' 'Playwright is not available in the local node_modules.' \
    'Install the project dependencies before running this smoke test.' >&2
  exit 1
fi

if [[ -n "${METRICDECK_CHROMIUM_PATH:-}" ]]; then
  chromium_path="$METRICDECK_CHROMIUM_PATH"
else
  chromium_path="$(node --input-type=module -e "import { chromium } from '@playwright/test'; process.stdout.write(chromium.executablePath())")"
fi

if [[ ! -x "$chromium_path" ]]; then
  printf 'No executable Chromium found at: %s\n' "$chromium_path" >&2
  printf '%s\n' \
    'Set PLAYWRIGHT_BROWSERS_PATH to an existing Playwright browser cache, or set' \
    'METRICDECK_CHROMIUM_PATH to an existing Chromium executable. This script does not install browsers.' >&2
  exit 1
fi

export METRICDECK_TEST_PORT="${METRICDECK_TEST_PORT:-5196}"
npm run test:e2e -- e2e/period-comparison.spec.ts
