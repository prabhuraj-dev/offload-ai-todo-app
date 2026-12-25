# Offload privacy policy

Last updated: December 25, 2026

Offload is a todo app for iPhone.
This policy explains what happens to your information when you use it.
The short version: your list stays on your device, and the developer of Offload never receives it.

## What Offload stores

Offload stores the following on your device only:

- The todos you write, the groups they belong to, and whether they are done.
- Your app settings, such as whether AI sorting is on.
- Your API key for Claude or OpenAI, if you add one. It is kept in the iOS Keychain, is only readable while your device is unlocked, and is not included in iCloud Keychain sync.

There is no account, no sign up, and no server operated by Offload.
The developer has no access to anything listed above.

## What leaves your device

Nothing leaves your device unless you turn on AI sorting.

AI sorting is optional and off until you choose it and add your own API key.
While it is on, Offload sends the following directly from your device to the provider you picked, over an encrypted connection:

- The text of the todos that need sorting.
- The names of your existing groups, with a few example todos from each, so new todos can be filed consistently.
- Your API key for that provider, to authorize the request.

The provider is either Anthropic (Claude) or OpenAI, whichever you selected in the app.
The request goes straight to that provider and does not pass through any server run by Offload.
The provider handles this data under its own terms and privacy policy, and under the agreement attached to your API account:

- Anthropic: https://www.anthropic.com/legal/privacy
- OpenAI: https://openai.com/policies/privacy-policy

You can turn AI sorting off at any time in Settings.
Offload then stops sending anything.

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
