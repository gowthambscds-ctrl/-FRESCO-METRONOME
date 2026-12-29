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
snap it to a junction. Nodes cannot occupy the same junction. The scaffold
glides toward the nodes' average column; align both nodes in one column to
synchronize the arch, hear a chime, and complete the level. A metronome ticks
during play; node movement and invalid moves also have sound effects.

Press P to pick up the trowel, then drag across the dome to spread wet plaster.
Cover enough of the dome to begin the smoothing pass; smooth most of the wet
areas to reset the surface for another layer. Use Enter or Space to start,
Escape to pause/resume, and the prompts on the terminal screens to retry or
return to the title.

Add additional game rules to the `playing` state's `update(deltaTime)` function.
The engine also exposes `gameEngine.victory()` and `gameEngine.failure()` for
gameplay outcomes; the current state is available as `gameEngine.state`.
