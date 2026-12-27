# Portfolio

One camera flight over water, past four projects, then a page with the rest of the work, in English and Arabic: https://youssefmedhat4.github.io/portfolio/

- `index.html` holds all text and styles. Arabic text sits in the `data-ar` attributes.
- `source/main.js` is the world, camera and motion. `source/glsl.js` holds the shaders.
- `assets/` is generated. After changing `source`, rebuild it:

```
cd source
npm install
npm run build
```

The greeting is one sculpture. Each pearl stores a place in the English word (x, y) and in the Arabic word (z, y), so a quarter turn changes the language.

`demos/mirrora/` is a build of the separate Mirrora project, made there with `npm run build:demo`. It is a concept, not the official shop: it carries a label, ordering is off and it is hidden from search engines.

`demos/leadx/` is a build of the separate Lead X project, made with the base address `/portfolio/demos/leadx/` and hidden from search engines.

The `#more` page in `index.html` lists everything else. It scrolls over the last scene, and the 3D stops drawing while the page covers it. To add a project, copy a row. The numbers in the data agent example come from the Company Data Agent's demo database.

On phones the camera eases after the finger, the reflection is redrawn every second frame, and videos pause while the page moves. Everything is drawn once before the page appears, so the first scroll does not stall. The canvas is `100lvh` tall so the address bar never forces a rebuild.

Without WebGL the page falls back to plain text and pictures. With reduced motion it cuts between scenes instead of flying.
