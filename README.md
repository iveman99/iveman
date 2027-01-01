# iVeman

The portfolio of Veman Chippa: https://iveman99.github.io/iveman/

A sheet of paper with a scribbled "What if?" (visitors can draw on it) folds into a
paper plane as you scroll. At launch a swarm of 706 sheets, one for every book in the
BookSense model, joins it and rebuilds itself into each project: a wall you can throw
things at, 42 documents that turn their backs, a galaxy of books, a paper screen, an
audience that stands up, a staircase. Then the plane lands and unfolds for the visitor's own idea.

## Change something

There is no build step. Edit a file, commit, and GitHub Pages publishes it.

If you change `styles.css` or anything in `js/`, raise every `?v=7` in `index.html` and
`about.html` to the next number. Returning visitors then get the new files at once.

| To change | Edit |
|---|---|
| Any text, link, job or project | `index.html` |
| The 30-second version | the `<dialog id="brief">` in `index.html` |
| The question the AI buttons ask | `question` in `js/main.js` |
| The plain facts page that AI assistants read | `about.html` (update its date too) |
| Colours, type and layout | `styles.css` |
| The drawing on the sheet | `drawIdea` in `js/paper.js` |
| How the sheet folds | `WEDGES` and `setFold` in `js/paper.js` |
| The flight path and the sky | `layout` and `SKY` in `js/scene.js` |
| The Enigma, PrivateGPT, BookSense and iCapture demos | `js/projects.js` |
| The sketches for an idea, a mess and curiosity | `drawFounder`, `drawBusiness`, `drawTeam` in `js/paper.js` |
| The audience in front of the photo | `ROWS` in `js/crowd.js` |
| What the 706 sheets build | `FORMS` in `js/swarm.js`; any element with `data-form="name"` is a place they can fill |

A project section needs an `id`, a `data-name` for the menu on the right edge and
a `data-alt` between .3 (blue sky) and 1 (space). The plane finds it by itself.

## Send a personal link

Add a company name to the address and the page greets that company, writes its name
on the sheet and changes the ending to "What if ... and I built something?", with the name spelled out in paper across the sky

    https://iveman99.github.io/iveman/?to=Nvidia
    https://iveman99.github.io/iveman/?to=Bank+of+America

`#for-nvidia` works too. Names are limited to 28 letters, numbers and simple punctuation.

## Where the demos get their data

- **Enigma**: the six refusals are rules in the app, each covered in its `tests` folder.
- **PrivateGPT**: roles from `ROLE_ACCESS_MAP` in the project's `retriever.py`, document counts from its `documents` folder.
- **BookSense**: `data/books.json`, the four nearest books for each of 706 titles from the project's `similarity_scores.pkl`, plus a 3D map of the same table (t-SNE, so nearby usually means similar, not always).
- **iCapture**: the sources the recorder really mixes, drawn in paper.

## Run it locally

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly won't work, because
browsers block JavaScript modules from `file://`.

## Good to know

- Without WebGL the page becomes a normal scrolling site. Idle motion is off for visitors who ask for reduced motion.
- `vendor/three.min.js` is three.js 0.188 (MIT), cut down to the parts used here.
- Fonts: Anybody, Instrument Sans and Reenie Beanie, all under the SIL Open Font License.
