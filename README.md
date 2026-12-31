# Kinetic

Captions that move when you speak. Drop in a video and get animated, word-by-word captions, then save it as an MP4. Free, open source, and it runs entirely in your browser: your video is never uploaded.

**[Try it live](https://kinetic-iota-six.vercel.app)**

![The Kinetic front page, with letters swelling under the pointer](docs/hero.jpg)
![The studio: transcript, video preview and word timeline](docs/studio.jpg)

## What it does

- Writes captions in 73 languages, plus alternative scripts and Arabic dialects, and detects which one is spoken
- Five animated caption styles: Marquee, Stack, Matinee, Placard and Echo
- Click a word to jump to it, double-click to fix it, drag its edges on the timeline to change its timing
- Saves an MP4 with the captions in the picture, or an SRT subtitle file
- Works offline once a language has been downloaded

It works best in desktop Chrome with videos up to three minutes. The speech models are small, so expect to correct some names and unclear words.

## Run it

```sh
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run build` | Builds the static site into `build/`. Set `BASE_PATH=/kinetic` to host it under a sub-path. |
| `npm run check` | Checks types |
| `npm test` | Tests caption timing, grouping, languages and SRT |
| `npm run test:e2e` | Tests the built site in Chrome, including offline use |

## Keyboard

| Key | Action |
| --- | --- |
| Space | Play or pause |
| Left, Right | Previous or next word |
| Enter, on a word | Edit it |
| Backspace, on a word | Remove it |
| Arrows, on a timeline word | Move it. Hold Shift for its end or Alt for its start. |
| Cmd/Ctrl + Z | Undo. Add Shift to redo. |

## How it works

SvelteKit, TypeScript and Tailwind CSS, built as a static site with no server.

- `src/lib/engine` runs [TinyASR](https://github.com/dkaraush/tinyasr) as WebAssembly in a worker
- `src/lib/captions` groups words into phrases and draws them. One function, `drawCaptions`, draws both the preview and the saved video, so they match.
- `src/lib/media` reads and writes video with WebCodecs, through [Mediabunny](https://mediabunny.dev)
- `src/lib/langs.ts` lists every language with its speech pack and caption font

The only outside request is to Hugging Face, which hosts the speech packs (30 to 40 MB per language). It sees a download, never your audio or video.

## Credits

Kinetic is licensed under [Apache 2.0](LICENSE). TinyASR and its models are by dkaraush and Telegram (Apache 2.0). Silero VAD is MIT, Mediabunny is MPL 2.0, and the fonts are under the SIL Open Font License. The sample clip is from NASA's film [We Chose: The Inspiration of Apollo](https://images.nasa.gov/details/jsc2019m000363_We_Chose_The_Inspiration_of_Apollo_mp4_1_720). None of them are affiliated with or endorse this project.
