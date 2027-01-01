# REDMA RESORT · 바카라 — card face deck (`assets/cards/*.png`)

52 classic playing-card faces, `{r}{s}.png` — `A,2,3,4,5,6,7,8,9,10,J,Q,K` × `S,H,D,C`
(e.g. `AS.png`, `10H.png`, `QD.png`, `KC.png`). 444×645 px RGBA, white card body with
rounded corners, transparent outside the card.

## Source

- **Deck:** [hayeah/playing-cards-assets](https://github.com/hayeah/playing-cards-assets)
  (`svg-cards/`), commit `1e4497c05c3da9956c9f517bd386e9a7090ff7fa`.
  The repo's README credits `code.google.com/p/vector-playing-cards` ("public domain")
  "with some additional processing to remove borders of cards", and the repo ships an MIT `LICENSE`.
- **License:** MIT — Copyright (c) 2018 Howard Yeh (https://github.com/hayeah), full text below.
- **Processing for this game:** the original SVG faces were rasterised once at
  444×645 with headless Chromium (same artwork, no redraw) and quantised to a
  256-colour palette PNG for size (52 files, 0.84 MB total). The card **back**
  is not from this deck — it stays the game's own gold-and-white `R` back
  (`cards.js → cardBackSVG()`).

## MIT License

Copyright (c) 2018 Howard Yeh (https://github.com/hayeah)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
