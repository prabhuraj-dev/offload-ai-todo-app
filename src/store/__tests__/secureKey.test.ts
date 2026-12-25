import AsyncStorage from '@react-native-async-storage/async-storage';

import { forgetKeysFromPreviousInstall, getApiKey, setApiKey } from '../secureKey';

describe('forgetKeysFromPreviousInstall', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('drops keys left in the Keychain by an earlier install', async () => {
    await setApiKey('anthropic', 'left-behind');
    await setApiKey('openai', 'left-behind');

    await forgetKeysFromPreviousInstall();

    expect(await getApiKey('anthropic')).toBeNull();
    expect(await getApiKey('openai')).toBeNull();
  });

  it('keeps keys on every later launch of the same install', async () => {
    await forgetKeysFromPreviousInstall();
    await setApiKey('anthropic', 'saved');

    await forgetKeysFromPreviousInstall();

    expect(await getApiKey('anthropic')).toBe('saved');
  });
});
