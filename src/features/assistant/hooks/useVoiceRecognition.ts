import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
  type ExpoSpeechRecognitionErrorCode,
} from 'expo-speech-recognition';
import type { VoiceErrorCode, VoiceRecognitionStatus } from '../types';

export const VIETNAMESE_FOOD_CONTEXT_STRINGS = [
  'phở bò',
  'phở gà',
  'cơm trắng',
  'cơm tấm',
  'cơm tấm sườn',
  'bánh mì thịt',
  'bún bò Huế',
  'bún chả',
  'hủ tiếu',
  'thịt bò xào rau',
  'ức gà luộc',
  'cá hồi',
  'trứng luộc',
  'sữa đậu nành',
  'cà phê sữa đá',
  'gam',
  'lạng',
  'chén',
  'bát',
  'tô',
  'đĩa',
];

export type UseVoiceRecognitionOptions = {
  lang?: string;
  maxDurationMs?: number;
  contextualStrings?: string[];
  onFinalTranscript?: (transcript: string) => void;
  onInterimTranscript?: (transcript: string) => void;
};

function mapErrorCode(code?: ExpoSpeechRecognitionErrorCode): {
  errorCode: VoiceErrorCode;
  message: string;
} {
  switch (code) {
    case 'not-allowed':
      return {
        errorCode: 'permission_denied',
        message: 'Kallo chưa có quyền sử dụng micro hoặc nhận diện giọng nói.',
      };
    case 'service-not-allowed':
    case 'language-not-supported':
      return {
        errorCode: 'not_available',
        message: 'Thiết bị chưa hỗ trợ nhận diện giọng nói tiếng Việt. Bạn có thể nhập văn bản bên dưới.',
      };
    case 'no-speech':
    case 'speech-timeout':
      return {
        errorCode: 'no_speech',
        message: 'Không nghe rõ giọng nói. Bạn hãy nói gần micro hơn rồi thử lại nhé.',
      };
    case 'network':
      return {
        errorCode: 'network',
        message: 'Cần kết nối mạng ổn định để nhận diện giọng nói. Bạn thử lại nhé.',
      };
    case 'audio-capture':
    case 'busy':
    case 'interrupted':
      return {
        errorCode: 'audio_capture',
        message: 'Micro đang bận hoặc bị gián đoạn. Vui lòng thử ghi âm lại.',
      };
    default:
      return {
        errorCode: 'unknown',
        message: 'Không nhận diện được giọng nói lúc này. Bạn có thể thử lại hoặc nhập trực tiếp.',
      };
  }
}

function checkAvailabilitySafe(): boolean {
  try {
    if (!ExpoSpeechRecognitionModule || typeof ExpoSpeechRecognitionModule.isRecognitionAvailable !== 'function') {
      return false;
    }
    return Boolean(ExpoSpeechRecognitionModule.isRecognitionAvailable());
  } catch {
    return false;
  }
}

export function useVoiceRecognition(options: UseVoiceRecognitionOptions = {}) {
  const {
    lang = 'vi-VN',
    maxDurationMs = 30_000,
    contextualStrings,
    onFinalTranscript,
    onInterimTranscript,
  } = options;

  const [isAvailable, setIsAvailable] = useState<boolean>(() => checkAvailabilitySafe());
  const [status, setStatus] = useState<VoiceRecognitionStatus>('idle');
  const [transcript, setTranscript] = useState('');
  const [isFinal, setIsFinal] = useState(false);
  const [volumeLevel, setVolumeLevel] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorCode, setErrorCode] = useState<VoiceErrorCode | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [canOpenSettings, setCanOpenSettings] = useState(false);

  const isListeningRef = useRef(false);
  const latestTranscriptRef = useRef('');
  const finalizedRef = useRef(false);
  const abortedRef = useRef(false);
  const onFinalRef = useRef(onFinalTranscript);
  const onInterimRef = useRef(onInterimTranscript);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  onFinalRef.current = onFinalTranscript;
  onInterimRef.current = onInterimTranscript;

  const clearTimers = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (tickerRef.current) {
      clearInterval(tickerRef.current);
      tickerRef.current = null;
    }
  }, []);

  useEffect(() => {
    setIsAvailable(checkAvailabilitySafe());
  }, []);

  useSpeechRecognitionEvent('start', () => {
    isListeningRef.current = true;
    finalizedRef.current = false;
    abortedRef.current = false;
    setStatus('listening');
    setIsFinal(false);
    setErrorCode(null);
    setErrorMessage(null);
    setElapsedSec(0);

    clearTimers();
    const startedAt = Date.now();
    tickerRef.current = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);
    timeoutRef.current = setTimeout(() => {
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch {
        // Ignore stop errors on timeout
      }
    }, maxDurationMs);
  });

  useSpeechRecognitionEvent('result', (event) => {
    if (abortedRef.current) return;
    const text = event.results?.[0]?.transcript?.trim() ?? '';
    if (!text) return;

    latestTranscriptRef.current = text;
    setTranscript(text);

    if (event.isFinal) {
      setIsFinal(true);
      if (!finalizedRef.current) {
        finalizedRef.current = true;
        onFinalRef.current?.(text);
      }
    } else {
      onInterimRef.current?.(text);
    }
  });

  useSpeechRecognitionEvent('volumechange', (event) => {
    if (!isListeningRef.current) return;
    const raw = typeof event.value === 'number' ? event.value : -2;
    const normalized = Math.max(0, Math.min(1, (raw + 2) / 12));
    setVolumeLevel(normalized);
  });

  useSpeechRecognitionEvent('error', (event) => {
    clearTimers();
    isListeningRef.current = false;
    setVolumeLevel(0);

    if (event.error === 'aborted' || abortedRef.current) {
      setStatus('idle');
      return;
    }

    // If user already spoke something before a trailing timeout/no-speech, finalize it gracefully
    if (
      (event.error === 'no-speech' || event.error === 'speech-timeout') &&
      latestTranscriptRef.current.trim().length > 0 &&
      !finalizedRef.current
    ) {
      finalizedRef.current = true;
      setIsFinal(true);
      setStatus('idle');
      onFinalRef.current?.(latestTranscriptRef.current.trim());
      return;
    }

    const mapped = mapErrorCode(event.error);
    setErrorCode(mapped.errorCode);
    setErrorMessage(mapped.message);
    setCanOpenSettings(mapped.errorCode === 'permission_denied' && Platform.OS !== 'web');
    setStatus('error');
  });

  useSpeechRecognitionEvent('end', () => {
    clearTimers();
    isListeningRef.current = false;
    setVolumeLevel(0);
    setStatus((current) => (current === 'error' ? 'error' : 'idle'));

    if (!abortedRef.current && !finalizedRef.current && latestTranscriptRef.current.trim()) {
      finalizedRef.current = true;
      setIsFinal(true);
      onFinalRef.current?.(latestTranscriptRef.current.trim());
    }
  });

  useEffect(() => {
    return () => {
      clearTimers();
      if (isListeningRef.current) {
        abortedRef.current = true;
        try {
          ExpoSpeechRecognitionModule.abort();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, [clearTimers]);

  const start = useCallback(async () => {
    if (isListeningRef.current) return;

    const available = checkAvailabilitySafe();
    setIsAvailable(available);
    if (!available) {
      setErrorCode('not_available');
      setErrorMessage(
        Platform.OS === 'web'
          ? 'Trình duyệt này chưa hỗ trợ nhận diện giọng nói. Hãy dùng Chrome/Edge hoặc nhập trực tiếp.'
          : 'Thiết bị chưa hỗ trợ nhận diện giọng nói (hoặc cần bản Dev Build). Bạn có thể nhập món trực tiếp.'
      );
      setCanOpenSettings(false);
      setStatus('error');
      return;
    }

    setStatus('requesting_permission');
    setErrorCode(null);
    setErrorMessage(null);
    setCanOpenSettings(false);

    try {
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        setErrorCode('permission_denied');
        setErrorMessage('Bạn cần cấp quyền Micro và Nhận diện giọng nói để sử dụng tính năng này.');
        setCanOpenSettings(Platform.OS !== 'web' && perm.canAskAgain === false);
        setStatus('error');
        return;
      }

      latestTranscriptRef.current = '';
      finalizedRef.current = false;
      abortedRef.current = false;
      setTranscript('');
      setIsFinal(false);
      setVolumeLevel(0.15);

      ExpoSpeechRecognitionModule.start({
        lang,
        interimResults: true,
        maxAlternatives: 1,
        continuous: false,
        addsPunctuation: true,
        contextualStrings,
        volumeChangeEventOptions: {
          enabled: true,
          intervalMillis: 120,
        },
      });
    } catch {
      setErrorCode('not_available');
      setErrorMessage(
        'Không thể khởi động nhận diện giọng nói. Vui lòng kiểm tra quyền micro hoặc nhập trực tiếp.'
      );
      setStatus('error');
    }
  }, [contextualStrings, lang]);

  const stop = useCallback(() => {
    clearTimers();
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {
      isListeningRef.current = false;
      setStatus('idle');
    }
  }, [clearTimers]);

  const abort = useCallback(() => {
    clearTimers();
    abortedRef.current = true;
    isListeningRef.current = false;
    setVolumeLevel(0);
    setStatus('idle');
    try {
      ExpoSpeechRecognitionModule.abort();
    } catch {
      // Ignore abort errors
    }
  }, [clearTimers]);

  const reset = useCallback(() => {
    latestTranscriptRef.current = '';
    finalizedRef.current = false;
    abortedRef.current = false;
    setTranscript('');
    setIsFinal(false);
    setErrorCode(null);
    setErrorMessage(null);
    setCanOpenSettings(false);
    setElapsedSec(0);
    if (!isListeningRef.current) {
      setStatus('idle');
    }
  }, []);

  const openAppSettings = useCallback(() => {
    void Linking.openSettings().catch(() => undefined);
  }, []);

  return {
    isAvailable,
    status,
    isListening: status === 'listening',
    isRequestingPermission: status === 'requesting_permission',
    transcript,
    isFinal,
    volumeLevel,
    elapsedSec,
    errorCode,
    errorMessage,
    canOpenSettings,
    start,
    stop,
    abort,
    reset,
    openAppSettings,
  };
}
