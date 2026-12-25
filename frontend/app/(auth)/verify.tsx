import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import useKeyboardAwareConfig from '../../hooks/useKeyboardAwareConfig';
import { router, useNavigation } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import VerificationCodeInput from '../../components/ui/VerificationCodeInput';
import Toast from '../../components/Toast';
import { verify, resendVerificationCode, clearError } from '../../store/slices/authSlice';
import { AppDispatch, RootState } from '../../store';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';

export default function VerifyScreen() {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const { isLoading, verificationEmail, error, pendingVerification, user } = useSelector((state: RootState) => state.auth);
  
  const [verificationCode, setVerificationCode] = useState('');
  const [formError, setFormError] = useState('');
  const [resendTimer, setResendTimer] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success');
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [showLoadingScreen, setShowLoadingScreen] = useState(true);
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const styles = createStyles(colors, isRTL);
  const scrollViewRef = useRef(null);
  const keyboardConfig = useKeyboardAwareConfig({ 
    screenType: 'verify',
    scrollViewRef 
  });

  // Enhanced auth state checking with loading states to prevent flashing
  useEffect(() => {
    let mounted = true;
    
    const checkAuthState = async () => {
      try {
        // Add delay to allow Redux state to settle after signup
        await new Promise(resolve => setTimeout(resolve, 500));
        
        if (!mounted) return;
        
        console.log('🔐 Verify screen auth check:', {
          userIsVerified: user?.isVerified,
          pendingVerification,
          verificationEmail,
          hasUser: !!user
        });
        
        if (user?.isVerified) {
          console.log('✅ User already verified, redirecting to main app');
          router.replace('/(tabs)');
          return;
        }
        
        if (!pendingVerification && !verificationEmail) {
          console.log('❌ No pending verification or email, redirecting to signup');
          router.replace('/(auth)/signup');
          return;
        }
        
        // Auth state is valid for verification screen
        setIsCheckingAuth(false);
        setShowLoadingScreen(false);
        
      } catch (error) {
        console.error('Error checking auth state in verify screen:', error);
        if (mounted) {
          setIsCheckingAuth(false);
          setShowLoadingScreen(false);
        }
      }
    };
    
    checkAuthState();
    
    return () => {
      mounted = false;
    };
  }, [user?.isVerified, pendingVerification, verificationEmail]);

  // Clear errors when component mounts
  useEffect(() => {
    dispatch(clearError());
  }, [dispatch]);

  // Resend timer effect
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  const validateVerificationCode = (code: string): string => {
    if (!code.trim()) {
      return t('auth.errors.verificationCodeRequired') || 'Verification code is required';
    }
    if (code.trim().length !== 6) {
      return t('auth.errors.verificationCodeLength') || 'Verification code must be 6 digits';
    }
    if (!/^\d{6}$/.test(code.trim())) {
      return t('auth.errors.verificationCodeInvalid') || 'Verification code must contain only numbers';
    }
    return '';
  };

  const handleVerificationCodeChange = (text: string) => {
    setVerificationCode(text);
    
    // Clear errors when user starts typing
    if (formError) {
      setFormError('');
    }
  };

  const handleVerify = async () => {
    // Clear any previous errors
    setFormError('');
    
    // Validate verification code
    const codeError = validateVerificationCode(verificationCode);
    if (codeError) {
      setFormError(codeError);
      return;
    }

    setIsSubmitting(true);
    console.log('🔐 Starting verification process...', { email: verificationEmail, code: verificationCode });
    
    try {
      if (!verificationEmail) {
        setFormError('No email address found. Please go back and try again.');
        return;
      }
      
      const result = await dispatch(verify({ email: verificationEmail, verificationCode })).unwrap();
      console.log('✅ Verification successful:', result);
      
      // Navigate immediately to main app - no delay needed
      console.log('📱 Navigating to main app...');
      router.replace('/(tabs)');
    } catch (error: any) {
      console.log('❌ Verification failed with error:', error);
      let errorMessage = t('auth.verificationFailed') || 'Verification failed';
      
      // Handle structured API errors
      if (error?.type) {
        switch (error.type) {
          case 'AUTHORIZATION_ERROR':
            errorMessage = error.message || t('auth.invalidVerificationCode') || 'Invalid or expired verification code. Please try again.';
            break;
          case 'VALIDATION_ERROR': 
            errorMessage = error.message || t('auth.invalidVerificationCode') || 'Invalid verification code format.';
            break;
          case 'NETWORK_ERROR':
            errorMessage = t('auth.networkError') || 'Network error. Please check your connection.';
            break;
          case 'TIMEOUT_ERROR':
            errorMessage = t('auth.timeoutError') || 'Request timeout. Please try again.';
            break;
          default:
            errorMessage = error.message || errorMessage;
        }
      } else if (typeof error === 'string') {
        if (error.toLowerCase().includes('invalid') || error.toLowerCase().includes('incorrect')) {
          errorMessage = t('auth.invalidVerificationCode') || 'Invalid verification code. Please try again.';
        } else if (error.toLowerCase().includes('expired')) {
          errorMessage = t('auth.verificationCodeExpired') || 'Verification code has expired. Please request a new one.';
        } else if (error.toLowerCase().includes('network')) {
          errorMessage = t('auth.networkError') || 'Network error. Please check your connection.';
        } else {
          errorMessage = error;
        }
      }
      
      setFormError(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  const hideToast = () => {
    setToastVisible(false);
  };

  const handleResendCode = async () => {
    if (!verificationEmail) {
      setFormError('No email address found. Please go back and sign up again.');
      return;
    }

    setIsResending(true);
    setFormError('');
    
    try {
      await dispatch(resendVerificationCode(verificationEmail)).unwrap();
      
      // Show success toast
      setToastMessage(t('auth.codeSentSuccessfully') || 'Verification code sent successfully!');
      setToastType('success');
      setToastVisible(true);
      
      setResendTimer(60); // 60 second cooldown
      setVerificationCode(''); // Clear current code input
    } catch (error: any) {
      let errorMessage = t('auth.resendFailed') || 'Failed to resend verification code. Please try again.';
      
      if (typeof error === 'string') {
        if (error.toLowerCase().includes('network')) {
          errorMessage = t('auth.networkError') || 'Network error. Please check your connection.';
        } else if (error.toLowerCase().includes('timeout')) {
          errorMessage = t('auth.timeoutError') || 'Request timeout. Please try again.';
        } else {
          errorMessage = error;
        }
      }
      
      setFormError(errorMessage);
    } finally {
      setIsResending(false);
    }
  };

  // Show loading screen while checking auth state to prevent flashing
  if (showLoadingScreen || isCheckingAuth) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }] }>
        <View style={[styles.container, styles.loadingContainer]}>
          <StatusBar style={colors.statusBar as any} backgroundColor={colors.background as any} />
          <View style={styles.loadingContent}>
            <Ionicons name="mail" size={40} color={colors.primary} />
            <Text style={styles.loadingText}>{t('common.loading') || 'Loading...'}</Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }] }>
      <KeyboardAwareScrollView 
        ref={scrollViewRef}
        style={[styles.container, 
          { paddingBottom: insets.bottom === 0 ? 70 : 60 + insets.bottom }
        ]} 
        contentContainerStyle={styles.contentContainer}
        {...keyboardConfig}
      >
      <StatusBar style={colors.statusBar as any} backgroundColor={colors.background as any} />
      
      <Toast
        message={toastMessage}
        type={toastType}
        visible={toastVisible}
        onHide={hideToast}
        duration={3000}
      />
      
      <View style={styles.topContainer}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Ionicons 
            name={isRTL ? "arrow-forward" : "arrow-back"} 
            size={24} 
            color={colors.text} 
          />
        </TouchableOpacity>
      </View>
      
      <View style={styles.content}>
        <View style={styles.header}>
          <View style={styles.logoContainer}>
            <Ionicons name="mail" size={40} color={colors.primary} />
          </View>
          <Text style={styles.title}>{t('auth.emailVerification') || 'Email Verification'}</Text>
          <Text style={styles.subtitle}>
            {t('auth.verificationSent') || "We've sent a verification code to"} {verificationEmail}
          </Text>
          <Text style={styles.description}>
            {t('auth.enterCodeBelow') || 'Enter the 6-digit code below to verify your email address'}
          </Text>
          <View style={styles.spamNote}>
            <Ionicons name="information-circle-outline" size={16} color={colors.textMuted} />
            <Text style={styles.spamNoteText}>
              {t('auth.checkSpam') || "If you don't see the email, please check your spam folder"}
            </Text>
          </View>
        </View>

        <View style={styles.form}>
          <View style={styles.codeInputSection}>
            <Text style={styles.codeInputLabel}>
              {t('auth.verificationCode') || 'Verification Code'}
            </Text>
            <VerificationCodeInput
              length={6}
              value={verificationCode}
              onChangeText={handleVerificationCodeChange}
              error={formError}
              disabled={isSubmitting || isResending}
            />
          </View>

          <View style={styles.resendContainer}>
            <Text style={styles.resendPrompt}>
              {t('auth.didntReceiveCode') || "Didn't receive the code?"}
            </Text>
            <TouchableOpacity 
              onPress={handleResendCode} 
              disabled={resendTimer > 0 || isResending}
              style={[
                styles.resendButton, 
                (resendTimer > 0 || isResending) && styles.resendButtonDisabled
              ]}
            >
              <Text style={[
                styles.resendText, 
                (resendTimer > 0 || isResending) && styles.resendTextDisabled
              ]}>
                {isResending 
                  ? t('auth.sending') || 'Sending...'
                  : resendTimer > 0 
                    ? `${t('auth.resendIn') || 'Resend in'} ${resendTimer}${isRTL ? '' : 's'}`
                    : t('auth.resendCode') || 'Resend Code'
                }
              </Text>
            </TouchableOpacity>
          </View>

          <Button
            title={t('auth.continue') || 'Continue'}
            onPress={handleVerify}
            loading={isLoading || isSubmitting}
            disabled={isSubmitting || verificationCode.length !== 6 || isResending}
            style={styles.continueButton}
          />

          <TouchableOpacity 
            style={styles.backToSignupButton}
            onPress={() => router.replace('/(auth)/signup')}
          >
            <Text style={styles.backToSignupText}>
              {t('auth.backToSignup') || 'Back to Sign Up'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAwareScrollView>
  </SafeAreaView>
  );
}

const createStyles = (colors: any, isRTL: boolean = false) => StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  contentContainer: {
    flexGrow: 1,
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  topContainer: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    justifyContent: 'flex-start',
    paddingTop: 10,
    marginBottom: 16,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  content: {
    flex: 1,
  },
  header: {
    alignItems: 'center',
    marginBottom: 10,
  },
  logoContainer: {
    width: 80,
    height: 80,
    backgroundColor: colors.card,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 3,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 8,
    textAlign: 'center',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  subtitle: {
    fontSize: 16,
    color: colors.primary,
    textAlign: 'center',
    marginBottom: 8,
    fontWeight: '600',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  description: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  spamNote: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginTop: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  spamNoteText: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    marginLeft: isRTL ? 0 : 6,
    marginRight: isRTL ? 6 : 0,
    flex: 1,
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  form: {
    flex: 1,
  },
  codeInputSection: {
    marginBottom: 8,
  },
  codeInputLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 12,
    textAlign: 'center',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  resendContainer: {
    alignItems: 'center',
    marginBottom: 8,
    marginTop: 8,
  },
  resendPrompt: {
    fontSize: 14,
    color: colors.textSecondary,
    marginBottom: 8,
    textAlign: 'center',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  resendButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  resendButtonDisabled: {
    opacity: 0.6,
  },
  resendText: {
    fontSize: 14,
    color: colors.primary,
    fontWeight: '600',
    textAlign: 'center',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  resendTextDisabled: {
    color: colors.textSecondary,
  },
  continueButton: {
    marginTop: 'auto',
    marginBottom: 16,
  },
  backToSignupButton: {
    alignItems: 'center',
    paddingVertical: 12,
    marginBottom: 10,
  },
  backToSignupText: {
    fontSize: 14,
    color: colors.textSecondary,
    textDecorationLine: 'underline',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  loadingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 16,
    color: colors.text,
    marginTop: 16,
    fontWeight: '500',
    textAlign: 'center',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
});
