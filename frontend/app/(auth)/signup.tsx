import React, { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, BackHandler } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import useKeyboardAwareConfig from '../../hooks/useKeyboardAwareConfig';
import { router } from 'expo-router';
import { useDispatch, useSelector } from 'react-redux';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import PasswordRequirements from '../../components/ui/PasswordRequirements';
import { signup, googleSignUp, setOAuthInProgress } from '../../store/slices/authSlice';
import googleAuthService from '../../services/googleAuthService';
import { AppDispatch, RootState } from '../../store';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { CustomAlert } from '../../components/CustomAlert';

export default function SignupScreen() {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const { isLoading } = useSelector((state: RootState) => state.auth);
  
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
  });

  const [formErrors, setFormErrors] = useState({
    name: '',
    email: '',
    password: '',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [signupError, setSignupError] = useState('');

  const styles = createStyles(colors, isRTL);
  const scrollViewRef = useRef(null);
  const keyboardConfig = useKeyboardAwareConfig({ 
    screenType: 'signup',
    scrollViewRef 
  });

  const validateName = (name: string): string => {
    if (!name.trim()) {
      return t('auth.errors.nameRequired');
    }
    if (name.trim().length < 2) {
      return t('auth.errors.nameMinLength');
    }
    if (name.trim().length > 50) {
      return t('auth.errors.nameMaxLength');
    }
    if (!/^[a-zA-Z\s]+$/.test(name.trim())) {
      return t('auth.errors.nameInvalid');
    }
    return '';
  };

  const validateEmail = (email: string): string => {
    if (!email.trim()) {
      return t('auth.errors.emailRequired');
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return t('auth.errors.emailInvalid');
    }
    return '';
  };

  const validatePassword = (password: string): string => {
    if (!password) {
      return t('auth.errors.passwordRequired');
    }
    if (password.length < 6) {
      return t('auth.errors.passwordMinLength');
    }
    return '';
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData({ ...formData, [field]: value });
    
    // Clear errors when user starts typing
    if (signupError) {
      setSignupError('');
    }
    if (formErrors[field as keyof typeof formErrors]) {
      setFormErrors({ ...formErrors, [field]: '' });
    }
  };

  const validateForm = (): boolean => {
    const errors = {
      name: validateName(formData.name),
      email: validateEmail(formData.email),
      password: validatePassword(formData.password),
    };

    setFormErrors(errors);
    return !Object.values(errors).some(error => error !== '');
  };

  const handleSignup = async () => {
    if (!validateForm()) {
      return;
    }

    // Clear any previous signup errors
    setSignupError('');
    setIsSubmitting(true);
    
    
    try {
      const result = await dispatch(signup(formData)).unwrap();
      console.log('✅ Signup successful:', result);
      
      // Check if user needs email verification
      if (result.user && !result.user.isVerified) {
        console.log('📧 User needs email verification, navigating to verify screen...');
        
        // Add delay to prevent race conditions with Redux state updates
        await new Promise(resolve => setTimeout(resolve, 200));
        
        // Navigate to verification screen
        router.replace('/(auth)/verify');
      } else {
        console.log('✅ User already verified, navigating to main app...');
        // User is already verified (e.g., Google OAuth), go to main app
        router.replace('/(tabs)');
      }
    } catch (error: any) {
      console.log('❌ Signup failed with error:', error);
      let errorMessage = t('auth.errors.signupFailed') || 'Registration failed. Please try again.';
      
      // Handle structured API errors
      if (error?.type) {
        switch (error.type) {
          case 'EMAIL_EXISTS_VERIFIED':
            // Navigate to login screen with a helpful message
            CustomAlert.alert(
              'Account Already Exists',
              'This email is already registered and verified. Please login instead.',
              [
                {
                  text: 'Go to Login',
                  onPress: () => router.push('/(auth)/login')
                }
              ]
            );
            return;
            
          case 'EMAIL_NOT_VERIFIED':
            console.log('📧 Email not verified case, navigating to verify screen...');
            // Add delay to prevent race conditions
            await new Promise(resolve => setTimeout(resolve, 200));
            // Navigate to verification screen
            router.replace('/(auth)/verify');
            return;
            
          case 'EMAIL_EXISTS':
            errorMessage = t('auth.errors.emailExists') || 'This email is already registered. Please try signing in instead.';
            break;
            
          case 'VALIDATION_ERROR':
            errorMessage = error.message || t('auth.errors.validationError') || 'Please check your input and try again.';
            break;
            
          case 'NETWORK_ERROR':
            errorMessage = t('auth.errors.networkError') || 'Network error. Please check your connection.';
            break;
            
          case 'TIMEOUT_ERROR':
            errorMessage = t('auth.errors.timeoutError') || 'Request timeout. Please try again.';
            break;
            
          default:
            errorMessage = error.message || errorMessage;
        }
      } else if (typeof error === 'string') {
        errorMessage = error;
      } else if (error?.message) {
        errorMessage = error.message;
      }

      // Set inline error instead of showing alert
      setSignupError(errorMessage);
      // User remains on signup screen for retry attempts
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignUp = async () => {
    // Check if Google OAuth is configured
    if (!googleAuthService.isConfigured()) {
      setSignupError('Google OAuth is not configured. Please restart the app and try again.');
      return;
    }

    setSignupError('');
    setIsSubmitting(true);
    
    dispatch(setOAuthInProgress(true));
    
    try {
      const result = await dispatch(googleSignUp()).unwrap();
      dispatch(setOAuthInProgress(false));
      // Root layout will handle navigation to /(tabs)
    } catch (error: any) {
      dispatch(setOAuthInProgress(false));
      
      let errorMessage = t('auth.errors.googleSignupFailed') || 'Google sign-up failed. Please try again.';
      
      if (typeof error === 'string') {
        if (error.includes('cancelled') || error.includes('canceled')) {
          errorMessage = t('auth.errors.googleSignUpCancelled') || 'Google sign-up cancelled';
        } else if (error.toLowerCase().includes('email already exists') || 
            error.toLowerCase().includes('user already exists')) {
          errorMessage = t('auth.errors.emailExists') || 'This email is already registered. Please try signing in instead.';
        } else {
          errorMessage = error;
        }
      } else if (error?.message) {
        if (error.message.includes('cancelled') || error.message.includes('canceled')) {
          errorMessage = t('auth.errors.googleSignUpCancelled') || 'Google sign-up cancelled';
        } else {
          errorMessage = error.message;
        }
      }
      
      // Keep user on signup screen with error message
      setSignupError(errorMessage);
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
      <StatusBar style={colors.statusBar as any} backgroundColor={colors.background as any} />
      
      <View style={styles.header}>
        <View style={styles.logoContainer}>
          <Ionicons name="car-sport" size={40} color={colors.primary} />
        </View>
        <Text style={styles.title}>{t('auth.welcomeBack')}</Text>
        <Text style={styles.subtitle}>{t('auth.signUpToContinue')}</Text>
      </View>

      <View style={styles.form}>
        <Input
          label={t('auth.fullName')}
          placeholder={t('auth.enterFullName')}
          value={formData.name}
          onChangeText={(text) => handleInputChange('name', text)}
          icon="person"
          error={formErrors.name}
        />

        <Input
          label={t('auth.emailAddress')}
          placeholder={t('auth.enterEmail')}
          value={formData.email}
          onChangeText={(text) => handleInputChange('email', text)}
          keyboardType="email-address"
          autoCapitalize="none"
          icon="mail"
          error={formErrors.email}
        />

        <Input
          label={t('auth.password')}
          placeholder={t('auth.enterPassword')}
          value={formData.password}
          onChangeText={(text) => handleInputChange('password', text)}
          secureTextEntry
          icon="lock-closed"
          error={formErrors.password}
        />

        {/* Password Requirements Indicator */}
        {formData.password.length > 0 && (
          <PasswordRequirements password={formData.password} />
        )}

        {signupError ? (
          <View style={styles.errorContainer}>
            <Ionicons name="alert-circle" size={20} color={colors.error} />
            <Text style={styles.errorText}>{signupError}</Text>
          </View>
        ) : null}

        <Button
          title={t('auth.signUp')}
          onPress={handleSignup}
          loading={isLoading || isSubmitting}
          disabled={isSubmitting}
          style={styles.signupButton}
        />

        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>{t('auth.orContinueWith')}</Text>
          <View style={styles.dividerLine} />
        </View>

        <TouchableOpacity 
          style={[styles.googleButton, (isLoading || isSubmitting) && styles.googleButtonDisabled]}
          onPress={handleGoogleSignUp}
          disabled={isLoading || isSubmitting}
        >
          {isSubmitting ? (
            <ActivityIndicator color={colors.text} size="small" />
          ) : (
            <>
              <Ionicons name="logo-google" size={20} color={colors.text} />
              <Text style={styles.googleButtonText}>{t('auth.google')}</Text>
            </>
          )}
        </TouchableOpacity>

        <View style={styles.loginPrompt}>
          <Text style={styles.loginText}>{t('auth.doYouHaveAccount')} </Text>
          <TouchableOpacity onPress={() => router.push('/(auth)/login')}>
            <Text style={styles.loginLink}>{t('auth.signIn')}</Text>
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
    paddingTop: 20,
    paddingBottom: 40,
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
  },
  form: {
    flex: 1,
  },
  errorContainer: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    backgroundColor: colors.errorBackground || colors.card,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.error,
  },
  errorText: {
    fontSize: 14,
    color: colors.error,
    marginLeft: isRTL ? 0 : 8,
    marginRight: isRTL ? 8 : 0,
    flex: 1,
    textAlign: isRTL ? 'right' : 'left',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  signupButton: {
    marginBottom: 24,
  },
  divider: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    fontSize: 14,
    color: colors.textSecondary,
    paddingHorizontal: 16,
  },
  googleButton: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
    marginBottom: 32,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  googleButtonDisabled: {
    opacity: 0.6,
  },
  googleButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginLeft: isRTL ? 0 : 8,
    marginRight: isRTL ? 8 : 0,
  },
  loginPrompt: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loginText: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  loginLink: {
    fontSize: 14,
    color: colors.primary,
    fontWeight: '600',
  },
});
