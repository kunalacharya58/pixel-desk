# Pixel Desk

A small progressive web app with a genuine 64 × 64 canvas, nearest-neighbor rendering, and three built-in pixel-art animations. A Netlify Function and Netlify Blobs provide the shared catalog and persistent custom animation storage.

For a concise handoff covering the architecture and animation-authoring conventions, see [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md).

## Display and animation library

The display lives at `/`. Use the menu icon in its upper-left corner to open `/manage.html`, the combined animation library and authoring page. The library shows previews of built-in and custom scenes. Use **Add animation** to choose a JavaScript file, preview it in the dialog, set its display name, and publish it. You can optionally replace a custom animation or delete one with its **×** button. The three built-in animations cannot be deleted or replaced.

The management page is public, but only the server-side passphrase check allows publishing, replacing, or deleting. The passphrase is sent over HTTPS for each change and is never saved in browser storage.

In the display controls, select animations in the picker to form a playback pool. One selected animation plays on its own; selecting two or more rotates them at the chosen interval (1–900 seconds). **Select all** selects every animation; **Deselect all** resets the pool to the first animation. **Shuffle animations** randomizes the rotation order without repeats. After you customize the pool, newly added animations stay out until selected; existing users who already rotate all animations keep new animations included until they customize their pool.

## Deploy on Netlify

This project uses a Netlify Function and Netlify Blobs; a static drag-and-drop deploy is not sufficient.

1. Install Node.js 22.12 or newer, then run `npm install` in this folder.
2. Create or link a Netlify site with `npx netlify login` and `npx netlify link`.
3. In Netlify site settings, set `ANIMATION_UPLOAD_PASSPHRASE` to a strong passphrase. Do not put it in source code.
4. Deploy with `npx netlify deploy --prod`.
5. Open the HTTPS site on your Android phone in Chrome. Install it from Chrome's menu if available. Tap the artwork for controls and use fullscreen.

After deployment, added and deleted animations are stored in Netlify Blobs; these changes do not require another deploy. The service worker caches successfully loaded animation modules for offline playback.

## Animation modules

Each module default-exports an object with a `draw(ctx, elapsedSeconds)` function. The three built-in scenes are in `animations/`, and `animations.js` registers their ids and display names. Copy `animations/scene-template.js` to start a new module. Modules should be self-contained apart from the shared helper import from `/animations/pixel-tools.js`.

Uploaded animations receive a random internal id so scenes with duplicate display names can still be managed reliably. Uploaded modules are JavaScript executed by visitors' browsers; only publish code you have reviewed. The management page runs animation previews in a worker so preview code cannot read the passphrase field.

## Local development

Run `npx netlify dev` to test the display and the animation library with the Netlify Function. Set a development-only passphrase in the same PowerShell session before starting it:

```powershell
$env:ANIMATION_UPLOAD_PASSPHRASE = "your-dev-only-passphrase"
npx netlify dev
```

`python -m http.server 8080` can serve the display and built-in library locally. In that static preview, the add dialog can preview a selected module, but publishing, listing custom animations, and deletion require the Netlify Function.

The app uses the Screen Wake Lock API when available; the operating system may release it. Display brightness controls artwork intensity, not Android system brightness. Keep device brightness low for long desk sessions, especially on OLED displays.
