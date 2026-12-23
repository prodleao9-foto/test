# Pirate shipyard

Ship design screen prototype. Open `index.html` in a browser (needs internet for three.js and fonts; no build step).

- `physics.js`: hull sections, the joined hull shape, buoyancy and stability. No drawing code, so it can be ported to the engine.
- `parts.js`: decks, masts, sails and fittings, and all the detailed models. Add a piece by adding one entry to `PIECES`; add a hull section in `SECTIONS`.
- `learn.js`: what each piece does in plain words, and the steps of the guided first build. Edit the text here.
- `app.js`: the blueprint screen, snapping rules, the guide, balance strip, saving.

A ship is JSON: `hull` (sections from stern to bow: `k` type, `len`, `w`, `d`, `full` shape) and `parts` (`t` type, `x` metres from the centre line, `z` metres from the stern, `r` clockwise quarter turns, plus any slider values).
