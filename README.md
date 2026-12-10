# Docktave Web

A glass Dock for the phone whose icons dance to the music around you, and play like a piano.
A web version of [Docktave](https://github.com/Tomashiyahu/Docktave) for macOS, by Tomash.

- **Music**: internet radio and songs from Files play inside Docktave, which hears them directly (no
  microphone, and other apps are left alone). Radio streams are fetched and decoded by the page itself
  (WebCodecs, or decodeAudioData), since Safari gives Web Audio nothing from a live `<audio>` stream.
- **Dancing**: the microphone (for music around you) or the music itself goes to a port of
  Docktave 1.59's BeatAnalyzer finds kick, bass, snare and hats. Each icon has its own taste for each
  instrument (bass in the middle, hats at the ends, snare in the ring between, the kick for everyone),
  its own weight, a magnet that pulls harder in the gaps, and an energy guard.
- **Liquid**: Docktave's ink fluid inside the glass, drawn with WebGL2. Tilt or shake the phone to slosh it.
- **Piano**: touch an icon to play a note in the song's key (found from the music's chroma). Hold it and it
  floats while the liquid wells up under it. Slide along the Dock for a glissando. The button at the top
  right changes the sound.
- **Wake lock**: the screen stays on while Docktave is open.

## Files

| File | What it is |
|---|---|
| `index.html`, `style.css` | the page, the glass, the wallpaper |
| `app.js` | layout, the dance physics, touch piano, tilt, wake lock |
| `analyzer-worklet.js` | BeatAnalyzer + FastOnsets + chroma, in an AudioWorklet |
| `fluid.js` | InkFluid + the liquid's look (WebGL2 shader) |
| `piano.js` | the synth and KeyFinder |
| `icons.js` | the bundled icon set (SVG) |
| `sw.js`, `manifest.webmanifest`, the PNG icons | PWA: offline, installable |

No build step: the files are served as they are.

## Publishing on GitHub Pages

1. Put these files at the root of the `docktave-web` repo and push.
2. In the repo: Settings → Pages → Source: *Deploy from a branch*, branch `main`, folder `/ (root)`.
3. Open `https://tomashiyahu.github.io/docktave-web/` on the phone. On iPhone: Share → Add to Home Screen.

With every new version, bump `VERSION` in `sw.js` (and in `app.js`).

## Trying it on the Mac

The microphone needs HTTPS or localhost:

```
cd "Docktave Web"
python3 -m http.server 8000
```

and open `http://localhost:8000`.
