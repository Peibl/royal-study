# The Royal Study (web)

Web version of the Philos board game *The Royal Study* (design: Stan van Rooijen).
No build step: open `index.html` or serve the folder (`python3 -m http.server`).

- `logic.js` — board, piece moves, BFS solver (exact minimum moves, including card rotate/mirror at levels 2–3), challenge generator.
- `app.js` / `style.css` / `index.html` — UI, solo mode (hints, undo, exact minimum shown).
- Tests: `node --test test/logic.test.js`

The 60 physical cards are not reproduced: challenges are generated randomly and solved to know the true minimum.

## Credits

- Game design: The Royal Study by Stan van Rooijen (Philos). This is an unofficial fan implementation.
- Pieces: [Chessnut](https://github.com/LexLuengas/chessnut-pieces) by Alexis Luengas, Apache License 2.0 (`assets/pieces/chessnut/`).
