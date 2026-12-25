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
A ready set is in `docs/screenshots/`:

- `iphone-6.9/` holds the seven screenshots at 1320 x 2868, the size App Store Connect asks for.
- `iphone-6.3/` holds the same screenshots at 1206 x 2622, exactly as the simulator rendered them.

The 6.9 inch set is the 6.3 inch capture scaled up by 9 percent, because the test simulator was a 6.3 inch iPhone.
For pixel-exact 6.9 inch screenshots, run the app in an iPhone Pro Max simulator and capture again with Cmd+S.
All files are opaque PNGs, since App Store Connect rejects screenshots with transparency.

1. `01-board.png` - the board in light mode with four groups of todos.
2. `02-composer.png` - a todo being typed with the keyboard up.
3. `03-sorting.png` - the "Sorting with Claude" pill while AI files a new todo.
4. `04-drag.png` - a todo lifted mid-drag between two groups.
5. `05-done.png` - the Done view.
6. `06-dark.png` - the board in dark mode.
7. `07-settings.png` - Settings, with AI sorting and groups.

The app is iPhone only, so no iPad screenshots are needed.

These screenshots were taken before voice input and the Priority section were added.
The composer now shows a microphone and the board has a Priority section at the top, so capture the set again before submitting an update.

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
