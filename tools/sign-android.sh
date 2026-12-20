#!/usr/bin/env bash
set -euo pipefail
: "${JABBITY_KEYSTORE_BASE64:?Add the signing key to GitHub Actions secrets}"
: "${JABBITY_KEYSTORE_PASSWORD:?Add the signing password to GitHub Actions secrets}"
umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
printf %s "$JABBITY_KEYSTORE_BASE64" | base64 --decode > "$work/jabbity.p12"
unset JABBITY_KEYSTORE_BASE64
zipalign -P 16 -f 4 android/app/build/outputs/apk/release/app-release-unsigned.apk "$work/aligned.apk"
apksigner sign --ks "$work/jabbity.p12" --ks-key-alias jabbity --ks-pass env:JABBITY_KEYSTORE_PASSWORD \
  --key-pass env:JABBITY_KEYSTORE_PASSWORD --out Jabbity-Release.apk "$work/aligned.apk"
apksigner verify --verbose Jabbity-Release.apk
