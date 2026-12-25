# Portfolio

One camera flight over water, past three projects, in English and Arabic: https://youssefmedhat4.github.io/portfolio/

- `index.html` holds all text and styles. Arabic text sits in the `data-ar` attributes.
- `source/main.js` is the world, camera and motion. `source/glsl.js` holds the shaders.
- `assets/` is generated. After changing `source`, rebuild it:

```
cd source
npm install
npm run build
```

The greeting is one sculpture. Each pearl stores a place in the English word (x, y) and in the Arabic word (z, y), so a quarter turn changes the language.

Without WebGL the page falls back to plain text and pictures. With reduced motion it cuts between scenes instead of flying.
