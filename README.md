# Fresco Metronome

A lightweight browser-game starter using plain HTML, CSS, and JavaScript.

## Run

Open `index.html` in a modern browser. No build step or dependencies are required.

## Canvas

The canvas uses a fixed 1280 × 720 game coordinate space and scales responsively
to a 16:9 display area. Its backing resolution follows the display pixel ratio
(capped at 2) for crisp rendering on high-density screens.

## Game loop and states

`game.js` runs fixed 1/60-second updates and renders every animation frame. The
engine includes title, playing, paused, victory, and failure screens in a
Renaissance dome workshop scene with stone arches, wooden scaffolds, and warm
light. Level 1, "Apprentice's Arch," introduces two opposite-charge mosaic
nodes on a simple three-column rail route. Select a node with Tab or click/tap
it, move it with the arrow keys or WASD, or drag it along a rail and release to
snap it to a junction. Nodes cannot occupy the same junction. Guided hints
teach the plaster pass and sliding nodes on the metronome beat before the player
aligns both nodes in one column. The scaffold glides toward their average
column; completing the lesson and synchronizing the arch plays a chime and
completes the level. Level 2, "Nave Scaffolds," adds a third rail row, a second
moving platform, and a transfer bridge that joins the platforms as the nodes
align. Its metronome quickens from Level 1's 120 BPM to 132 BPM, with the beat
indicator and rhythm timing adjusted to match. Node movement and invalid moves
also have sound effects. Level 3, "Split-Lane Vaults," separates the rails into
left and right lanes. Each charge can move only on its own lane, and its
scaffold platform follows it to a marked inner target; reach both target
junctions together to complete the vault. Moving carts patrol the center rails;
a collision returns only the struck charge to its lane start and resets the
synchronization attempt.

Level 4, "Shifting Cadence," returns to the two-platform bridge and cycles the
target tempo through 132, 150, and 120 BPM, changing every eight beats. Match
at least one node move on the beat in each tempo phase before the platforms can
complete their synchronization. The HUD previews the next BPM and counts down
the beats until the shift.

The illustrated main menu offers Continue and a Journey Map; click an option
or use Tab/arrows and Enter. On the map, click an unlocked level and choose
Start, or use the arrow keys and Enter; Escape returns to the menu. Levels
unlock in order. Browser storage remembers completed levels, each level's best
score, and earned badges, and the Journey Map shows that saved progress. Existing
highest-unlocked-level saves are migrated automatically.

Scores start at 1,000 points, add 100 for each on-beat move and up to 600 points
for a quick clear, and subtract 200 points per cart collision; scores cannot
fall below zero. Clearing each level earns its badge. A cart-free Level 3 clear
earns an extra badge, and clearing all four levels earns the Master Restorer
badge.

Each workshop also hides an optional star objective. Complete its secret
challenge on a level clear to save that star and earn its matching badge.
Collect all four stars to unlock the Celestial Restorer reward badge and a
constellation halo on the title emblem. The map tracks found stars, and victory
screens announce newly earned stars and badges.

The metronome ticks during play. Move a node close to a tick for an on-beat hint.
Press P to pick up the trowel, then drag broad strokes across the dome to spread
wet plaster. Cover enough sections to begin smoothing; retrace most wet areas
with a steady pass to reset the surface. Use Enter or Space to start, Escape to
pause/resume during a level, and the buttons on terminal screens to
continue/replay, retry, or return to the main menu. On victory, Enter or Space
continues (or replays Level 4), R retries, and Escape or M returns to the menu.
On failure, Enter, Space, or R retries; Escape or M returns to the menu.

Add additional game rules to the `playing` state's `update(deltaTime)` function.
The engine exposes `gameEngine.victory()` and
`gameEngine.failure(reason)` for gameplay outcomes; failure uses a level-specific
explanation when no reason is supplied. The current state and saved progress
are available through `gameEngine.state` and `gameEngine.progress`.
