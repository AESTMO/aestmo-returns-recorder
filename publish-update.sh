#!/usr/bin/env bash
# Publish the built setup to the "updates" branch of AESTMO/aestmo-returns-recorder.
# Every installed PC reads version.json from that branch and updates itself.
# Usage: ./publish-update.sh "What changed in this version"
set -euo pipefail
cd "$(dirname "$0")"
VER=$(node -p "require('./package.json').version")
SETUP="dist/Aestmo-Returns-Recorder-Setup-${VER}.exe"
[ -f "$SETUP" ] || { echo "Build $SETUP first"; exit 1; }
NOTES="${1:-Improvements and fixes}"
REPO_URL="${REPO_URL:-https://github.com/AESTMO/aestmo-returns-recorder.git}"
WORK=$(mktemp -d)
cp "$SETUP" "$WORK/Aestmo-Returns-Recorder-Setup.exe"
SHA=$(sha256sum "$WORK/Aestmo-Returns-Recorder-Setup.exe" | cut -d' ' -f1)
SETUP32="dist/Aestmo-Returns-Recorder-Setup-${VER}-32bit.exe"
SHA32=""
if [ -f "$SETUP32" ]; then cp "$SETUP32" "$WORK/Aestmo-Returns-Recorder-Setup-32bit.exe"; SHA32=$(sha256sum "$WORK/Aestmo-Returns-Recorder-Setup-32bit.exe" | cut -d' ' -f1); fi
node -e "require('fs').writeFileSync(process.argv[1],JSON.stringify({version:process.argv[2],url:'https://raw.githubusercontent.com/AESTMO/aestmo-returns-recorder/updates/Aestmo-Returns-Recorder-Setup.exe',sha256:process.argv[3],notes:process.argv[4],date:new Date().toISOString(),...(process.argv[5]?{url_ia32:'https://raw.githubusercontent.com/AESTMO/aestmo-returns-recorder/updates/Aestmo-Returns-Recorder-Setup-32bit.exe',sha256_ia32:process.argv[5]}:{})},null,2))" "$WORK/version.json" "$VER" "$SHA" "$NOTES" "$SHA32"
cd "$WORK"
git init -q -b updates
git add -A
git -c user.name="Aestmo" -c user.email="updates@aestmo.in" commit -qm "Aestmo Returns Recorder ${VER}" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>" -m "Claude-Session: https://claude.ai/code/session_01WdJVbHRHAGUt2qZbu16PMn"
# one commit only (force push) so the repo never grows with old installers
git -c http.postBuffer=524288000 push -f "$REPO_URL" updates
echo "Published ${VER} (sha256 ${SHA})"
