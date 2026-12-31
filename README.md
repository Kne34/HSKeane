# HSKeane

An offline HSK 3.0 vocabulary trainer for levels 1 to 5, with learn packs, mock exams, practice drills, session history and word origins. Built with React, TypeScript, Vite and Capacitor. One codebase gives an Android APK and an installable web app. No account, no server, no tracking.

## Get the APK from a phone

1. Create an empty GitHub repository.
2. Upload `hskeane.zip` to it with **Add file, Upload files**.
3. Choose **Add file, Create new file**, name it `.github/workflows/build-android.yml`, paste the contents of that file from this project, and commit.
4. The build starts by itself. It unpacks the zip, commits the source, builds the dataset and compiles the APK. You can also start it from **Actions, Build HSKeane APK, Run workflow**.
5. When it finishes, open **Releases** and tap `HSKeane.apk`. The same file is attached to the workflow run as an artifact.

GitHub does not let a workflow create or change workflow files, which is why step 3 is done by hand once.

## Put it on an iPhone

The same code runs as a web app on GitHub Pages.

1. GitHub Pages needs a public repository on the free plan. A private repository needs GitHub Pro.
2. Open **Settings, Pages** and set **Source** to **GitHub Actions**. Do this before the first deployment.
3. Create `.github/workflows/deploy-pwa.yml` by hand, the same way as the Android workflow. Every push to `main` then updates the site.
4. Open `https://<user>.github.io/<repo>/` in Safari, tap **Share, Add to Home Screen**, and open HSKeane from the new icon.
5. Stay online for the first launch until the Learn screen appears. After that it works offline.

Safari and the Home Screen app keep separate data, so start studying in the installed app. Updates download in the background and are applied the next time the app is idle or restarted, never in the middle of a session.

To ship an update, upload a new `hskeane.zip` or edit files in the repository. Every build is signed with the same debug key and has a higher version number, so a new APK installs over the old one and keeps your progress.

`VITE_BASE_PATH` sets the path the site is served from. The Pages workflow sets it to `/<repo>/`. Leave it unset for the Android app, which uses relative paths.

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
| `npm run build:hsk3` | Fetches pinned sources and writes words, strokes, exam sentences, character origins and the hanzi typeface |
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

## Exams, drills and history

A mock exam has Listening and Reading at levels 1 and 2 (out of 200, pass with 120) and adds Writing from level 3 (out of 300, pass with 180). Each section is worth 100. The optional writing section at levels 1 and 2 is reported but not counted. Mock exams never change the review schedule. Practice drills do, unless **Sync with SRS** is off.

- `src/lib/exam` holds the question makers, distractor rules, scoring and grading. It has no browser code, so it is covered by unit tests.
- `src/data/hskExamSeed.json` is the written question bank: dialogues, replies, judgments, word banks, sentence orders and passages for each level. Words are stored as `hanzi|pinyin`. The first option of a dialogue or passage is the right one, and the app shuffles them.
- `scripts/build-hsk-exam-data.mjs` adds Tatoeba sentences whose every word is in the level or below. Only sentences with one natural order become reordering tiles.
- Sessions are stored in IndexedDB. Every result is kept, and the full questions and answers are kept for the latest 50 exams and drills.

## Learn packs

- Every level is split into packs of 10 words, most useful words first. All packs are open, and the app marks the next one.
- `src/data/themeSeed.json` groups about 1,300 words into 20 themes. Write a word as `hanzi|pinyin` to choose between two readings. Words outside the current word list are skipped.
- A session is saved after every card, so it can be continued after the app closes. Finished sessions can be repeated from the pack or from Session History.
- Repeating a word before it is due does not push its next review further away. Forgetting it still brings it back.
- Repeated exams are marked as retakes and do not change the averages.

## Word origins

- `src/data/wordOriginsSeed.json` holds the written notes. A word without a note shows only its characters and their meanings.
- `scripts/build-etymology-data.mjs` takes character formation, components and hints from Make Me a Hanzi. A character without a recorded origin shows only its radical, structure and definition.

If the sources for exam sentences or character origins cannot be reached, the build logs a warning and carries on with the committed files.

## Audio

Speech uses the Mandarin voice on the device. If it is missing, the app says so.

- **Android:** the app offers to open the voice installer. On most phones it is under Settings, Text-to-speech, Google, Install voice data, Chinese (China).
- **iPhone and browsers:** `src/lib/webSpeaker.ts` handles the Web Speech API. It speaks inside the tap, picks up voices that load late, and leaves a short gap after a cancel, because Safari can drop speech that follows one at once.

Dialogues use two Mandarin voices when the device has them. With one voice, the second speaker is lower in pitch.

## Sources and licences

See [ATTRIBUTION.md](ATTRIBUTION.md). The code is MIT licensed.
