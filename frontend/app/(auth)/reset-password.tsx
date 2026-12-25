import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import useKeyboardAwareConfig from '../../hooks/useKeyboardAwareConfig';
import { router, useLocalSearchParams } from 'expo-router';
import { useDispatch } from 'react-redux';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import PasswordRequirements from '../../components/ui/PasswordRequirements';
import Toast from '../../components/Toast';
import { resetPasswordWithToken } from '../../store/slices/authSlice';
import { AppDispatch } from '../../store';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';

export default function ResetPasswordScreen() {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const { token } = useLocalSearchParams<{ token: string }>();
  
  const [formData, setFormData] = useState({
    newPassword: '',
    confirmPassword: '',
  });
  const [formErrors, setFormErrors] = useState({
    newPassword: '',
    confirmPassword: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastType, setToastType] = useState<'success' | 'error' | 'info'>('success');
  const [tokenValid, setTokenValid] = useState<boolean | null>(null);

  const styles = createStyles(colors, isRTL);
  const scrollViewRef = useRef(null);
  const keyboardConfig = useKeyboardAwareConfig({ 
    screenType: 'reset-password',
    scrollViewRef 
  });

  // Validate token on component mount
  useEffect(() => {
    if (!token) {
      setTokenValid(false);
      return;
    }
    
    // For now, assume token is valid if present
    // In a real implementation, you would validate the token with the backend
    setTokenValid(true);
  }, [token]);

  const validatePassword = (password: string): string => {
    if (!password) {
      return t('auth.errors.passwordRequired');
    }
    if (password.length < 6) {
      return t('auth.errors.passwordMinLength');
    }
    return '';
  };

  const validateConfirmPassword = (confirmPassword: string, newPassword: string): string => {
    if (!confirmPassword) {
      return t('auth.confirmPasswordRequired') || 'Please confirm your password';
    }
    if (confirmPassword !== newPassword) {
      return t('auth.passwordsDoNotMatch') || 'Passwords do not match';
    }
    return '';
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData({ ...formData, [field]: value });
    
    // Clear error when user starts typing
    if (formErrors[field as keyof typeof formErrors]) {
      setFormErrors({ ...formErrors, [field]: '' });
    }
  };

  const hideToast = () => {
    setToastVisible(false);
  };

  const handleResetPassword = async () => {
    // Validate all fields
    const newPasswordError = validatePassword(formData.newPassword);
    const confirmPasswordError = validateConfirmPassword(formData.confirmPassword, formData.newPassword);
    
    setFormErrors({
      newPassword: newPasswordError,
      confirmPassword: confirmPasswordError,
    });

    if (newPasswordError || confirmPasswordError) {
      return;
    }

    if (!token) {
      setToastMessage(t('auth.invalidResetToken') || 'Invalid reset token. Please request a new password reset.');
      setToastType('error');
      setToastVisible(true);
      return;
    }

    setIsSubmitting(true);
    try {
      // Call the backend API to reset password with token
      await dispatch(resetPasswordWithToken({ token, newPassword: formData.newPassword })).unwrap();
      
      // Show success toast
      const successMessage = t('auth.passwordResetSuccess') || 'Password reset successfully!';
      setToastMessage(successMessage);
      setToastType('success');
      setToastVisible(true);
      
      // Navigate to login after short delay to ensure toast is seen
      setTimeout(() => {
        router.replace('/(auth)/login');
      }, 1200);
      
    } catch (error: any) {
      let errorMessage = t('auth.passwordResetFailed') || 'Failed to reset password. Please try again.';
      
      if (typeof error === 'string') {
        if (error.toLowerCase().includes('token') && error.toLowerCase().includes('expired')) {
          errorMessage = t('auth.resetTokenExpired') || 'Reset token has expired. Please request a new password reset.';
        } else if (error.toLowerCase().includes('token') && error.toLowerCase().includes('invalid')) {
          errorMessage = t('auth.invalidResetToken') || 'Invalid reset token. Please request a new password reset.';
        } else if (error.toLowerCase().includes('network')) {
          errorMessage = t('auth.networkError') || 'Network error. Please check your connection.';
        } else if (error.toLowerCase().includes('timeout')) {
          errorMessage = t('auth.timeoutError') || 'Request timeout. Please try again.';
        } else {
          errorMessage = error;
        }
      }
      
      setToastMessage(errorMessage);
      setToastType('error');
      setToastVisible(true);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Show error if token is invalid
  if (tokenValid === false) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <StatusBar style={colors.statusBar as any} />
        
        <View style={styles.errorContainer}>
          <View style={styles.errorIconContainer}>
            <Ionicons name="alert-circle" size={60} color={colors.error} />
          </View>
          <Text style={styles.errorTitle}>
            {t('auth.invalidResetLink') || 'Invalid Reset Link'}
          </Text>
          <Text style={styles.errorMessage}>
            {t('auth.invalidResetLinkMessage') || 'This password reset link is invalid or has expired. Please request a new one.'}
          </Text>
          <Button
            title={t('auth.requestNewReset') || 'Request New Reset'}
            onPress={() => router.replace('/(auth)/forgot')}
            style={styles.errorButton}
          />
        </View>
      </SafeAreaView>
    );
  }

  // Show loading while validating token
  if (tokenValid === null) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <StatusBar style={colors.statusBar as any} />
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>
            {t('auth.validatingResetLink') || 'Validating reset link...'}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <StatusBar style={colors.statusBar as any} />
      
      <Toast
        message={toastMessage}
        type={toastType}
        visible={toastVisible}
        onHide={hideToast}
        duration={1400}
      />
      
      <KeyboardAwareScrollView 
        ref={scrollViewRef}
        style={styles.scrollView} 
        contentContainerStyle={styles.contentContainer}
        {...keyboardConfig}
      >
      
        

        <View style={styles.content}>
        <View style={styles.header}>
          <View style={styles.logoContainer}>
            <Ionicons name="key" size={40} color={colors.primary} />
          </View>
          <Text style={styles.title}>{t('auth.resetPassword') || 'Reset Password'}</Text>
          <Text style={styles.subtitle}>
            {t('auth.enterNewPassword') || 'Enter your new password below.'}
          </Text>
        </View>

        <View style={styles.form}>
          <Input
            label={t('auth.newPassword') || 'New Password'}
            placeholder={t('auth.enterNewPassword') || 'Enter new password'}
            value={formData.newPassword}
            onChangeText={(text) => handleInputChange('newPassword', text)}
            secureTextEntry
            icon="lock-closed"
            error={formErrors.newPassword}
          />

          <Input
            label={t('auth.confirmPassword') || 'Confirm Password'}
            placeholder={t('auth.confirmNewPassword') || 'Confirm new password'}
            value={formData.confirmPassword}
            onChangeText={(text) => handleInputChange('confirmPassword', text)}
            secureTextEntry
            icon="lock-closed"
            error={formErrors.confirmPassword}
          />

          {/* Password Requirements Indicator */}
          {formData.newPassword.length > 0 && (
            <PasswordRequirements password={formData.newPassword} />
          )}

          <Button
            title={t('auth.resetPassword') || 'Reset Password'}
            onPress={handleResetPassword}
            loading={isSubmitting}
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

const createStyles = (colors: any, isRTL: boolean = false) => StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    flexGrow: 1,
    paddingHorizontal: 14,
    paddingTop: 40,
    paddingBottom: 30,
  },
  content: {
    flex: 1,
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
  // Error state styles
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  errorIconContainer: {
    marginBottom: 24,
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 16,
    textAlign: 'center',
  },
  errorMessage: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
  },
  errorButton: {
    minWidth: 200,
  },
  // Loading state styles
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 16,
    color: colors.textSecondary,
  },
});