#!/usr/bin/env bash
# Preview jobs can compile in parallel. Release signing must wait for this script.
set -euo pipefail
npm run build
git diff --exit-code -- sw.js || {
  echo "::error::Run npm run build and commit the updated sw.js."
  exit 1
}
npx playwright install --with-deps chromium webkit
npm test
