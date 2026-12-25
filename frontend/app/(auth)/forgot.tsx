import React, { useState, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import useKeyboardAwareConfig from '../../hooks/useKeyboardAwareConfig';
import { router } from 'expo-router';
import { useDispatch, useSelector } from 'react-redux';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Toast from '../../components/Toast';
import { resetPassword } from '../../store/slices/authSlice';
import { AppDispatch, RootState } from '../../store';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';

export default function ForgotPasswordScreen() {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const { isLoading } = useSelector((state: RootState) => state.auth);

  const [email, setEmail] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success');

  const styles = createStyles(colors, isRTL);
  const scrollViewRef = useRef(null);
  const keyboardConfig = useKeyboardAwareConfig({ 
    screenType: 'forgot',
    scrollViewRef 
  });

  const validateEmail = (email: string): string => {
    if (!email.trim()) {
      return t('auth.emailRequired') || 'Email is required';
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return t('auth.invalidEmail') || 'Please enter a valid email address';
    }
    return '';
  };

  const handleEmailChange = (text: string) => {
    setEmail(text);
    // Clear error when user starts typing
    if (formError) {
      setFormError('');
    }
  };

  const hideToast = () => {
    setToastVisible(false);
  };

  const handleResetPassword = async () => {
    // Clear any previous errors
    setFormError('');

    // Validate email
    const emailError = validateEmail(email);
    if (emailError) {
      setFormError(emailError);
      return;
    }

    setIsSubmitting(true);
    try {
      await dispatch(resetPassword(email)).unwrap();

      // Show success toast
      setToastMessage(t('auth.resetLinkSent') || 'Password reset link sent to your email!');
      setToastType('success');
      setToastVisible(true);

      // Clear the form
      setEmail('');

      // Navigate back to login after a short delay
      setTimeout(() => {
        router.replace('/(auth)/login');
      }, 2000);

    } catch (error: any) {
      let errorMessage = t('auth.resetFailed') || 'Failed to send reset link. Please try again.';

      if (typeof error === 'string') {
        if (error.toLowerCase().includes('user not found') ||
          error.toLowerCase().includes('email not found')) {
          errorMessage = t('auth.emailNotFound') || 'No account found with this email address.';
        } else if (error.toLowerCase().includes('network')) {
          errorMessage = t('auth.networkError') || 'Network error. Please check your connection.';
        } else if (error.toLowerCase().includes('timeout')) {
          errorMessage = t('auth.timeoutError') || 'Request timeout. Please try again.';
        } else {
          errorMessage = error;
        }
      }

      setFormError(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}> 
      <KeyboardAwareScrollView 
        ref={scrollViewRef}
        style={styles.container} 
        contentContainerStyle={styles.contentContainer}
        {...keyboardConfig}
      >
      <StatusBar style={colors.statusBar as any} />

      <Toast
        message={toastMessage}
        type={toastType}
        visible={toastVisible}
        onHide={hideToast}
        duration={3000}
      />

      <TouchableOpacity
        style={styles.backButton}
        onPress={() => router.back()}
      >
        <Ionicons name={isRTL ? 'arrow-forward' : 'arrow-back'} size={24} color={colors.text} />
      </TouchableOpacity>

      <View style={styles.content}>
        <View style={styles.header}>
          <View style={styles.logoContainer}>
            <Ionicons name="lock-closed" size={40} color={colors.primary} />
          </View>
          <Text style={styles.title}>{t('auth.forgotPassword') || 'Forgot Password'}</Text>
          <Text style={styles.subtitle}>
            {t('auth.resetPasswordDescription') || 'Enter your email address and we\'ll send you a link to reset your password.'}
          </Text>
        </View>

        <View style={styles.form}>
          <Input
            label={t('auth.emailAddress')}
            placeholder={t('auth.enterEmail')}
            value={email}
            onChangeText={handleEmailChange}
            keyboardType="email-address"
            autoCapitalize="none"
            icon="mail"
            error={formError}
          />

          <Button
            title={t('auth.sendResetLink') || 'Send Reset Link'}
            onPress={handleResetPassword}
            loading={isLoading || isSubmitting}
            disabled={isSubmitting}
            style={styles.resetButton}
          />

          <TouchableOpacity
            style={styles.backToLoginButton}
            onPress={() => router.replace('/(auth)/login')}
          >
            <Text style={styles.backToLoginText}>
              {t('auth.backToLogin') || 'Back to Login'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

    </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: any, isRTL: boolean) => StyleSheet.create({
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
    paddingTop: 20,
    paddingBottom: 30,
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
    alignSelf: isRTL ? 'flex-end' : 'flex-start',
    marginLeft: isRTL ? 0 : 4,
    marginRight: isRTL ? 4 : 0,
    marginBottom: 20,
  },
  content: {
    flex: 1,
    zIndex: 1,
  },
  header: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logoContainer: {
    width: 80,
    height: 80,
    backgroundColor: colors.card,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 3,
    elevation: 3,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: 20,
  },
  form: {
    flex: 1,
  },
  resetButton: {
    marginTop: 8,
    marginBottom: 24,
  },
  backToLoginButton: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 'auto',
    marginBottom: 20,
  },
  backToLoginText: {
    fontSize: 14,
    color: colors.textSecondary,
    textDecorationLine: 'underline',
  },
});
