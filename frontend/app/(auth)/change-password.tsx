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
import PasswordRequirements from '../../components/ui/PasswordRequirements';
import { changePassword } from '../../store/slices/authSlice';
import { AppDispatch, RootState } from '../../store';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';

export default function ChangePasswordScreen() {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const { isLoading, user } = useSelector((state: RootState) => state.auth);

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

  const styles = createStyles(colors, isRTL);
  const scrollViewRef = useRef(null);
  const keyboardConfig = useKeyboardAwareConfig({ 
    screenType: 'change-password',
    scrollViewRef 
  });

  const validateNewPassword = (password: string): string => {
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
      return t('auth.confirmPasswordRequired');
    }
    if (confirmPassword !== newPassword) {
      return t('auth.passwordsDoNotMatch');
    }
    return '';
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData({ ...formData, [field]: value });
    
    // Clear errors when user starts typing
    if (formErrors[field as keyof typeof formErrors]) {
      setFormErrors({ ...formErrors, [field]: '' });
    }

    // Real-time validation for confirm password
    if (field === 'confirmPassword' || field === 'newPassword') {
      const newPasswordValue = field === 'newPassword' ? value : formData.newPassword;
      const confirmPasswordValue = field === 'confirmPassword' ? value : formData.confirmPassword;
      
      if (field === 'confirmPassword' && confirmPasswordValue) {
        const confirmError = validateConfirmPassword(confirmPasswordValue, newPasswordValue);
        setFormErrors(prev => ({ ...prev, confirmPassword: confirmError }));
      }
    }
  };

  const hideToast = () => {
    setToastVisible(false);
  };

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToastMessage(message);
    setToastType(type);
    setToastVisible(true);
  };

  const validateForm = (): boolean => {
    const errors = {
      newPassword: validateNewPassword(formData.newPassword),
      confirmPassword: validateConfirmPassword(formData.confirmPassword, formData.newPassword),
    };

    setFormErrors(errors);
    return !Object.values(errors).some(error => error !== '');
  };

  const handleChangePassword = async () => {
    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await dispatch(changePassword({
        newPassword: formData.newPassword,
        confirmPassword: formData.confirmPassword
      })).unwrap();

      // Clear the form
      setFormData({
        newPassword: '',
        confirmPassword: '',
      });

      // Handle different password change scenarios
      if (result.requiresReauth) {
        // Password changed but requires re-authentication
        showToast(
          t('auth.passwordChangedSuccess') + ' ' + t('auth.pleaseLoginAgain'),
          'success'
        );
        
        // Navigate to login after showing success message
        setTimeout(() => {
          router.replace('/(auth)/login');
        }, 2000);
      } else {
        // Password changed and session maintained
        showToast(
          t('auth.passwordChangedSuccess'),
          'success'
        );
        
        // Navigate back to settings after a short delay
        setTimeout(() => {
          router.back();
        }, 2000);
      }

    } catch (error: any) {
      console.log('❌ Change password failed with error:', error);
      
      let errorMessage = t('auth.errors.changePasswordFailed');
      
      // Handle structured API errors
      if (error?.type) {
        switch (error.type) {
          case 'AUTHENTICATION_ERROR':
            errorMessage = t('auth.errors.sessionExpired');
            // Navigate to login
            setTimeout(() => {
              router.replace('/(auth)/login');
            }, 2000);
            break;
          case 'VALIDATION_ERROR':
            errorMessage = error.message || t('auth.errors.validationError');
            break;
          case 'NETWORK_ERROR':
            errorMessage = t('auth.errors.networkError');
            break;
          case 'TIMEOUT_ERROR':
            errorMessage = t('auth.errors.timeoutError');
            break;
          default:
            errorMessage = error.message || errorMessage;
        }
      } else if (typeof error === 'string') {
        errorMessage = error;
      } else if (error?.message) {
        errorMessage = error.message;
      }

      showToast(errorMessage, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <StatusBar style={colors.statusBar as any} />

      <Toast
        message={toastMessage}
        type={toastType}
        visible={toastVisible}
        onHide={hideToast}
        duration={4000}
      />

      <KeyboardAwareScrollView 
        ref={scrollViewRef}
        style={styles.scrollContainer} 
        contentContainerStyle={styles.contentContainer}
        {...keyboardConfig}
      >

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

      <View style={styles.content}>
        <View style={styles.header}>
          <View style={styles.logoContainer}>
            <Ionicons name="lock-closed" size={40} color={colors.primary} />
          </View>
          <Text style={styles.title}>
            {t('auth.changePassword')}
          </Text>
          <Text style={styles.subtitle}>
            {t('auth.changePasswordDescription')}
          </Text>
        </View>

        <View style={styles.form}>
          <Input
            label={t('auth.newPassword')}
            placeholder={t('auth.enterNewPassword')}
            value={formData.newPassword}
            onChangeText={(text) => handleInputChange('newPassword', text)}
            secureTextEntry
            icon="lock-closed"
            error={formErrors.newPassword}
          />

          {/* Password Requirements Indicator */}
          {formData.newPassword.length > 0 && (
            <PasswordRequirements password={formData.newPassword} />
          )}

          <Input
            label={t('auth.confirmNewPassword')}
            placeholder={t('auth.enterConfirmPassword')}
            value={formData.confirmPassword}
            onChangeText={(text) => handleInputChange('confirmPassword', text)}
            secureTextEntry
            icon="checkmark-circle"
            error={formErrors.confirmPassword}
          />

          <Button
            title={t('auth.changePassword')}
            onPress={handleChangePassword}
            loading={isLoading || isSubmitting}
            disabled={isSubmitting}
            style={styles.changePasswordButton}
          />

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
  scrollContainer: {
    flex: 1,
  },
  contentContainer: {
    flexGrow: 1,
    paddingHorizontal: 14,
    paddingTop: 15,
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
    marginBottom: 15,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 2,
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
  changePasswordButton: {
    marginTop: 8,
    marginBottom: 24,
  },
});
