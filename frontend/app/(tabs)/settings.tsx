import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Switch, Image, TextInput, ActivityIndicator, RefreshControl, InteractionManager, ScrollView } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import useKeyboardAwareConfig from '../../hooks/useKeyboardAwareConfig';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDispatch, useSelector } from 'react-redux';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { AppDispatch, RootState } from '../../store';
import { logout, updateProfile } from '../../store/slices/authSlice';
import { setTheme } from '../../store/slices/themeSlice';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';
import Toast from '../../components/Toast';
import i18n, { SupportedLanguage } from '../../lib/i18n';
import { cacheManager } from '../../services/cache';
import { clearImageCache } from '../../utils/imageCache';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CustomAlert } from '../../components/CustomAlert';

// Cache info interface for the new system
interface CacheInfo {
  memoryUsage: number;
  persistentUsage: number;
  imageCache: number;
  reduxCache: number;
  total: number;
}

// Helper function to format bytes
const formatBytes = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
};

function SettingsScreenComponent() {
  const dispatch = useDispatch<AppDispatch>();
  const { user, isAuthenticated } = useSelector((state: RootState) => state.auth);
  const { theme } = useSelector((state: RootState) => state.theme);
  const [isScreenReady, setIsScreenReady] = useState(false);
  const insets = useSafeAreaInsets();

  // Defer heavy operations until after navigation is complete
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      setIsScreenReady(true);
    });
    
    return () => task.cancel();
  }, []);
  const { colors, isDark } = useTheme();
  const { language, changeLanguage, isRTL, t, availableLanguages } = useLanguage();

  // Debug authentication state
  useEffect(() => {
    console.log('Settings Screen - Auth State:', { 
      hasUser: !!user, 
      isAuthenticated, 
      userRole: user?.role 
    });
  }, [user, isAuthenticated]);

  // Debug theme state
  useEffect(() => {
    console.log('Settings Screen - Theme State:', { theme });
  }, [theme]);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    name: user?.name || '',
    email: user?.email || '',
  });
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    type: 'success' | 'error' | 'info';
  }>({
    visible: false,
    message: '',
    type: 'info',
  });
  

  // Cache management state
  const [cacheInfo, setCacheInfo] = useState<CacheInfo>({
    memoryUsage: 0,
    persistentUsage: 0,
    imageCache: 0,
    reduxCache: 0,
    total: 0
  });
  const [cacheLoading, setCacheLoading] = useState(false);
  const [cacheClearing, setCacheClearing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Theme and language are already loaded in the main layout and ThemeProvider
  // No need to reload them here
  const scrollViewRef = useRef(null);
  const keyboardConfig = useKeyboardAwareConfig({ 
    screenType: 'settings',
    scrollViewRef 
  });

  const handleLogout = async () => {
    CustomAlert.alert(
      t('settings.logoutConfirmTitle') || 'Logout',
      t('settings.logoutConfirmMessage') || 'Are you sure you want to logout?',
      [
        { text: t('settings.logoutCancel') || t('common.cancel') || 'Cancel', role: 'cancel' },
        {
          text: t('settings.logoutConfirm') || t('settings.logout') || 'Logout',
          role: 'destructive',
          onPress: async () => {
            try {
              await dispatch(logout()).unwrap();
              try { router.replace('/(auth)/login'); } catch {}
            } catch (error) {
              console.error('Logout error:', error);
              try { router.replace('/(auth)/login'); } catch {}
            }
          },
        },
      ]
    );
  };

  const handleEdit = () => {
    setIsEditing(true);
    setEditForm({
      name: user?.name || '',
      email: user?.email || '',
    });
  };

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToast({ visible: true, message, type });
  };

  const hideToast = () => {
    setToast(prev => ({ ...prev, visible: false }));
  };

  const handleSave = async () => {
    try {
      setIsSaving(true);
      await dispatch(updateProfile(editForm)).unwrap();
      // Show success message without navigation
      setIsEditing(false);
      showToast(t('settings.profileUpdated') || 'Profile updated successfully', 'success');
    } catch (error: any) {
      // Show error message without navigation
      const fallback = t('settings.profileUpdateFailed') || 'Failed to update profile';
      const errorMessage = typeof error === 'string' ? error : error?.message;
      showToast(errorMessage || fallback, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
    setEditForm({
      name: user?.name || '',
      email: user?.email || '',
    });
  };

  const handleThemeToggle = async () => {
    console.log('Theme toggle clicked - Current theme:', theme);
    const themes: ('dark' | 'light' | 'system')[] = ['dark', 'light', 'system'];
    const currentIndex = themes.indexOf(theme);
    const nextTheme = themes[(currentIndex + 1) % themes.length];
    
    console.log('Changing theme to:', nextTheme);
    
    try {
      // Use the theme context method which handles immediate UI updates
      // This prevents navigation disruption
      await dispatch(setTheme(nextTheme as any)).unwrap();
    } catch (error) {
      console.error('Failed to change theme:', error);
      // Don't show alert to avoid disrupting user experience
    }
  };

  const handleLanguageChange = async () => {
    const newLanguage = (language === 'en' ? 'ar' : 'en') as SupportedLanguage;
    try {
      await changeLanguage(newLanguage);
      const nextT = i18n.getFixedT(newLanguage);
      showToast(nextT('settings.languageUpdated') || (newLanguage === 'ar' ? 'تم تحديث اللغة بنجاح' : 'Language updated successfully'), 'success');
    } catch (error: any) {
      const nextT = i18n.getFixedT(newLanguage);
      showToast(nextT('settings.languageUpdateFailed') || (newLanguage === 'ar' ? 'فشل تحديث اللغة' : 'Failed to update language'), 'error');
    }
  };

  // Cache management functions using new smart cache system
  const loadCacheInfo = useCallback(async () => {
    setCacheLoading(true);
    try {
      // Get smart cache stats
      const cacheStats = await cacheManager.getStats();
      
      // Get image cache size (approximate)
      let imageCacheSize = 0;
      try {
        // This is an approximation since we can't easily measure Expo Image cache
        imageCacheSize = Math.round(cacheStats.memoryUsage * 0.6); // Assume 60% is images
      } catch (error) {
        console.warn('Could not calculate image cache size:', error);
      }
      
      // Get Redux cache size from AsyncStorage
      let reduxCacheSize = 0;
      try {
        const keys = ['persist:cars', 'persist:brands', 'persist:categories', 'persist:theme', 'persist:language'];
        for (const key of keys) {
          const data = await AsyncStorage.getItem(key);
          if (data) {
            reduxCacheSize += new Blob([data]).size;
          }
        }
      } catch (error) {
        console.warn('Could not calculate Redux cache size:', error);
      }
      
      const info: CacheInfo = {
        memoryUsage: cacheStats.memoryUsage || 0,
        persistentUsage: cacheStats.persistentUsage || 0,
        imageCache: imageCacheSize,
        reduxCache: reduxCacheSize,
        total: (cacheStats.memoryUsage || 0) + (cacheStats.persistentUsage || 0) + imageCacheSize + reduxCacheSize
      };
      
      setCacheInfo(info);
    } catch (error) {
      console.warn('Failed to load cache info:', error);
    } finally {
      setCacheLoading(false);
    }
  }, []);

  const handleClearCache = async () => {
    CustomAlert.alert(
      t('settings.clearCache') || 'Clear Cache',
      t('settings.clearCacheConfirm') || 'This will clear all cached images and data. Are you sure?',
      [
        { text: t('common.cancel') || 'Cancel', role: 'cancel' },
        {
          text: t('common.clear') || 'Clear',
          role: 'destructive',
          onPress: async () => {
            setCacheClearing(true);
            try {
              // Clear smart cache system
              await cacheManager.clear();

              // Clear image cache
              await clearImageCache();

              // Clear Redux persisted cache
              const keys = ['persist:cars', 'persist:brands', 'persist:categories', 'persist:theme', 'persist:language'];
              await AsyncStorage.multiRemove(keys);

              await loadCacheInfo(); // Refresh cache info
              showToast(t('settings.cacheCleared') || 'Cache cleared successfully', 'success');
            } catch (error) {
              showToast(t('settings.cacheClearFailed') || 'Failed to clear cache', 'error');
            } finally {
              setCacheClearing(false);
            }
          },
        },
      ]
    );
  };

  const handleThemeSelection = (selectedTheme: 'light' | 'dark' | 'system') => {
    dispatch(setTheme(selectedTheme as any));
  };

  // Handle refresh
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadCacheInfo();
      showToast(t('settings.cacheRefreshed') || 'Cache info refreshed', 'success');
    } catch (error) {
      showToast(t('settings.cacheRefreshFailed') || 'Failed to refresh cache info', 'error');
    } finally {
      setRefreshing(false);
    }
  }, [loadCacheInfo, t]);

  // Load cache info on component mount
  useEffect(() => {
    if (isScreenReady) {
      loadCacheInfo();
    }
  }, [isScreenReady]);

  // Reload cache info when screen is focused
  useFocusEffect(
    useCallback(() => {
      if (!isScreenReady) return;
      loadCacheInfo();
    }, [isScreenReady, loadCacheInfo])
  );


  const styles = createStyles(colors, isRTL);

  // Show minimal skeleton while screen is getting ready
  if (!isScreenReady) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}> 
        <StatusBar style={colors.statusBar as any} backgroundColor={colors.background} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style={colors.statusBar as any} backgroundColor={colors.background} />
      
      <Toast
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onHide={hideToast}
      />
      
      <View style={styles.header}>
        <Text style={styles.title}>{t('settings.title')}</Text>
      </View>

      <KeyboardAwareScrollView 
        ref={scrollViewRef}
        style={styles.content} 
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
            title={t('settings.refreshingCache') || 'Refreshing cache info...'}
            titleColor={colors.text}
          />
        }
        {...keyboardConfig}
      >
        <ScrollView style = {{paddingBottom: insets.bottom === 0 ? 10 : 10 + insets.bottom}}>
          {/* Centered Profile Picture */}
          <View style={styles.profileContainer}>
            <View style={styles.profileIconContainer}>
              <Ionicons name="person-circle" size={80} color={colors.primary} />
            </View>
          </View>

          {/* Profile Info Card */}
          <View style={isEditing ? styles.profileCardEditing : styles.profileCard}>
            {isEditing ? (
              <View style={styles.editContainer}>
                <TextInput
                  style={styles.editInput}
                  value={editForm.name}
                  onChangeText={(text) => setEditForm({ ...editForm, name: text })}
                  placeholder={t('settings.fullName')}
                  placeholderTextColor={colors.textMuted}
                />
                <TextInput
                  style={styles.editInput}
                  value={editForm.email}
                  onChangeText={(text) => setEditForm({ ...editForm, email: text })}
                  placeholder={t('settings.email')}
                  placeholderTextColor={colors.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
                <View style={styles.editActions}>
                  <TouchableOpacity 
                    style={[styles.saveButton, isSaving && styles.saveButtonDisabled]} 
                    onPress={handleSave}
                    disabled={isSaving}
                  >
                    <Text style={styles.saveButtonText}>
                      {isSaving ? (t('settings.savingProfile') || 'Saving...') : (t('settings.saveProfile') || 'Save')}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity 
                    style={styles.cancelButton} 
                    onPress={handleCancel}
                    disabled={isSaving}
                  >
                    <Text style={styles.cancelButtonText}>{t('settings.cancelEdit') || t('common.cancel') || 'Cancel'}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={styles.profileRow}>
                <View style={styles.profileInfo}>
                  <Text style={styles.profileName}>{user?.name || t('settings.defaultName') || 'Admin User'}</Text>
                  <Text style={styles.profileEmail}>{user?.email || ''}</Text>
                </View>
                <TouchableOpacity style={styles.editButton} onPress={handleEdit}>
                  <Ionicons name="create" size={16} color="#FFFFFF" />
                  <Text style={styles.editButtonText}>{t('settings.editProfile') || 'Edit'}</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Change Password Card */}
          <View style={styles.settingCard}>
            <TouchableOpacity style={styles.settingCardContent} onPress={() => router.push('/(auth)/change-password')}>
              <View style={styles.settingIcon}>
                <Ionicons name="lock-closed" size={20} color={colors.primary} />
              </View>
              <View style={styles.settingTextContainer}>
                <Text style={styles.settingTitle}>{t('settings.changePassword')}</Text>
                <Text style={styles.settingSubtitle}>{t('settings.changePasswordDescription') || 'Update your account password'}</Text>
              </View>
              <Ionicons name={isRTL ? "chevron-back" : "chevron-forward"} size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Modern Theme Selection Card */}
          <View style={styles.settingCard}>
            <View style={styles.settingCardContent}>
              <View style={styles.settingIcon}>
                <Ionicons name="color-palette" size={20} color={colors.primary} />
              </View>
              <View style={styles.settingTextContainer}>
                <Text style={styles.settingTitle}>{t('settings.theme')}</Text>
              </View>
            </View>
            
            <View style={styles.themeSelector}>
              {(['light', 'dark', 'system'] as const).map((themeOption) => (
                <TouchableOpacity
                  key={themeOption}
                  style={[
                    styles.themeButton,
                    theme === themeOption && styles.themeButtonActive
                  ]}
                  onPress={() => handleThemeSelection(themeOption)}
                >
                  <Ionicons 
                    name={themeOption === 'light' ? 'sunny' : themeOption === 'dark' ? 'moon' : 'phone-portrait'} 
                    size={18} 
                    color={theme === themeOption ? colors.background : colors.text} 
                  />
                  <Text style={[
                    styles.themeButtonText,
                    theme === themeOption && styles.themeButtonTextActive
                  ]}>
                    {themeOption === 'light' ? t('settings.light') || 'Light' : 
                    themeOption === 'dark' ? t('settings.dark') || 'Dark' : 
                    t('settings.system') || 'System'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Modern Language Toggle Card */}
          <View style={styles.settingCard}>
            <View style={styles.settingCardContent}>
              <View style={styles.settingIcon}>
                <Ionicons name="language" size={20} color={colors.primary} />
              </View>
              <View style={styles.settingTextContainer}>
                <Text style={styles.settingTitle}>{t('settings.language')}</Text>
              </View>
            </View>
            
            <View style={styles.languageToggle}>
              <TouchableOpacity
                style={[
                  styles.languageButton,
                  isRTL ? styles.languageButtonRight : styles.languageButtonLeft,
                  language === 'en' && styles.languageButtonActive
                ]}
                onPress={() => language !== 'en' && handleLanguageChange()}
              >
                <Text style={[
                  styles.languageButtonText,
                  language === 'en' && styles.languageButtonTextActive
                ]}>
                  {t('settings.english') || 'English'}
                </Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[
                  styles.languageButton,
                  isRTL ? styles.languageButtonLeft : styles.languageButtonRight,
                  language === 'ar' && styles.languageButtonActive
                ]}
                onPress={() => language !== 'ar' && handleLanguageChange()}
              >
                <Text style={[
                  styles.languageButtonText,
                  language === 'ar' && styles.languageButtonTextActive
                ]}>
                  {t('settings.arabic') || 'العربية'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Cache Management Card */}
          <View style={styles.settingCard}>
            <TouchableOpacity style={styles.settingCardContent} onPress={handleClearCache}>
              <View style={styles.settingIcon}>
                <Ionicons name="folder" size={20} color={colors.primary} />
              </View>
              <View style={styles.settingTextContainer}>
                <Text style={styles.settingTitle}>{t('settings.clearCache') || 'Clear Cache'}</Text>
                <Text style={styles.settingSubtitle}>
                  {cacheLoading 
                    ? (t('settings.loadingCache') || 'Loading cache info...')
                    : `${t('settings.totalCacheSize') || 'Total Cache'}: ${formatBytes(cacheInfo.total)}`
                  }
                </Text>
              </View>
              {cacheClearing ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Ionicons name="trash-outline" size={20} color={colors.error} />
              )}
            </TouchableOpacity>
          </View>

          {/* Logout Card */}
          <View style={styles.settingCard}>
            <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
              <View style={styles.settingIcon}>
                <Ionicons name="log-out" size={20} color={colors.error} />
              </View>
              <Text style={styles.logoutText}>{t('settings.logout')}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAwareScrollView>
    </View>
  );
}

const createStyles = (colors: any, isRTL: boolean = false) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,

  },
  header: {
    paddingHorizontal: 14,
    paddingTop: 40,
    paddingBottom: 20,
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    color: colors.text,
    textAlign: isRTL ? 'right' : 'left',
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 90,
  },
  profileContainer: {
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 24,
  },
  profileImage: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 3,
    borderColor: colors.primary,
  },
  profileIconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileCard: {
    backgroundColor: colors.card,
    marginHorizontal: 14,
    marginBottom: 24,
    borderRadius: 16,
    padding: 20,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  profileCardEditing: {
    backgroundColor: colors.card,
    marginHorizontal: 14,
    marginBottom: 24,
    borderRadius: 16,
    padding: 20,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  profileRow: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  profileInfo: {
    flex: 1,
    paddingRight: isRTL ? 0 : 12,
    paddingLeft: isRTL ? 12 : 0,
  },
  editContainer: {
    width: '100%',
  },
  profileName: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 4,
    textAlign: isRTL ? 'right' : 'left',
  },
  profileEmail: {
    fontSize: 14,
    color: colors.textMuted,
    textAlign: isRTL ? 'right' : 'left',
  },
  editButton: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: colors.primary,
    justifyContent: 'center',
  },
  editButtonText: {
    fontSize: 14,
    color: '#FFFFFF',
    fontWeight: '600',
    marginLeft: isRTL ? 0 : 6,
    marginRight: isRTL ? 6 : 0,
  },
  editActions: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 16,
  },
  saveButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  saveButtonDisabled: {
    backgroundColor: colors.textMuted,
    opacity: 0.6,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  cancelButton: {
    backgroundColor: colors.error,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  cancelButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  editInput: {
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.input || colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 12,
    textAlign: isRTL ? 'right' : 'left',
    writingDirection: isRTL ? 'rtl' : 'ltr',
    height: 48,
  },
  settingCard: {
    backgroundColor: colors.card,
    marginHorizontal: 14,
    marginBottom: 16,
    borderRadius: 16,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  settingCardContent: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    minHeight: 56,
    justifyContent: "space-between",
    
  },
  separator: {
    height: 1,
    backgroundColor: colors.border,
    marginHorizontal: 20,
  },
  settingTextContainer: {
    flex: 1,
    marginLeft: isRTL ? 0 : 16,
    marginRight: isRTL ? 16 : 0,
  },
  settingIcon: {
    width: 36,
    height: 36,
    backgroundColor: colors.background,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 2,
    textAlign: isRTL ? 'right' : 'left',
  },
  settingSubtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: isRTL ? 'right' : 'left',
  },
  logoutButton: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    minHeight: 56,
  },
  logoutText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.error,
    marginLeft: isRTL ? 0 : 16,
    marginRight: isRTL ? 16 : 0,
  },

  // Modern Theme Selector Styles
  settingHeader: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
  },
  themeSelector: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingBottom: 16,
    gap: 8,
  },
  themeButton: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  themeButtonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  themeButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.text,
    marginTop: 4,
    textAlign: 'center',
  },
  themeButtonTextActive: {
    color: colors.background,
  },

  // Modern Language Toggle Styles
  languageToggle: {
    flexDirection: 'row',
    paddingHorizontal: 10,
    paddingBottom: 5,
    backgroundColor: colors.border,
    marginHorizontal: 20,
    marginBottom: 16,
    borderRadius: 12,
    padding: 4,
  },
  languageButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 8,
  },
  languageButtonLeft: {
    marginRight: 2,
  },
  languageButtonRight: {
    marginLeft: 2,
  },
  languageButtonActive: {
    backgroundColor: colors.primary,
  },
  languageButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  languageButtonTextActive: {
    color: colors.background,
  },

});

// Export memoized version for better performance
export default React.memo(SettingsScreenComponent);
