# App Store submission guide

Everything needed to take Offload from this repo to the App Store.
The listing text itself lives in [store.config.json](../store.config.json) and is pushed with `eas metadata:push`.

## Before the first build

1. Join the Apple Developer Program with the Apple ID that will own the app.
2. Make this GitHub repository public, or host [privacy.md](privacy.md) somewhere public and update the URLs in `store.config.json` and `src/lib/links.ts`.
   The App Store requires a privacy policy URL that anyone can open.
3. Sign in to Expo: `npx eas-cli@latest login`.
4. Link the project: `npx eas-cli@latest init`.
   This writes the project ID into `app.json`.

## Build and upload

```bash
npx eas-cli@latest build --platform ios --profile production
```

```bash
npx eas-cli@latest submit --platform ios --profile production
```

The first build asks to sign in to Apple and creates the distribution certificate and provisioning profile for `com.prabhuraj.offload`.
The first submit creates the app record in App Store Connect.
Build numbers are managed by EAS and increase on every production build.

## Push the listing

```bash
npx eas-cli@latest metadata:push
```

This fills in the name, subtitle, description, keywords, categories, age rating and URLs from `store.config.json`.
EAS Metadata does not upload screenshots or the review contact, so finish those in App Store Connect.

## Finish in App Store Connect

### Screenshots

At least one set of 6.9 inch iPhone screenshots is required (1320 x 2868 pixels).
A ready set of seven is in `docs/store/screenshots/`, each a capture of the app in a device frame under a short caption.
Upload them in this order:

1. `01-board.png` - "Clear your head." The board with Priority and groups.
2. `02-capture.png` - "Type it the way you think it." One sentence holding three todos, about to be sent.
3. `03-ai.png` - "One sentence in. Three todos out." The same sentence, split and filed by AI.
4. `04-voice.png` - "Or just say it." The composer while it listens.
5. `05-notes.png` - "Details where you need them." The edit sheet with notes, groups and Priority.
6. `06-dark.png` - "Easy on the eyes." The board in dark mode.
7. `07-done.png` - "Done feels good." The Done view.

App Store Connect scales the 6.9 inch set down for smaller iPhones, so no other size is needed.
The app is iPhone only, so no iPad screenshots are needed.
All files are opaque PNGs, since App Store Connect rejects screenshots with transparency.

### App preview

`docs/store/preview/offload-preview.mp4` is a 28 second app preview for the same 6.9 inch slot.
It shows only the app itself: a sentence typed in, AI turning it into three todos, a todo checked off, the notes on a todo, dark mode and the Done view.
The AI step is a real request to OpenAI, recorded as it happened.

The file follows Apple's app preview specification: 886 x 1920, 30 frames per second, H.264 High profile level 4.0 at about 8 Mbps, with a silent stereo AAC track.
A preview may run 15 to 30 seconds and weigh up to 500 MB.
Upload it in the same place as the screenshots, and it plays before them on the product page.
After the upload, choose the poster frame in App Store Connect.
The moment around 7 seconds, with the "Tidying up" pill on screen, makes a good one.

### Header and search results

Apple's product page header and search results image are optional artwork shown above the product page and in search.
Both are in `docs/store/header/`:

- `product-page-header.png` - 3840 x 1646 (21:9), for the top of the product page.
- `search-results.png` - 3840 x 2560 (3:2), for search results.

Each carries one idea, the line "Get it out of your head." over three todos, on the same aurora as the app icon.
That key art sits inside the safe area of Apple's templates, the part every device shows: 1646 x 661 at 1097, 493 for the header and 2168 x 1030 at 836, 765 for the search image.
The faint todos around it are backdrop and may be cropped.

Upload both in App Store Connect on the app version page, under Product Page Information, in the Header and Search Results tab.
This artwork is new, so check the sizes the upload dialog asks for before uploading, and adjust the two `drawBanner` calls in `scripts/store/art.swift` if Apple has changed them.

### Making the artwork again

Everything in `docs/store/` is made by two scripts, so it can be redone after a UI change.

```bash
swift scripts/store/art.swift
```

This reads the raw Simulator captures in `docs/store/raw/` (1206 x 2622, from a 6.3 inch iPhone) and writes the seven screenshots, the header and the search image.
Captions live in the `shots` list at the top of the script.
To replace a capture, set a tidy status bar, take the screenshot and save it under the same name:

```bash
xcrun simctl status_bar booted override --time "9:41" --batteryState discharging --batteryLevel 100 --cellularBars 4 --wifiBars 3
```

```bash
xcrun simctl io booted screenshot docs/store/raw/01-board.png
```

The preview is cut from a screen recording:

```bash
xcrun simctl io booted recordVideo --codec h264 recording.mov
```

```bash
swift scripts/store/preview.swift recording.mov docs/store/preview/offload-preview.mp4 3.3-4.55 4.55-5.1@0.3 5.1-6.2 7.6-14.2 19.7-22.8 24.85-26.5 27.6-29.75 30.5-34.2 36.3-37.2 39.0-41.2 45.55-49.0
```

Each argument after the two file names is a stretch of the recording to keep, in seconds, and `@0.3` plays that stretch at 30 percent speed.
The numbers above belong to the recording the current preview was cut from, so a new recording needs its own.
Cut where the screen is at rest, because the stretches are joined with hard cuts.
Stop the recording with Ctrl+C, and do not take screenshots while it runs: each one makes the Dynamic Island flicker in the recording.
The recording itself is not kept in the repo.

### App Privacy answers

Answer "No, we do not collect data from this app".
Offload has no server, no analytics and no tracking, and the privacy manifest in `app.json` declares the same.
Todo text sent to Claude or OpenAI goes from the device to the user's own API account with that provider, at the user's explicit request, and the developer never receives it.
Dictation uses the speech recognition built into iOS, so any audio that leaves the device goes to Apple under the permission iOS itself asks for, and the developer never receives it either.

### Permissions

The build declares two usage descriptions, set through the `expo-speech-recognition` plugin in `app.json`:

- Microphone: "Offload listens while you dictate a todo, so you can add it without typing."
- Speech recognition: "Offload turns what you say into the text of a new todo."

iOS shows them the first time the microphone button is tapped.
The app works fully without either permission.

### Export compliance

Already answered in the build: `ITSAppUsesNonExemptEncryption` is `false`, because the app only uses the HTTPS and Keychain encryption built into iOS.

### Content rights and age rating

The app contains no third party content.
The age rating questionnaire is answered with "None" throughout, which gives a 4+ rating.

### Pricing

Free, all territories, unless you decide otherwise.

### Review contact

Add your own name, phone number and email under App Review Information.

### Notes for the reviewer

Paste this into the Notes field:

```
Offload is a todo list that runs entirely on the device. There is no account and no sign in, so no demo credentials are needed.

Everything works without AI: add todos by typing or by tapping the microphone, choose "I'll pick the groups" on the first run, create groups, drag todos between groups or into Priority by holding a row, and check them off to move them to the Done view.

The microphone button uses Apple's speech recognition to dictate a todo. It asks for the microphone and speech recognition permissions on first use, and the app keeps working if they are declined.

AI sorting is optional and uses the user's own API key from Anthropic (Claude) or OpenAI, entered in the app and stored in the iOS Keychain. The app clearly states, before the user turns it on, that the text of their todos is sent to the provider they picked. Requests go directly from the device to that provider. We operate no server and collect no data.

To test AI sorting, choose "Let AI sort it" on the first run (or Settings > AI sorting), paste a Claude or OpenAI API key, then add five or more todos. The app tidies each entry into clean todos, splits an entry that holds several, and files them into groups a moment later. Settings > Model lists the models the key can use.
```

## Releasing an update

1. Bump `version` in `app.json` and in `store.config.json`.
2. Update `releaseNotes` in `store.config.json`.
3. Build, submit and push the metadata again with the three commands above.
