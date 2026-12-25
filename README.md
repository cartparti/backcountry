# Backcountry

Hunt, fish, camp and overland across a fictional, Utah-inspired backcountry: red-rock desert, salt flats, alpine peaks, rivers and a small town. A three.js game for phone, PC and Steam Deck.

## Play

- **On iPhone:** open https://cartparti.github.io/backcountry/ in Safari, tap Share, then *Add to Home Screen*. It runs full screen and works offline after the first launch. New versions are picked up on their own: close and reopen it once or twice after an update.
- **On PC or Steam Deck:** open the same link in a browser. Keyboard and mouse, gamepad and touch all work.

Saves are kept on each device, so the Home Screen app and the claude.ai page keep separate saves. To carry a save across, open Settings → *Move your save* on one device, export it as a file or a code, and import it on the other. Online parties (the Friends tab) only work on the claude.ai page.

## Files

- `index.html`: the page, HUD and all styles. `game.js`: the main game. Each other `.js` file is one system (town, river, horses, phone, minigames…).
- `*.json`: models and animation built in Blender (`src/` has the build scripts).
- `sw.js`: the offline cache. Bump `VERSION` in it on every release so phones fetch the new files.
- `src/test/`: Playwright tests, including `uiaudit.js` (layout check on five screen sizes) and `padtest.js` (gamepad menus).
