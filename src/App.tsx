import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useSyncExternalStore } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuroraBackground } from './components/AuroraBackground';
import { HomeScreen } from './screens/HomeScreen';
import { useAiStore } from './store/aiStore';
import { useTodoStore } from './store/todoStore';

// Hold the splash until the saved list is in memory, so the first frame is the real one.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const subscribeToHydration = (onChange: () => void) => useTodoStore.persist.onFinishHydration(onChange);
const hasHydrated = () => useTodoStore.persist.hasHydrated();

function useHydrated(): boolean {
  return useSyncExternalStore(subscribeToHydration, hasHydrated, hasHydrated);
}

export default function App() {
  const hydrated = useHydrated();

  useEffect(() => {
    void useAiStore.getState().loadKeys();
  }, []);

  useEffect(() => {
    if (hydrated) void SplashScreen.hideAsync().catch(() => undefined);
  }, [hydrated]);

  return (
    <GestureHandlerRootView style={styles.root}>
      <KeyboardProvider>
        <SafeAreaProvider>
          <AuroraBackground />
          {hydrated ? <HomeScreen /> : null}
          <StatusBar style="auto" />
        </SafeAreaProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
