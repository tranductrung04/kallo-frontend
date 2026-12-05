import React, {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
  type GestureResponderEvent,
  type KeyboardAvoidingViewProps,
  type KeyboardEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface KeyboardScrollContextValue {
  scrollToFocusedInput: () => void;
}

const KeyboardScrollContext = createContext<KeyboardScrollContextValue | null>(null);

export function useKeyboardScroll(): KeyboardScrollContextValue | null {
  return useContext(KeyboardScrollContext);
}

/**
 * Returns the current soft keyboard height in dp (0 when hidden).
 */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e: KeyboardEvent) => {
      setHeight(e.endCoordinates?.height ?? 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return height;
}

export interface KeyboardSafeViewProps extends KeyboardAvoidingViewProps {
  /**
   * Set to true when the screen is rendered inside a React Navigation stack
   * with a visible native header so keyboardVerticalOffset accounts for it.
   */
  hasHeader?: boolean;
  /**
   * Explicit height of any custom header rendered ABOVE this view.
   * Overrides hasHeader when provided.
   */
  headerHeight?: number;
}

/**
 * Cross-platform KeyboardAvoidingView that works on both iOS and Android
 * (including Android 15+ edge-to-edge where windowSoftInputMode="adjustResize"
 * alone does not resize the viewport).
 */
export function KeyboardSafeView({
  behavior = 'padding',
  hasHeader = false,
  headerHeight,
  keyboardVerticalOffset,
  style,
  children,
  ...rest
}: KeyboardSafeViewProps) {
  const insets = useSafeAreaInsets();
  const resolvedOffset =
    keyboardVerticalOffset !== undefined
      ? keyboardVerticalOffset
      : headerHeight !== undefined
        ? headerHeight
        : hasHeader
          ? insets.top + (Platform.OS === 'ios' ? 44 : 56)
          : 0;

  return (
    <KeyboardAvoidingView
      behavior={behavior}
      keyboardVerticalOffset={resolvedOffset}
      style={style}
      {...rest}
    >
      {children}
    </KeyboardAvoidingView>
  );
}

export interface KeyboardAwareScrollViewProps extends ScrollViewProps {
  /**
   * Extra vertical breathing room (in dp) kept below the focused input
   * and above the top edge of the soft keyboard. Defaults to 28.
   */
  extraScrollHeight?: number;
}

type MeasurableInput = {
  measureInWindow?: (
    callback: (x: number, y: number, width: number, height: number) => void,
  ) => void;
};

/**
 * Drop-in ScrollView replacement that automatically scrolls any focused
 * TextInput / AppInput above the soft keyboard on both iOS and Android.
 */
export const KeyboardAwareScrollView = forwardRef<ScrollView, KeyboardAwareScrollViewProps>(
  function KeyboardAwareScrollView(
    {
      extraScrollHeight = 28,
      keyboardShouldPersistTaps = 'handled',
      scrollEventThrottle = 16,
      onScroll,
      onTouchEndCapture,
      children,
      ...rest
    },
    forwardedRef,
  ) {
    const internalRef = useRef<ScrollView | null>(null);
    const scrollYRef = useRef(0);
    const keyboardTopRef = useRef(0);
    const lastScrolledInputRef = useRef<unknown>(null);
    const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

    useImperativeHandle(forwardedRef, () => internalRef.current as ScrollView);

    const clearTimers = useCallback(() => {
      for (const id of timersRef.current) {
        clearTimeout(id);
      }
      timersRef.current = [];
    }, []);

    const scrollToFocused = useCallback(
      (force = false) => {
        const keyboardTop = keyboardTopRef.current;
        if (keyboardTop <= 0) return;

        const state = TextInput.State as unknown as {
          currentlyFocusedInput?: () => MeasurableInput | null;
        };
        const focused = state?.currentlyFocusedInput?.();
        if (!focused || typeof focused.measureInWindow !== 'function') return;

        if (!force && focused === lastScrolledInputRef.current) return;

        const scrollNode = internalRef.current as unknown as MeasurableInput | null;
        if (!scrollNode || typeof scrollNode.measureInWindow !== 'function') return;

        scrollNode.measureInWindow((_sx, svY, _sw, svH) => {
          if (!svH || svH <= 0) return;
          focused.measureInWindow?.((_ix, inputY, _iw, inputH) => {
            if (!inputH || inputH <= 0) return;
            const inputBottom = inputY + inputH + extraScrollHeight;
            if (inputBottom > keyboardTop) {
              const overlap = inputBottom - keyboardTop;
              lastScrolledInputRef.current = focused;
              internalRef.current?.scrollTo({
                y: Math.max(0, scrollYRef.current + overlap),
                animated: true,
              });
            } else if (inputY < svY) {
              lastScrolledInputRef.current = focused;
              internalRef.current?.scrollTo({
                y: Math.max(0, scrollYRef.current - (svY - inputY) - 16),
                animated: true,
              });
            }
          });
        });
      },
      [extraScrollHeight],
    );

    const scheduleScroll = useCallback(
      (force: boolean) => {
        clearTimers();
        timersRef.current.push(setTimeout(() => scrollToFocused(force), 90));
        if (Platform.OS === 'android') {
          timersRef.current.push(setTimeout(() => scrollToFocused(true), 260));
        }
      },
      [clearTimers, scrollToFocused],
    );

    useEffect(() => {
      const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
      const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

      const showSub = Keyboard.addListener(showEvent, (e: KeyboardEvent) => {
        const screenY = e.endCoordinates?.screenY ?? 0;
        if (screenY > 0) {
          keyboardTopRef.current = screenY;
          scheduleScroll(true);
        }
      });

      const hideSub = Keyboard.addListener(hideEvent, () => {
        keyboardTopRef.current = 0;
        lastScrolledInputRef.current = null;
        clearTimers();
      });

      return () => {
        showSub.remove();
        hideSub.remove();
        clearTimers();
      };
    }, [clearTimers, scheduleScroll]);

    const handleScroll = useCallback(
      (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        scrollYRef.current = event.nativeEvent.contentOffset.y;
        onScroll?.(event);
      },
      [onScroll],
    );

    const handleTouchEndCapture = useCallback(
      (event: GestureResponderEvent) => {
        if (keyboardTopRef.current > 0) {
          timersRef.current.push(setTimeout(() => scrollToFocused(false), 120));
        }
        onTouchEndCapture?.(event);
      },
      [onTouchEndCapture, scrollToFocused],
    );

    const contextValue = useMemo<KeyboardScrollContextValue>(
      () => ({
        scrollToFocusedInput: () => {
          if (keyboardTopRef.current > 0) {
            scheduleScroll(true);
          }
        },
      }),
      [scheduleScroll],
    );

    return (
      <KeyboardScrollContext.Provider value={contextValue}>
        <ScrollView
          ref={internalRef}
          keyboardShouldPersistTaps={keyboardShouldPersistTaps}
          scrollEventThrottle={scrollEventThrottle}
          onScroll={handleScroll}
          onTouchEndCapture={handleTouchEndCapture}
          {...rest}
        >
          {children}
        </ScrollView>
      </KeyboardScrollContext.Provider>
    );
  },
);
