# Signalsmith Stretch (vendored)

- Package: `signalsmith-stretch` 1.3.2 from npm (JS/WASM release of the Signalsmith Stretch library)
- Upstream: https://signalsmith-audio.co.uk/code/stretch/ · https://github.com/Signalsmith-Audio/signalsmith-stretch
- Licence: **MIT** (see `LICENSE.txt`, copied from upstream `LICENSE.txt`). The embedded emscripten runtime is MIT as well.
- `SignalsmithStretch.mjs` is byte-identical to the npm file: sha256 `97530b11d5bc01015af4cde40d6aa55ff10c40aa1294ca4c8c5762027d517a46`
- Used by SetSod Data 1.0.78 (`data-stretch-core.js` / `data-stretch-worker.js`) for the offline tempo/key bounce in a Web Worker.
  The core takes the WASM Module factory from the part of the file before the AudioWorklet wrapper; nothing is patched.
