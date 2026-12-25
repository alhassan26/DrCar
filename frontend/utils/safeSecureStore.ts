import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const isWeb = Platform.OS === 'web';
const memoryStore = new Map<string, string | null>();

const getBrowserStorage = (): Storage | null => {
  if (!isWeb) {
    return null;
  }

  if (typeof window !== 'undefined') {
    try {
      return window.localStorage;
    } catch {
      try {
        return window.sessionStorage;
      } catch {
        return null;
      }
    }
  }

  return null;
};

const browserStorage = getBrowserStorage();

async function getItemAsync(key: string): Promise<string | null> {
  if (!isWeb) {
    return SecureStore.getItemAsync(key);
  }

  if (browserStorage) {
    return browserStorage.getItem(key);
  }

  return memoryStore.get(key) ?? null;
}

async function setItemAsync(key: string, value: string): Promise<void> {
  if (!isWeb) {
    await SecureStore.setItemAsync(key, value);
    return;
  }

  if (browserStorage) {
    browserStorage.setItem(key, value);
    return;
  }

  memoryStore.set(key, value);
}

async function deleteItemAsync(key: string): Promise<void> {
  if (!isWeb) {
    await SecureStore.deleteItemAsync(key);
    return;
  }

  if (browserStorage) {
    browserStorage.removeItem(key);
    return;
  }

  memoryStore.delete(key);
}

export const safeSecureStore = {
  getItemAsync,
  setItemAsync,
  deleteItemAsync,
};

export default safeSecureStore;
