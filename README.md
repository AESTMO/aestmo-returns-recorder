# Aestmo Returns Recorder

Windows software for Aestmo's returns table: scan the return label (USB scanner), the webcam records the packet opening with ID/date/time burned in, staff mark **OK / Wrong / Damaged / Missing**, and claim videos + photos are saved by Date \ Platform for Flipkart, Amazon and Meesho claims.

## Auto-update
Installed PCs read `version.json` from the **`updates`** branch every 3 hours and update themselves (never while a packet is recording).

## Build a new version (Linux)
1. Edit `app/index.html` / `main.js`, bump `version` in `package.json`, `installer.nsi` (`VERSION`) and `seticon.mjs`.
2. `npm install`
3. `npx electron-builder --win dir --x64` → `node seticon.mjs` → `makensis installer.nsi` (needs `apt install nsis`; no Wine needed)
4. `./publish-update.sh "what changed"` → force-pushes the setup + `version.json` to the `updates` branch.

`chrome-version.html` is the single-file browser version (open in Chrome).
