import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { AiProvider } from './types';

const keyName = (provider: AiProvider) => `offload.apikey.${provider}`;

// The web build exists only as a development preview. It keeps keys in memory
// so nothing sensitive is ever written to browser storage.
const memory = new Map<string, string>();
const native = Platform.OS !== 'web';

const options: SecureStore.SecureStoreOptions = {
  // Never synced to iCloud Keychain and never restored onto another device.
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export async function getApiKey(provider: AiProvider): Promise<string | null> {
  if (!native) return memory.get(keyName(provider)) ?? null;
  return SecureStore.getItemAsync(keyName(provider), options);
}

export async function setApiKey(provider: AiProvider, value: string): Promise<void> {
  if (!native) {
    memory.set(keyName(provider), value);
    return;
  }
  await SecureStore.setItemAsync(keyName(provider), value, options);
}

export async function deleteApiKey(provider: AiProvider): Promise<void> {
  if (!native) {
    memory.delete(keyName(provider));
    return;
  }
  await SecureStore.deleteItemAsync(keyName(provider), options);
}

const INSTALL_MARKER = 'offload.installed.v1';

/**
 * iOS keeps Keychain items when an app is deleted, while the rest of its data
 * goes. On the first launch of a fresh install, drop any key a previous install
 * left behind, so deleting the app really does forget everything.
 */
export async function forgetKeysFromPreviousInstall(): Promise<void> {
  if (!native) return;
  if (await AsyncStorage.getItem(INSTALL_MARKER)) return;
  await Promise.all([deleteApiKey('anthropic'), deleteApiKey('openai')]);
  await AsyncStorage.setItem(INSTALL_MARKER, '1');
}
