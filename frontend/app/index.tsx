import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ImageBackground, TouchableOpacity, ActivityIndicator, BackHandler } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useTheme } from '../contexts/ThemeContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { RootState } from '../store';

export default function WelcomeScreen() {
  const { colors, isDark } = useTheme();
  const { t, isRTL, language } = useLanguage();
  const styles = createStyles(colors, isRTL);
  const heroimage = require('../assets/images/CarSplash.jpg');
  const insets = useSafeAreaInsets();
  const { isAuthenticated, pendingVerification, isOAuthInProgress } = useSelector((state: RootState) => state.auth);

  // Block back button on the loading screen during OAuth
  useEffect(() => {
    if (isOAuthInProgress) {
      const backHandler = BackHandler.addEventListener('hardwareBackPress', () => {
        return true; // Block back button
      });

      return () => backHandler.remove();
    }
  }, [isOAuthInProgress]);

  // Redirect authenticated users away from the welcome screen
  useEffect(() => {
    if (isOAuthInProgress) return;
    
    if (pendingVerification) {
      try { router.replace('/(auth)/verify'); } catch {}
      return;
    }
    if (isAuthenticated) {
      try { router.replace('/(tabs)'); } catch {}
    }
  }, [isAuthenticated, pendingVerification, isOAuthInProgress]);
  
  // Show loading screen during OAuth
  if (isOAuthInProgress) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <StatusBar style={colors.statusBar as any} backgroundColor={colors.background as any} />
        <View style={[styles.overlay, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.subtitle, { marginTop: 20, textAlign: 'center', writingDirection: isRTL ? 'rtl' : 'ltr' }]}>
            {t('auth.completingSignIn') || (language === 'ar' ? 'جارٍ إتمام تسجيل الدخول...' : 'Completing sign-in...')}
          </Text>
        </View>
      </View>
    );
  }
  
  // While redirecting, render nothing to avoid flicker
  if (isAuthenticated || pendingVerification) {
    return null;
  }

  return (

    <ImageBackground
      source={heroimage}
      style={styles.container}
    >
      <StatusBar style={colors.statusBar as any} backgroundColor={isDark ? 'transparent' : (colors.background as any)} />
      <View style={[styles.overlay, 
        {
          paddingBottom: insets.bottom === 0 ? 20 : 40 + insets.bottom
        }
      ]}>
        <View style={styles.content}>
          <Text style={[styles.title, { textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }]}>
            {t('welcome.title1')}
          </Text>
          <Text style={[styles.title, { textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }]}>
            {t('welcome.title2')}
          </Text>
          <Text style={[styles.titleAccent, { textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }]}>
            {t('welcome.title3')}
          </Text>
          
          <Text style={[styles.subtitle, { textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }]}>
            {t('welcome.subtitle')}
          </Text>
          
          <TouchableOpacity
            style={styles.button}
            onPress={() => router.push('/(auth)/login')}
          >
            <Text style={styles.buttonText}>
              {t('welcome.letsGo') || (language === 'ar' ? 'لنبدأ' : "Let's Go")}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </ImageBackground>
  );
}

const createStyles = (colors: any, isRTL: boolean) => StyleSheet.create({
  container: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    backgroundColor: colors.isDark ? 'rgba(26, 26, 46, 0.7)' : 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'flex-end',
    paddingHorizontal: 14,
    paddingBottom: 30,
  },
  content: {
    alignItems: isRTL ? 'flex-end' : 'flex-start',
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#FFFFFF',
    lineHeight: 38,
  },
  titleAccent: {
    fontSize: 32,
    fontWeight: 'bold',
    color: colors.primary,
    lineHeight: 38,
    marginBottom: 14,
  },
  subtitle: {
    fontSize: 16,
    color: colors.isDark ? '#B0B0B0' : '#E0E0E0',
    lineHeight: 24,
    marginBottom: 30,
  },
  button: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 16,
    paddingHorizontal: 32,
    borderRadius: 25,
    alignSelf: 'stretch',
    alignItems: 'center',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  buttonText: {
    color: colors.isDark ? '#1A1A2E' : '#000000',
    fontSize: 16,
    fontWeight: '600',
  },
});
