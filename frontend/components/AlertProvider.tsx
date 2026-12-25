import React, { useEffect, useState, PropsWithChildren } from 'react';
import { Modal, View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { CustomAlert, AlertPayload } from './CustomAlert';
import { useTheme } from '../contexts/ThemeContext';

// Prevent infinite spinners by timing out long async handlers
const DEFAULT_BUTTON_TIMEOUT_MS = 12000;
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = setTimeout(() => {
      const err: any = new Error('CustomAlert button timed out');
      err.__isTimeout = true;
      reject(err);
    }, ms);
    promise.then(
      (v) => { clearTimeout(id); resolve(v); },
      (e) => { clearTimeout(id); reject(e); }
    );
  });
}

export const AlertProvider = ({ children }: PropsWithChildren) => {
  const [alertData, setAlertData] = useState<AlertPayload | null>(null);
  const overlayOpacity = useSharedValue(0);
  const scale = useSharedValue(0.95);
  const { colors, isDark } = useTheme();
  const styles = React.useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittingIndex, setSubmittingIndex] = useState<number | null>(null);

  useEffect(() => {
    const unsubscribe = CustomAlert.subscribe((data) => setAlertData(data));
    return () => {
      // Ensure cleanup returns void (ignore boolean from Set.delete)
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (alertData) {
      overlayOpacity.value = withTiming(1, { duration: 250, easing: Easing.out(Easing.ease) });
      // Open instantly without scale animation to avoid bounce
      scale.value = 1;
    } else {
      overlayOpacity.value = withTiming(0, { duration: 200, easing: Easing.in(Easing.ease) });
      scale.value = withTiming(0.95, { duration: 200, easing: Easing.in(Easing.ease) });
    }
  }, [alertData, overlayOpacity, scale]);

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const popupStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const closeAlert = () => setAlertData(null);

  return (
    <>
      {children}
      <Modal transparent visible={!!alertData} animationType="none" onRequestClose={closeAlert}>
        <Animated.View style={[styles.overlay, overlayStyle]}> 
          <Animated.View style={[styles.popup, popupStyle]}>
            {!!alertData?.title && <Text style={styles.title}>{alertData.title}</Text>}
            {!!alertData?.message && <Text style={styles.message}>{alertData.message}</Text>}

            <View style={styles.buttonRow}>
              {(alertData?.buttons || [{ text: 'OK' }]).map((btn, idx) => {
                const label = btn.text || '';
                const lower = label.toLowerCase();
                const inferredCancel = lower.includes('cancel');
                const inferredDestructive = /delete|remove|logout|clear/.test(lower);
                const role: 'cancel' | 'destructive' | 'default' = btn.role
                  ? btn.role
                  : inferredCancel
                  ? 'cancel'
                  : inferredDestructive
                  ? 'destructive'
                  : 'default';
                return (
                  <Pressable
                    key={idx}
                    style={[
                      styles.button,
                      role === 'cancel' ? styles.cancel : role === 'destructive' ? styles.destructive : styles.ok,
                      isSubmitting && styles.buttonDisabled,
                    ]}
                    disabled={isSubmitting}
                    onPress={async () => {
                      try {
                        const ret = btn.onPress?.();
                        if (ret && typeof (ret as any).then === 'function') {
                          setIsSubmitting(true);
                          setSubmittingIndex(idx);
                          try {
                            await withTimeout(ret as Promise<any>, DEFAULT_BUTTON_TIMEOUT_MS);
                            closeAlert();
                          } catch (e: any) {
                            if (e?.__isTimeout) {
                              if (__DEV__) console.warn('CustomAlert button timed out');
                              // Keep alert open and allow user to retry/cancel
                            } else {
                              if (__DEV__) console.warn('Alert button async error', e);
                              closeAlert();
                            }
                          } finally {
                            setIsSubmitting(false);
                            setSubmittingIndex(null);
                          }
                        } else {
                          closeAlert();
                        }
                      } catch (e) {
                        if (__DEV__) console.warn('Alert button error', e);
                        closeAlert();
                      }
                    }}
                  >
                    {isSubmitting && submittingIndex === idx ? (
                      <ActivityIndicator size="small" color={role === 'cancel' ? colors.text : '#fff'} />
                    ) : (
                      <Text style={role === 'cancel' ? styles.cancelText : role === 'destructive' ? styles.destructiveText : styles.okText}>{btn.text}</Text>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>
        </Animated.View>
      </Modal>
    </>
  );
};

function createStyles(colors: any, isDark: boolean) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: isDark ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.45)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    popup: {
      width: '88%',
      backgroundColor: colors.card,
      borderRadius: 16,
      padding: 24,
      alignItems: 'center',
      elevation: 10,
    },
    title: {
      fontSize: 20,
      fontWeight: 'bold',
      marginBottom: 10,
      color: colors.text,
    },
    message: {
      fontSize: 16,
      textAlign: 'center',
      color: colors.textSecondary,
      marginBottom: 20,
    },
    buttonRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      width: '100%',
    },
    button: {
      flex: 1,
      paddingVertical: 12,
      marginHorizontal: 6,
      borderRadius: 10,
      alignItems: 'center',
    },
    buttonDisabled: {
      opacity: 0.7,
    },
    cancel: {
      backgroundColor: isDark ? '#1F1F33' : '#F3F4F6',
      borderWidth: 1,
      borderColor: colors.border,
    },
    ok: {
      backgroundColor: colors.primary,
    },
    destructive: {
      backgroundColor: colors.error,
    },
    cancelText: {
      color: colors.text,
      fontWeight: '600',
    },
    okText: {
      color: '#fff',
      fontWeight: '600',
    },
    destructiveText: {
      color: '#fff',
      fontWeight: '600',
    },
  });
}
