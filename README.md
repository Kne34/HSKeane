# HSKeane

An offline HSK 3.0 vocabulary trainer for levels 1 to 5, built with React, TypeScript, Vite and Capacitor. One codebase gives an Android APK and an installable web app. No account, no server, no tracking.

## Get the APK from a phone

1. Create an empty GitHub repository.
2. Upload `hskeane.zip` to it with **Add file, Upload files**.
3. Choose **Add file, Create new file**, name it `.github/workflows/build-android.yml`, paste the contents of that file from this project, and commit.
4. The build starts by itself. It unpacks the zip, commits the source, builds the dataset and compiles the APK. You can also start it from **Actions, Build HSKeane APK, Run workflow**.
5. When it finishes, open **Releases** and tap `HSKeane.apk`. The same file is attached to the workflow run as an artifact.

GitHub does not let a workflow create or change workflow files, which is why step 3 is done by hand once.

To ship an update, upload a new `hskeane.zip` or edit files in the repository. Every build is signed with the same debug key and has a higher version number, so a new APK installs over the old one and keeps your progress.

## Word lists

The default is the 2021 HSK 3.0 standard, which has 4,316 numbered entries in levels 1 to 5. Entries that repeat the same word and reading are merged, which leaves 4,279 cards.

The exam syllabus that took effect in 2026 uses a shorter list. Run the workflow by hand and choose `2026` to build that one instead, or set `HSK_EDITION=2026` locally. Progress is stored by word and reading, so it carries over between lists.

## Work on it

```sh
npm install
npm run build:hsk3   # fetch and build the full dataset into public/data
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run build:hsk3` | Fetches pinned sources and writes words, strokes and the hanzi typeface |
| `npm run build:starter` | Rebuilds the committed 50 word starter pack from the full dataset |
| `npm run build` | Type-checks and builds the web app into `dist` |
| `npm test` | Unit tests |
| `npm run audit:ui` | Checks UI text for banned punctuation, and JSON and YAML for errors |
| `npm run icons` | Redraws every icon from `scripts/generate-icons.mjs` |
| `npm run android:configure` | Applies the icon, theme, signing and version to `android/` |

Without `build:hsk3` the app runs on the starter pack in `public/starter`.

## How it is put together

- `scripts/build-hsk3-db.mjs` joins the word list, official readings, character definitions and sentence pairs, then validates the result. The build fails if an entry lacks a definition, a reading or stroke data.
- `data/overrides.json` holds hand-written definitions and sentences for common, short or multi-reading words. Edit it to change any card.
- `src/lib/srs.ts` is the SM-2 scheduler, `src/lib/session.ts` builds sessions, `src/data` handles IndexedDB.
- `resources/android` holds the launcher icons, the Java code that colours the system bars, and the shared debug key. `android/` itself is generated.

## Audio

Speech uses the Mandarin voice on the device. If it is missing, the app says so and offers to open the voice installer. On most phones it is under Settings, Text-to-speech, Google, Install voice data, Chinese (China).

## Sources and licences

See [ATTRIBUTION.md](ATTRIBUTION.md). The code is MIT licensed.
