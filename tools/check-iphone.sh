#!/usr/bin/env bash
# Run on a Mac with Xcode. This does not require or change signing assets.
set -euo pipefail
cd "$(dirname "$0")/.."
command -v xcodebuild >/dev/null || { echo 'Run this check on a Mac with Xcode.'; exit 1; }
npm ci
npm run ios
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug \
  -destination 'generic/platform=iOS Simulator' -derivedDataPath "$dir" \
  CODE_SIGNING_ALLOWED=NO build
test -d "$dir/Build/Products/Debug-iphonesimulator/App.app/PlugIns/JabbityWidgets.appex"
echo 'Simulator app and embedded WidgetKit extension built. For device signing, open ios/App/App.xcodeproj.'
