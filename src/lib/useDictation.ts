import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type SharedValue, useSharedValue, withTiming } from 'react-native-reanimated';

import { haptics } from './haptics';
import { deviceLanguage, FALLBACK_LANGUAGE, pickLanguage } from './speechLanguage';

/** Why dictation could not run. `denied` can only be fixed in the system Settings. */
export type DictationProblem = 'denied' | 'unavailable' | 'failed';

export interface Dictation {
  listening: boolean;
  /** How loud the voice is right now, from 0 to 1. Lives on the UI thread, for animation. */
  level: SharedValue<number>;
  problem: DictationProblem | null;
  /** Starts listening. What is heard is appended to `base`, the text already in the field. */
  start: (base: string) => Promise<void>;
  /** Stops listening and keeps what was heard. */
  stop: () => void;
  /** Stops listening and reports nothing more, for when the text is submitted or cleared. */
  cancel: () => void;
  dismissProblem: () => void;
}

/** Long enough to pause for thought between two todos, short enough not to feel stuck. */
const SILENCE_AFTER_SPEECH_MS = 3200;
const SILENCE_BEFORE_SPEECH_MS = 8000;
const END_WAIT_MS = 700;

function joinSpeech(...parts: string[]): string {
  return parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ');
}

/**
 * Speech to text for the composer, using the system recognizer.
 *
 * Recognition stays on the device wherever the device supports that for the
 * language. It keeps listening across pauses, so several todos can be spoken in
 * one go, and ends by itself after a few seconds of silence.
 */
export function useDictation(onText: (text: string) => void): Dictation {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<DictationProblem | null>(null);
  const level = useSharedValue(0);

  // The recognizer reports each stretch of speech separately: `committed` holds
  // the finished stretches and `interim` the one still being heard.
  const heard = useRef({ base: '', committed: '', interim: '', lastFinal: '' });
  const attempt = useRef({ lang: FALLBACK_LANGUAGE, onDevice: false, retried: false });
  const active = useRef(false);
  // A session that failed for a fixable reason is started again once it has reported its end.
  const retrying = useRef(false);
  const silence = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endWatch = useRef<ReturnType<typeof setTimeout> | null>(null);
  const report = useRef(onText);
  useEffect(() => {
    report.current = onText;
  }, [onText]);

  const clearSilence = () => {
    if (silence.current) clearTimeout(silence.current);
    silence.current = null;
  };

  const waitForSilence = (ms: number) => {
    clearSilence();
    silence.current = setTimeout(() => {
      if (active.current) ExpoSpeechRecognitionModule.stop();
    }, ms);
  };

  const begin = () => {
    ExpoSpeechRecognitionModule.start({
      lang: attempt.current.lang,
      interimResults: true,
      continuous: true,
      maxAlternatives: 1,
      addsPunctuation: true,
      iosTaskHint: 'dictation',
      requiresOnDeviceRecognition: attempt.current.onDevice,
      volumeChangeEventOptions: { enabled: true, intervalMillis: 80 },
    });
  };

  useSpeechRecognitionEvent('start', () => {
    setListening(true);
    waitForSilence(SILENCE_BEFORE_SPEECH_MS);
  });

  const finish = () => {
    clearSilence();
    if (endWatch.current) clearTimeout(endWatch.current);
    endWatch.current = null;
    if (retrying.current) {
      retrying.current = false;
      begin();
      return;
    }
    active.current = false;
    setListening(false);
    level.set(withTiming(0, { duration: 180 }));
  };

  useSpeechRecognitionEvent('end', finish);

  useSpeechRecognitionEvent('result', (event) => {
    if (!active.current) return;
    const transcript = event.results[0]?.transcript ?? '';
    const state = heard.current;
    if (event.isFinal) {
      // A closing result can arrive empty: what was last heard is then the final wording.
      const final = (transcript || state.interim).trim();
      // The recognizer can repeat its last finished stretch when the session closes.
      const repeat = state.interim === '' && final === state.lastFinal;
      if (final && !repeat) {
        state.committed = joinSpeech(state.committed, final);
        state.lastFinal = final;
      }
      state.interim = '';
    } else {
      state.interim = transcript;
    }
    report.current(joinSpeech(state.base, state.committed, state.interim));
    waitForSilence(SILENCE_AFTER_SPEECH_MS);
  });

  useSpeechRecognitionEvent('volumechange', (event) => {
    // Reported from -2 to 10, where anything below 0 is inaudible.
    level.set(withTiming(Math.min(1, Math.max(0, event.value / 8)), { duration: 80 }));
  });

  useSpeechRecognitionEvent('error', (event) => {
    if (!active.current) return;
    // A session that fails while starting does not always report its end. Do not wait for it forever.
    if (endWatch.current) clearTimeout(endWatch.current);
    endWatch.current = setTimeout(finish, END_WAIT_MS);
    const tried = attempt.current;
    // Stopping by hand, or saying nothing, is not a failure.
    if (event.error === 'aborted' || event.error === 'no-speech' || event.error === 'speech-timeout') return;

    // The device's language, or keeping it on the device, may not be supported. Try once more without.
    const languageMissing = event.error === 'language-not-supported' && tried.lang !== FALLBACK_LANGUAGE;
    const onDeviceMissing =
      tried.onDevice && (event.error === 'not-allowed' || event.error === 'service-not-allowed');
    if (!tried.retried && (languageMissing || onDeviceMissing)) {
      attempt.current = {
        lang: languageMissing ? FALLBACK_LANGUAGE : tried.lang,
        onDevice: languageMissing ? tried.onDevice : false,
        retried: true,
      };
      // The failed session still has to report its end before a new one can start.
      retrying.current = true;
      return;
    }
    haptics.error();
    setProblem(event.error === 'not-allowed' || event.error === 'service-not-allowed' ? 'denied' : 'failed');
  });

  const start = useCallback(async (base: string) => {
    if (active.current) return;
    // Claimed before the first wait, so a second tap cannot start a second session.
    active.current = true;
    setProblem(null);
    try {
      const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        active.current = false;
        haptics.error();
        setProblem('denied');
        return;
      }
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
        active.current = false;
        haptics.error();
        setProblem('unavailable');
        return;
      }
      heard.current = { base, committed: '', interim: '', lastFinal: '' };
      retrying.current = false;
      const supported = await ExpoSpeechRecognitionModule.getSupportedLocales({})
        .then((result) => result.locales)
        .catch(() => []);
      attempt.current = {
        lang: pickLanguage(deviceLanguage(), supported),
        onDevice: ExpoSpeechRecognitionModule.supportsOnDeviceRecognition(),
        retried: false,
      };
      // Cancelled while the permission sheet was up.
      if (!active.current) return;
      haptics.medium();
      begin();
    } catch {
      active.current = false;
      haptics.error();
      setProblem('failed');
    }
  }, []);

  const stop = useCallback(() => {
    if (!active.current) return;
    haptics.light();
    ExpoSpeechRecognitionModule.stop();
  }, []);

  const cancel = useCallback(() => {
    if (!active.current) return;
    active.current = false;
    retrying.current = false;
    ExpoSpeechRecognitionModule.abort();
  }, []);

  const dismissProblem = useCallback(() => setProblem(null), []);

  // Never leave the microphone open behind a screen that is gone.
  useEffect(
    () => () => {
      if (silence.current) clearTimeout(silence.current);
      if (endWatch.current) clearTimeout(endWatch.current);
      ExpoSpeechRecognitionModule.abort();
    },
    [],
  );

  return { listening, level, problem, start, stop, cancel, dismissProblem };
}
