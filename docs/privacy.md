# Offload privacy policy

Last updated: December 26, 2026

Offload is a todo app for iPhone.
This policy explains what happens to your information when you use it.
The short version: your list stays on your device, and the developer of Offload never receives it.

## What Offload stores

Offload stores the following on your device only:

- The todos you write, any notes you add to them, the groups they belong to, and whether they are done.
- Your app settings, such as whether AI sorting is on and which model it uses.
- Your API key for Claude or OpenAI, if you add one. It is kept in the iOS Keychain, is only readable while your device is unlocked, and is not included in iCloud Keychain sync.

There is no account, no sign up, and no server operated by Offload.
The developer has no access to anything listed above.

If you back up your iPhone, to iCloud or to a computer, iOS includes Offload's list and settings in that backup, as it does for other apps.
The backup belongs to you and is handled by Apple under your Apple Account.
Your API key is tied to this device and is not restored onto another one.

## What leaves your device

Nothing leaves your device unless you turn on AI sorting or use dictation.

### AI sorting

AI sorting is optional and off until you choose it and add your own API key.
While it is on, Offload sends the following directly from your device to the provider you picked, over an encrypted connection:

- The text of what you add, so it can be turned into clean todos, and the text of the todos that need sorting.
- The names of your existing groups, with a few example todos from each, so new todos can be filed consistently.
- Today's date, so that words like "tomorrow" can be understood.
- Your API key for that provider, to authorize the request.

Your key is also used to ask the provider which models it can use, when you open the model list in Settings.

Notes you add to a todo are never sent.

The provider is either Anthropic (Claude) or OpenAI, whichever you selected in the app.
The request goes straight to that provider and does not pass through any server run by Offload.
The provider handles this data under its own terms and privacy policy, and under the agreement attached to your API account:

- Anthropic: https://www.anthropic.com/legal/privacy
- OpenAI: https://openai.com/policies/privacy-policy

You can turn AI sorting off at any time in Settings.
Offload then stops sending anything.

### Dictation

Dictation is optional.
It only runs while you have tapped the microphone in the app, and iOS asks for your permission the first time.

Offload uses the speech recognition built into iOS, which is provided by Apple.
Where your iPhone supports on-device recognition for your language, the audio is processed on the device.
Otherwise iOS sends the audio to Apple to be turned into text, under Apple's privacy policy: https://www.apple.com/legal/privacy/

Offload does not record, store or keep the audio.
It only receives the resulting text, which goes into the todo field for you to review.
The developer never receives the audio or the text.
You can withdraw the microphone and speech recognition permissions at any time in the iOS Settings app.

## What Offload does not do

- It does not collect analytics or usage data.
- It does not show ads.
- It does not track you across apps or websites.
- It does not share or sell your information to anyone.

## Deleting your data

You can delete any todo or group in the app.
Settings has an "Erase everything" option that deletes every todo, every group and your saved API keys from the device.
Deleting the app also removes its stored list and settings.

## Children

Offload is a general purpose productivity app and is not directed at children.
It does not knowingly collect personal information from anyone.

## Changes to this policy

If this policy changes, the updated version will be published at this address with a new date at the top.

## Contact

Questions about this policy can be raised at https://github.com/prabhuraj-dev/offload-ai-todo-app/issues.
