# SetSod SFX pack — source, author, and license

All bundled default pads are **CC0 1.0** or **public domain**. No CC-BY or CC-BY-SA material is included.
Each file in this folder was trimmed, faded, loudness-normalized, and encoded as 44.1 kHz stereo MP3 (libmp3lame, 160 kbps) for iOS Safari and Android WebView. Original recordings were not modified in any other way.

| Pad | File | Duration (approx.) | Author | License | Source |
|---|---|---|---|---|---|
| applause | `applause.mp3` | ~4.7 s (trimmed from 6.32 s, fade-out) | Sandermotions | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Concert-hall audience applause, field recording with a Zoom H1 at De Doelen theatre, Rotterdam. [Freesound 277021](https://freesound.org/people/Sandermotions/sounds/277021/) · [Commons: 277021 sandermotions applause-2.wav](https://commons.wikimedia.org/wiki/File:277021_sandermotions_applause-2.wav) |
| cheer | `cheer.mp3` | ~4.9 s (trimmed from 11.6 s, fade-out) | starlite | Public domain | “Clapping hurray” — recorded happy clapping and cheers (“hurray” / yeah). Originally published on [pdsounds.org](https://pdsounds.org/). [Commons: Clapping hurray.ogg](https://commons.wikimedia.org/wiki/File:Clapping_hurray.ogg) |
| clap | `clap.mp3` | ~3.1 s (trimmed from 28.7 s) | mrrap4food | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Isolated hand clapping from “Clapping Then Leaving.” [Commons: 619016 mrrap4food clapping-then-leaving.mp3](https://commons.wikimedia.org/wiki/File:619016_mrrap4food_clapping-then-leaving.mp3) (Freesound 619016) |
| cymbal | `cymbal.mp3` | ~3.7 s (one isolated crash extracted) | aradlaw | Public domain | One crash hit taken from the compilation “cymbal sounds” (originally ~49 s). Originally published on [pdsounds.org](https://pdsounds.org/). [Commons: Cymbal sounds.ogg](https://commons.wikimedia.org/wiki/File:Cymbal_sounds.ogg) |
| whistle | `whistle.mp3` | ~1.3 s (one blast + short decay) | SpliceSound | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Referee’s whistle blowing inside a gymnasium. [Freesound 218318](https://freesound.org/people/SpliceSound/sounds/218318/) · [Commons: 218318 splicesound referee-whistle-blow-gymnasium.wav](https://commons.wikimedia.org/wiki/File:218318_splicesound_referee-whistle-blow-gymnasium.wav) |
| horn | `horn.mp3` | ~2.0 s (first blast, fade-out) | HarveyHenkelmann | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | Recorded Leslie Tyfon model A200-156 diesel-locomotive air horn (real compressed-air horn; not a synthesized tone). [Commons: Leslie A200-156.ogg](https://commons.wikimedia.org/wiki/File:Leslie_A200-156.ogg) |
| rimshot | `rimshot.mp3` | ~1.3 s (first sting of four) | eggsandwichent | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | One comedy “ba dum bum” / ba-dum-tss sting. [Freesound 221642](https://freesound.org/people/eggsandwichent/sounds/221642/) · [Commons: Ba dum bum stings.ogg](https://commons.wikimedia.org/wiki/File:Ba_dum_bum_stings.ogg) |
| roll | `roll.mp3` | ~3.8 s (almost full take, fade-out; 5.1 downmixed to stereo) | Iwan Sounds and DIY | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | “Drum roll intro” field/studio recording. [Commons: Drum Roll Intro.ogg](https://commons.wikimedia.org/wiki/File:Drum_Roll_Intro.ogg) |


Count-in voice pads (`ci-one.mp3` … `ci-six.mp3`) were synthesized with **eSpeak NG** for on-beat scheduling in the app (not third-party recordings).

Data 1.0.67 spoken section cues (`say-hook.mp3` “เข้าฮุก”, `say-verse.mp3` “เข้าเวิร์ส”, `say-solo.mp3` “เข้าโซโล่”; `-f` = female voice) were synthesized as text-to-speech with Microsoft neural Thai voices **th-TH-NiwatNeural** (male) and **th-TH-PremwadeeNeural** (female) through the `edge-tts` client, the same source as the MUS-6 chorus trial. They are not recordings of a person. Processing: 80 Hz high-pass, gentle 2:1 compression, trimmed to the spoken word (4 ms lead, 3 ms fade-in, 35 ms fade-out), peak −1 dBFS, 44.1 kHz mono MP3 128 kbps. Used only as short cue prompts on the nom channel.

Rejected (license or type not acceptable):

- Commons `Crash cymbal.ogg` — CC BY-SA / GFDL, not CC0
- Commons `F1-Race-Crowd-Applause-Air-Horns.wav` (WebbFilmsUK) — CC BY 4.0
- Freesound `Air horn.wav` by CGEffex (121896) — CC BY
- Freesound `Air Horn` by Benboncan (67202) — CC BY
- Freesound `DJ airhorn sound` by pfranzen (528807) — CC0, but derived from an Audacity-synthesized horn, not a real recording
- SFXMint “Stadium Air Horn” — listed as AI-generated
- Commons `Long Drum Roll with Cymbal Crash at End.wav` (User:Ddis tts, dated 2026-11, description only “Saint Vincent and the Grenadines”) — tagged CC0, but the upload is too new and poorly documented to trust as a source
