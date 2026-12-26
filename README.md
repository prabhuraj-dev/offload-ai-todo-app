# Offload: The AI Todo App

A calm, glass todo list for iPhone that sorts itself.
Type or say what is on your mind, and AI turns it into clean todos, files each one into a group, and lifts what is due soon to the top.

Built with React Native, Expo and TypeScript.

## What it does

- Opens straight into a single input: type a todo and press return, or tap the microphone and say it.
- After the first todo it asks once how the list should be organized: let AI sort it, or pick groups by hand.
- With AI on, whatever you add is tidied into clean todos straight away.
  Once there are five todos it also files them into groups, and keeps filing new ones as they arrive.
- A Priority section at the top holds what needs doing soon.
- Todos are shown grouped on one board.
  Hold a row to reorder it or drag it into another group, or into Priority.
- Tap a todo to edit it, move it, or add notes to it.
  A todo with notes shows a small marker on its row.
- Checking a todo moves it to the Done view, kept in the same groups.
- Everything is stored on the device.
  There is no account and no backend.

## AI sorting

AI sorting is optional and uses the user's own API key for Claude (Anthropic) or OpenAI.
The key is stored in the iOS Keychain and requests go directly from the device to the chosen provider.

With it on, one request does all of the following for whatever was just added:

- Splits an entry that holds several todos: "buy milk, call mum and book the dentist" becomes three.
- Pulls the todos out of chatter, which matters most for dictation: "okay so, long day, but I still need to send the invoice" becomes "Send the invoice".
- Cleans up the wording and drops routing words: "work: prepare slides" becomes "Prepare slides", filed under Work.
- Files each todo into a group, reusing the groups the list already has.
- Marks a todo as Priority when it is asked for ("urgent", "priority") or due soon ("today", "this week", "soon").

An entry is saved exactly as typed the moment it is added, and replaced once AI answers.
If AI is off, has no key, or fails, the entry simply stays as typed, so nothing is ever lost.

Notes on a todo are never sent to the provider.
AI never rewords a todo that is already on the list, never re-files one that was moved by hand, and never takes a todo out of Priority.
To have AI look at existing todos again, tap the wand button above the list, pick the todos, and press Sort.
"Sort everything again" in Settings does the same for the whole list.

### Models

The default model for each provider is in the table below.
Once a key is saved, Settings > Model lists the models that key can use, fetched live from the provider, and any of them can be picked.

| Provider | Default model     | Code                                       |
| -------- | ----------------- | ------------------------------------------ |
| Claude   | `claude-opus-5-5` | [src/ai/anthropic.ts](src/ai/anthropic.ts) |
| OpenAI   | `gpt-5.4-mini`    | [src/ai/openai.ts](src/ai/openai.ts)       |

## Voice

The microphone in the composer turns speech into text with Apple's speech recognition, through `expo-speech-recognition`.
The words appear in the field as they are heard, so they can be checked or edited before the todo is added.
Recognition runs on the device where the iPhone supports that for the language, and otherwise through Apple's servers.
Voice works with or without AI.
With AI on, a spoken ramble is boiled down to its todos like any other entry.

## Priority

Priority is a flag on a todo, not a group, so a priority todo keeps its group and shows its name on the row.
Without AI, set it from the todo's edit sheet or by dragging the todo into the Priority section.
Dragging a todo back into a group takes it out of Priority.

## Without AI

Everything except tidying and automatic filing works with no API key: adding by typing or voice, groups, drag and drop, Priority and the Done view.
A list saved by an earlier version of the app is migrated on first launch.

## Run it

Requirements: Node 22 (see `.nvmrc`), Xcode with an iOS simulator, and CocoaPods.

```bash
npm install
```

```bash
npx expo run:ios
```

The app uses native modules that are not part of Expo Go, so it runs as a development build.
The first run generates the `ios` folder and compiles the app, which takes a few minutes.
After that, `npm start` is enough to reconnect.

A browser preview is available for quick layout checks with `npm run web`.
It has no Liquid Glass, haptics, dictation or Keychain, and keeps API keys in memory only.

## Install it on your own iPhone

This puts a standalone build on a phone, without the App Store.
It needs a Mac with Xcode, a USB cable and an Apple ID.

1. Connect the iPhone to the Mac with a cable, unlock it, and tap Trust when it asks.
2. On the iPhone, turn on Settings > Privacy & Security > Developer Mode, and restart when asked.
3. In Xcode, open Settings > Accounts and add your Apple ID if it is not there yet.
4. Generate the native project and open it in Xcode:

   ```bash
   npx expo prebuild -p ios
   ```

   ```bash
   xed ios
   ```

5. In Xcode, select the Offload target, open Signing & Capabilities, tick "Automatically manage signing" and choose your team.
   With a free Apple ID the team is called "Personal Team".
   If Xcode says the bundle identifier is not available, change `ios.bundleIdentifier` in `app.json` to something of your own and run the prebuild command again.
6. Close Xcode, then build and install a Release build on the phone, picking the iPhone from the list.
   Use the Node version from `.nvmrc` (run `nvm use` first), because the Expo CLI fails on older ones.

   ```bash
   npx expo run:ios --device --configuration Release
   ```

   The first build with a new Apple ID makes macOS ask, several times, whether `codesign` may use the new signing key.
   Enter the Mac's login password and choose "Always Allow" each time.
   If any of those prompts is missed, part of the app is left unsigned, the phone refuses it with "its integrity could not be verified", and the command ends with `ApplicationVerificationFailed`.
   Running the same command again fixes it.

7. The command ends with an error saying the app could not be launched because its profile is not trusted.
   That is expected the first time, and the app is installed.
   On the phone, open Settings > General > VPN & Device Management, tap the Apple ID under "Developer App" and tap Trust.
   Then open Offload from the home screen.

A Release build has the JavaScript bundled in, so it runs without the Mac.
With a free Apple ID the build expires after 7 days and has to be installed again with the command from step 6.
With a paid Apple Developer membership it lasts a year, and TestFlight is the easier route.

## Checks

```bash
npm run typecheck
```

```bash
npm run lint
```

```bash
npm test
```

## Project layout

```
src/
  App.tsx              Providers, splash handling, store hydration
  ai/                  Prompt, Claude and OpenAI clients, model lists, sorting orchestration
  components/          Glass, composer, selection bar, sheets, controls
  components/board/    The grouped list: layout maths, drag and drop, rows
  screens/             Home screen and its sheets
  lib/                 Dictation, haptics and small helpers
  store/               Zustand stores, pure list logic, Keychain access
  theme/               Colors, type scale, spacing, spring presets
assets/                Icon and splash images, generated by scripts/generate-assets.swift
docs/                  Privacy policy and App Store artwork
plugins/               Config plugins applied when the native project is generated
scripts/               Swift scripts that draw the icon, splash and App Store artwork
store.config.json      App Store listing, pushed with EAS Metadata
```

## Design notes

- Liquid Glass is used on iOS 26 and later through `expo-glass-effect`.
  Older systems get a blurred, frosted fallback.
- Real glass is reserved for floating chrome: the top bar, the composer, sheets and the status pill.
  Rows use cheap translucent fills so long lists stay smooth.
- The board is one flat list of headers and rows positioned by transforms on the UI thread.
  Dragging a row past a header is what moves it to another group, so reordering and regrouping are the same gesture.
- Animations run on the UI thread with Reanimated and respect the Reduce Motion setting.

## Shipping

Builds, uploads and the listing go through Expo's services: `eas build`, `eas submit` and `eas metadata:push`, with the listing text in [store.config.json](store.config.json).
The privacy policy is in [docs/privacy.md](docs/privacy.md).

To regenerate the icon and splash artwork:

```bash
swift scripts/generate-assets.swift
```
