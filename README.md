# Fresco Metronome

A Renaissance workshop rhythm-puzzle game built with plain HTML, CSS, and
JavaScript. No packages, build step, or network connection are required.

## Run

Open `index.html` in a current desktop or mobile browser. If the browser
restricts storage for local files, open PowerShell in the project folder, run
`py -m http.server 8000`, then visit `http://localhost:8000`. Stop the local
server with Ctrl+C.

## Game

Restore the workshop's dome by guiding opposite-charge mosaic nodes along the
scaffold rails. Move near the metronome tick to satisfy rhythm lessons, align
the nodes and platforms, and follow the in-game guide. Level 1 also teaches
spreading and smoothing plaster with the trowel. Its slower 90 BPM beat, wider
timing window, shorter synchronization hold, and reduced plaster requirement
make it a forgiving introduction.

### Quick start: Level 1

1. Choose **Continue** (or open the Journey Map and start Level 1).
2. Press **P**. Drag one broad horizontal stroke across the dome, then a second
   nearby stroke. When the hint says the plaster is ready, retrace one of those
   wet strokes to smooth the plaster. Press **P** to put the trowel away.
3. Move **Gold +** one junction right with **Right Arrow** or **D**. Wait for
   the metronome tick and try to time the move near it.
4. Press **Tab** to select **Blue −**, then move it one junction left with
   **Left Arrow** or **A**. When both nodes reach the middle column, the
   scaffold synchronizes and the level clears.

The rhythm window in Level 1 is deliberately generous and the metronome is
slower. Off-beat moves are allowed; make one move near a tick to finish the
rhythm lesson. Getting at least one move on beat also finds Level 1's optional
hidden star.

| Level | Workshop | Challenge |
| --- | --- | --- |
| 1 | Apprentice's Arch | Learn plaster work, rail movement, and rhythm. |
| 2 | Nave Scaffolds | Use the transfer bridge and a faster beat. |
| 3 | Split-Lane Vaults | Route both charges through separate lanes and avoid carts. |
| 4 | Shifting Cadence | Match moves across the changing 132, 150, and 120 BPM phases. |

The canvas uses a 1280 × 720 game space and scales responsively to 16:9. Its
render loop uses fixed 60 Hz simulation updates; static workshop scenery is
cached at the display pixel ratio for efficient redraws.

## Controls

| Action | Mouse / touch | Keyboard |
| --- | --- | --- |
| Choose a menu option | Click / tap | Tab or arrows to select, Enter / Space to confirm |
| Open the Journey Map | Click the map option | M from the title screen |
| Select a level | Click an unlocked map node | Arrows to choose, Enter / Space to start |
| Leave the Journey Map | Click Back to Menu | Escape |
| Select a mosaic node | Click / tap the node | Tab; Shift+Tab selects the previous node |
| Move a node | Drag along a rail, then release | Arrow keys or WASD |
| Use the trowel | Drag across the dome | P to toggle the trowel |
| Pause / resume | — | Escape |
| Continue after victory | Click Continue / Replay | Enter / Space |
| Retry after victory or failure | — | R; Enter / Space retries on failure |
| Return to the main menu | Click Main Menu | Escape or M on terminal screens |

## Scores, stars, and saved progress

Scores start at 1,000 points, add 100 for each on-beat node move and up to 600
for a quick clear, and subtract 200 per cart collision. Scores cannot go below
zero. The Journey Map shows each level's best score and earned badges.

Each level has a hidden optional star challenge:

1. Make at least one on-beat move in Level 1.
2. Make at least four on-beat moves in Level 2.
3. Clear Level 3 without a cart collision.
4. Make at least six on-beat moves across all three cadence phases in Level 4.

Clearing a level with its star awards a matching badge. Clear Level 3 without
collisions for the Cart-Free Crossing badge. Earn the Master Restorer badge by
completing all four levels. Find all four stars to unlock the Celestial
Restorer badge and its constellation halo on the title emblem.

Completed levels, best scores, stars, and badges save automatically in browser
storage. Existing highest-unlocked-level saves are migrated when the game is
opened.

## Developer API

`game.js` exposes `window.gameEngine` for integration:

- `state`, `level`, `unlockedLevel`, and `progress` report the current game and
  saved progression.
- `start(level)`, `pause()`, `resume()`, and `returnToTitle()` control the game.
- Call `victory()` or `failure(reason)` while playing to transition to a
  terminal screen. Failure uses a level-specific explanation when no reason is
  supplied.
