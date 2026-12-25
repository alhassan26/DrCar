import React, { useState, useEffect, useRef } from 'react';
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
import { login, googleSignIn, setOAuthInProgress } from '../../store/slices/authSlice';
import googleAuthService from '../../services/googleAuthService';
import { AppDispatch, RootState } from '../../store';
import authService from '../../services/authService';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';

export default function LoginScreen() {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { t, isRTL, language, changeLanguage, availableLanguages } = useLanguage();
  const { isLoading, error } = useSelector<RootState, RootState['auth']>((state) => state.auth);
  
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });
  const [rememberMe, setRememberMe] = useState(false);
  const [formErrors, setFormErrors] = useState({
    email: '',
    password: '',
  });
  const [loginError, setLoginError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasUserInput, setHasUserInput] = useState(false);

  const styles = createStyles(colors, isRTL);
  const scrollViewRef = useRef(null);
  const keyboardConfig = useKeyboardAwareConfig({ 
    screenType: 'login',
    scrollViewRef 
  });

  useEffect(() => {
    // Load saved credentials on component mount
    const loadSavedCredentials = async () => {
      try {
        const savedCredentials = await authService.getSavedCredentials();
        const shouldRemember = await authService.shouldRememberMe();
        
        if (savedCredentials && shouldRemember && !hasUserInput) {
          setFormData({
            email: savedCredentials.email,
            password: savedCredentials.password,
          });
          setRememberMe(true);
        }
      } catch (error) {
        console.log('Error loading saved credentials:', error);
      }
    };
    
    loadSavedCredentials();
  }, []); // Only run on mount

  const handleRememberMeToggle = async () => {
    const newRememberMe = !rememberMe;
    setRememberMe(newRememberMe);
    
    // If unchecking remember me, clear saved credentials
    if (!newRememberMe) {
      try {
        await authService.clearSavedCredentials();
        // Don't clear the form fields, just the stored credentials
      } catch (error) {
        console.log('Error clearing saved credentials:', error);
      }
    }
  };

  // Email validation function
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

  // Password validation function
  const validatePassword = (password: string): string => {
    if (!password) {
      return t('auth.passwordRequired') || 'Password is required';
    }
    if (password.length < 6) {
      return t('auth.passwordTooShort') || 'Password must be at least 6 characters';
    }
    return '';
  };

  // Real-time validation
  const handleEmailChange = (text: string) => {
    setHasUserInput(true);
    setFormData({ ...formData, email: text });
    // Clear login error when user starts typing
    if (loginError) {
      setLoginError('');
    }
    if (formErrors.email) {
      setFormErrors({ ...formErrors, email: validateEmail(text) });
    }
  };

  const handlePasswordChange = (text: string) => {
    setHasUserInput(true);
    setFormData({ ...formData, password: text });
    // Clear login error when user starts typing
    if (loginError) {
      setLoginError('');
    }
    if (formErrors.password) {
      setFormErrors({ ...formErrors, password: validatePassword(text) });
    }
  };

  const handleLogin = async () => {
    // Clear any previous login errors
    setLoginError('');
    
    // Validate all fields
    const emailError = validateEmail(formData.email);
    const passwordError = validatePassword(formData.password);
    
    setFormErrors({
      email: emailError,
      password: passwordError,
    });

    if (emailError || passwordError) {
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await dispatch(login({ data: formData, rememberMe })).unwrap();
      
      // Check if user needs email verification
      if (result.user && !result.user.isVerified) {
        // Navigate to verification screen
        router.replace('/(auth)/verify');
      } else {
        // User is verified, go to main app
        router.replace('/(tabs)');
      }
    } catch (error: any) {
      // Handle email verification required error
      if (error?.type === 'EMAIL_NOT_VERIFIED' || error?.requiresVerification) {
        // Show user-friendly message before navigating
        setLoginError(t('auth.errors.emailNotVerified') || 'Please verify your email address to continue. Redirecting to verification...');
        
        // Navigate to verification screen after a short delay
        setTimeout(() => {
          router.replace('/(auth)/verify');
        }, 2000);
        return;
      }
      // Enhanced error handling - display inline instead of alert
      let errorMessage = 'Login failed. Please try again.';
      
      // Handle different error types based on API error structure
      if (error?.type) {
        // Handle structured API errors
        switch (error.type) {
          case 'AUTHENTICATION_ERROR':
            errorMessage = t('auth.invalidCredentials') || 'Invalid email or password';
            break;
          case 'NETWORK_ERROR':
            errorMessage = t('auth.networkError') || 'Network error. Please check your connection.';
            break;
          case 'TIMEOUT_ERROR':
            errorMessage = t('auth.timeoutError') || 'Request timeout. Please try again.';
            break;
          case 'VALIDATION_ERROR':
            errorMessage = error.message || t('auth.validationError') || 'Please check your input and try again.';
            break;
          case 'SERVER_ERROR':
            errorMessage = t('auth.serverError') || 'Server error. Please try again later.';
            break;
          default:
            errorMessage = error.message || 'Login failed. Please try again.';
        }
      } else if (typeof error === 'string') {
        errorMessage = error;
      } else if (error?.message) {
        errorMessage = error.message;
      } else if (error?.response?.data?.message) {
        errorMessage = error.response.data.message;
      }

      // Additional fallback checks for common error patterns
      const lowerMessage = errorMessage.toLowerCase();
      if (lowerMessage.includes('invalid credentials') || 
          lowerMessage.includes('unauthorized') || 
          lowerMessage.includes('wrong password') ||
          lowerMessage.includes('user not found') ||
          lowerMessage.includes('authentication failed')) {
        errorMessage = t('auth.invalidCredentials') || 'Invalid email or password';
      } else if (lowerMessage.includes('network') || lowerMessage.includes('connection')) {
        errorMessage = t('auth.networkError') || 'Network error. Please check your connection.';
      } else if (lowerMessage.includes('timeout')) {
        errorMessage = t('auth.timeoutError') || 'Request timeout. Please try again.';
      }

      // Set inline error instead of showing alert
      setLoginError(errorMessage);
      // User remains on login screen for retry attempts
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    // Check if Google OAuth is configured
    if (!googleAuthService.isConfigured()) {
      setLoginError('Google OAuth is not configured. Please restart the app and try again.');
      return;
    }

    setLoginError('');
    setIsSubmitting(true);
    
    dispatch(setOAuthInProgress(true));
    
    try {
      const result = await dispatch(googleSignIn()).unwrap();
      dispatch(setOAuthInProgress(false));
      // Root layout will handle navigation to /(tabs)
    } catch (error: any) {
      dispatch(setOAuthInProgress(false));
      
      let errorMessage = t('auth.errors.googleSignInFailed') || 'Google sign-in failed. Please try again.';
      
      if (typeof error === 'string') {
        // Check for specific error messages and translate them
        if (error.includes('cancelled') || error.includes('canceled')) {
          errorMessage = t('auth.errors.googleSignInCancelled') || 'Google sign-in cancelled';
        } else {
          errorMessage = error;
        }
      } else if (error?.message) {
        if (error.message.includes('cancelled') || error.message.includes('canceled')) {
          errorMessage = t('auth.errors.googleSignInCancelled') || 'Google sign-in cancelled';
        } else {
          errorMessage = error.message;
        }
      }
      
      // Keep user on login screen with error message
      setLoginError(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleLanguage = async () => {
    const currentIndex = availableLanguages.indexOf(language);
    const nextLanguage = availableLanguages[(currentIndex + 1) % availableLanguages.length];
    await changeLanguage(nextLanguage);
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
      
      {/* Language Toggle */}
      <TouchableOpacity 
        style={styles.languageToggle}
        onPress={toggleLanguage}
        activeOpacity={0.7}
      >
        <View style={styles.languageToggleContent}>
          <Ionicons 
            name="language" 
            size={18} 
            color={colors.textSecondary} 
            style={styles.languageIcon}
          />
          <Text style={styles.languageText}>
            {language === 'en' ? 'العربية' : 'English'}
          </Text>
        </View>
      </TouchableOpacity>
      
      <View style={styles.header}>
        <View style={styles.logoContainer}>
          <Ionicons name="car-sport" size={40} color={colors.primary} />
        </View>
        <Text style={styles.title}>{t('auth.welcomeBack')}</Text>
        <Text style={styles.subtitle}>{t('auth.signInToContinue')}</Text>
      </View>

      <View style={styles.form}>
        <Input
          label={t('auth.emailAddress')}
          placeholder={t('auth.enterEmail')}
          value={formData.email}
          onChangeText={handleEmailChange}
          keyboardType="email-address"
          autoCapitalize="none"
          icon="mail"
          error={formErrors.email}
        />

        <Input
          label={t('auth.password')}
          placeholder={t('auth.enterPassword')}
          value={formData.password}
          onChangeText={handlePasswordChange}
          secureTextEntry
          icon="lock-closed"
          error={formErrors.password}
        />

        {loginError ? (
          <View style={styles.errorContainer}>
            <Ionicons name="alert-circle" size={20} color={colors.error} />
            <Text style={styles.errorText}>{loginError}</Text>
          </View>
        ) : null}

        <View style={styles.optionsRow}>
          <TouchableOpacity
            style={styles.rememberMe}
            onPress={handleRememberMeToggle}
          >
            <View style={[styles.checkbox, rememberMe && styles.checkboxActive]}>
              {rememberMe && <Ionicons name="checkmark" size={16} color="#FFFFFF" />}
            </View>
            <Text style={styles.rememberMeText}>{t('auth.rememberMe')}</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => router.push('/(auth)/forgot')}>
            <Text style={styles.forgotPassword}>{t('auth.forgotPassword')}</Text>
          </TouchableOpacity>
        </View>

        <Button
          title={t('auth.signIn')}
          onPress={handleLogin}
          loading={isLoading || isSubmitting}
          style={styles.loginButton}
          disabled={isLoading || isSubmitting}
        />

        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>{t('auth.orContinueWith')}</Text>
          <View style={styles.dividerLine} />
        </View>

        <TouchableOpacity 
          style={[styles.googleButton, (isLoading || isSubmitting) && styles.googleButtonDisabled]}
          onPress={handleGoogleSignIn}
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

        <View style={styles.signupPrompt}>
          <Text style={styles.signupText}>{t('auth.dontHaveAccount')} </Text>
          <TouchableOpacity onPress={() => router.push('/(auth)/signup')}>
            <Text style={styles.signupLink}>{t('auth.signUp')}</Text>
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
    paddingBottom: 30,
  },
  languageToggle: {
    alignSelf: isRTL ? 'flex-start' : 'flex-end',
    marginTop: 5,
    marginBottom: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: colors.shadowOpacity || 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  languageToggleContent: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
  },
  languageIcon: {
    marginRight: isRTL ? 0 : 6,
    marginLeft: isRTL ? 6 : 0,
  },
  languageText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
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
  optionsRow: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    marginTop: 4,
  },
  rememberMe: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: colors.textMuted,
    marginRight: isRTL ? 0 : 8,
    marginLeft: isRTL ? 8 : 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  rememberMeText: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  forgotPassword: {
    fontSize: 14,
    color: colors.primary,
    fontWeight: '500',
  },
  loginButton: {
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
  signupPrompt: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  signupText: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  signupLink: {
    fontSize: 14,
    color: colors.primary,
    fontWeight: '600',
  },
});
