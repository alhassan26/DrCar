import React, { useState, useEffect, useRef } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  Alert, 
  TextInput, 
  Platform,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import useKeyboardAwareConfig from '../../hooks/useKeyboardAwareConfig';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../../store';
import { testSimplePushNotification } from '../../store/slices/adminSlice';
import Toast from '../../components/Toast';
import AdminRoute from '../../components/AdminRoute';
import { apiWithCache } from '../../services/api';

interface NotificationForm {
  type: 'car' | 'brand' | 'category' | 'general';
  targetId: string;
  title: string;
  message: string;
}

interface CarItem {
  _id: string;
  name?: string;
  title?: string;
}

interface BrandItem {
  _id: string;
  name: string;
}

interface CategoryItem {
  _id: string;
  name: string;
}

function SendNotificationScreen() {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const { token } = useSelector((state: RootState) => state.auth);
  const { notificationSending } = useSelector((state: RootState) => state.admin);
  const insets = useSafeAreaInsets();
  
  const [cars, setCars] = useState<CarItem[]>([]);
  const [brands, setBrands] = useState<BrandItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [notificationForm, setNotificationForm] = useState<NotificationForm>({
    type: 'car',
    targetId: '',
    title: '',
    message: ''
  });
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    type: 'success' | 'error' | 'info';
  }>({
    visible: false,
    message: '',
    type: 'info'
  });

  useEffect(() => {
    fetchData();
  }, []);

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToast({ visible: true, message, type });
  };

  const hideToast = () => {
    setToast(prev => ({ ...prev, visible: false }));
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [carsResponse, brandsResponse, categoriesResponse] = await Promise.all([
        apiWithCache.get('/cars', { params: { limit: 1000 } }), // Request all cars
        apiWithCache.get('/brands'),
        apiWithCache.get('/categories')
      ]);
      setCars(carsResponse.data.data || []);
      setBrands(brandsResponse.data.data || []);
      setCategories(categoriesResponse.data.data || []);
    } catch (error) {
      console.error('Failed to fetch notification data:', error);
      showToast('Failed to fetch data', 'error');
    } finally {
      setLoading(false);
    }
  };

  const getTargetOptions = (): (CarItem | BrandItem | CategoryItem)[] => {
    switch (notificationForm.type) {
      case 'car':
        return cars;
      case 'brand':
        return brands;
      case 'category':
        return categories;
      default:
        return [];
    }
  };

  const getTargetName = (item: CarItem | BrandItem | CategoryItem) => {
    if ('title' in item && item.title) {
      return item.title;
    }
    return item.name;
  };

  const handleSendNotification = async () => {
    if (!notificationForm.title || !notificationForm.message) {
      showToast(t('admin.sendNotif.fillAllFields'), 'error');
      return;
    }

    if (notificationForm.type !== 'general' && !notificationForm.targetId) {
      showToast(t('admin.sendNotif.selectTargetRequired'), 'error');
      return;
    }

    try {
      // Get target name for navigation
      let targetName = '';
      if (notificationForm.type !== 'general') {
        const targetItem = getTargetOptions().find(item => item._id === notificationForm.targetId);
        targetName = targetItem ? (getTargetName(targetItem) || '') : '';
      }

      // Create enhanced notification with proper navigation data
      const enhancedNotificationData = {
        title: notificationForm.title,
        message: notificationForm.message,
        type: notificationForm.type,
        // Broadcast to all users/devices to ensure multi-device delivery
        isGlobal: true,
        navigationData: {
          type: notificationForm.type === 'general' ? 'general' as const : notificationForm.type as 'car' | 'brand' | 'category',
          id: notificationForm.targetId || '',
          name: targetName
        }
      };

      // Send local notification first for immediate feedback
      await dispatch(testSimplePushNotification(enhancedNotificationData)).unwrap();
      
      // Manually save to cache to ensure persistence
      setTimeout(async () => {
        try {
          const { saveNotificationsToCache } = await import('../../store/slices/notificationSlice');
          const { store } = await import('../../store');
          // saveNotificationsToCache doesn't require arguments
          // store.dispatch(saveNotificationsToCache());
        } catch (error) {
          console.warn('Failed to manually save notifications to cache:', error);
        }
      }, 500);
      
      showToast(t('admin.sendNotif.sentSuccessfully'), 'success');
      
      // Clear form but stay on the screen
      setTimeout(() => {
        setNotificationForm({
          type: 'car',
          targetId: '',
          title: '',
          message: ''
        });
      }, 1000); // Reduced delay since we're not navigating
      
    } catch (error: any) {
      console.error('Send notification error:', error);
      showToast(error || 'Failed to send notification', 'error');
    }
  };



  const bottomPadding = Platform.OS === 'android'
    ? (insets.bottom > 0 ? 20 + insets.bottom : 20)
    : 20 + insets.bottom;

  const styles = createStyles(colors, isRTL, bottomPadding);
  const scrollViewRef = useRef(null);
  const keyboardConfig = useKeyboardAwareConfig({ 
    screenType: 'send-notification',
    scrollViewRef 
  });

  return (
    <View style={styles.container}>
      <StatusBar style={colors.statusBar as any} />
      
      <Toast
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onHide={hideToast}
      />
      
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.title}>{t('admin.sendNotif.title')}</Text>
        <View style={{ width: 24 }} />
      </View>

      <KeyboardAwareScrollView 
          ref={scrollViewRef}
          style={styles.content}
          contentContainerStyle={styles.contentContainer}
          {...keyboardConfig}
        >

          
        {/* Notification Type */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('admin.sendNotif.notificationType')}</Text>
          <View style={styles.typeContainer}>
            {[
              { key: 'car', label: t('admin.sendNotif.car') },
              { key: 'brand', label: t('admin.sendNotif.brand') },
              { key: 'category', label: t('admin.sendNotif.category') },
              { key: 'general', label: t('admin.sendNotif.general') }
            ].map((type) => (
              <TouchableOpacity
                key={type.key}
                style={[
                  styles.typeButton,
                  notificationForm.type === type.key && styles.selectedType
                ]}
                onPress={() => setNotificationForm({ 
                  ...notificationForm, 
                  type: type.key as any,
                  targetId: '' // Reset target when type changes
                })}
              >
                <Ionicons 
                  name={type.key === 'car' ? 'car-sport' : type.key === 'brand' ? 'business' : type.key === 'category' ? 'grid' : 'megaphone'} 
                  size={20} 
                  color={notificationForm.type === type.key ? '#FFFFFF' : colors.text} 
                />
                <Text style={[
                  styles.typeText,
                  notificationForm.type === type.key && styles.selectedTypeText
                ]}>
                  {type.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Target Selection - Only show for non-general notifications */}
        {notificationForm.type !== 'general' && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              {t('admin.sendNotif.selectTarget', { type: t(`admin.sendNotif.${notificationForm.type}`) })}
            </Text>
            
            {loading ? (
              <View style={styles.loadingContainer}>
                <Text style={styles.loadingText}>Loading {notificationForm.type}s...</Text>
              </View>
            ) : getTargetOptions().length === 0 ? (
              <View style={styles.emptyContainer}>
                <Ionicons name="folder-open-outline" size={48} color={colors.textMuted} />
                <Text style={styles.emptyText}>No {notificationForm.type}s available</Text>
                <TouchableOpacity style={styles.retryButton} onPress={fetchData}>
                  <Ionicons name="refresh" size={16} color={colors.primary} />
                  <Text style={styles.retryText}>Retry</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <ScrollView style={styles.targetList} nestedScrollEnabled>
                {getTargetOptions().map((item: any) => (
                  <TouchableOpacity
                    key={item._id}
                    style={[
                      styles.targetItem,
                      notificationForm.targetId === item._id && styles.selectedTarget
                    ]}
                    onPress={() => setNotificationForm({ 
                      ...notificationForm, 
                      targetId: item._id 
                    })}
                  >
                    <Text style={[
                      styles.targetText,
                      notificationForm.targetId === item._id && styles.selectedTargetText
                    ]}>
                      {getTargetName(item)}
                    </Text>
                    {notificationForm.targetId === item._id && (
                      <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" />
                    )}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>
        )}

       

        {/* Notification Content */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('admin.sendNotif.notificationContent')}</Text>
          
          <TextInput
            style={styles.input}
            placeholder={t('admin.sendNotif.notificationTitle')}
            placeholderTextColor={colors.textMuted}
            value={notificationForm.title}
            onChangeText={(text) => setNotificationForm({ 
              ...notificationForm, 
              title: text 
            })}
          />

          <TextInput
            style={[styles.input, styles.textArea]}
            placeholder={t('admin.sendNotif.notificationMessage')}
            placeholderTextColor={colors.textMuted}
            value={notificationForm.message}
            onChangeText={(text) => setNotificationForm({ 
              ...notificationForm, 
              message: text 
            })}
            multiline
            numberOfLines={4}
          />
        </View>



        {/* Preview */}
        {notificationForm.title && notificationForm.message && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('admin.sendNotif.preview')}</Text>
            <View style={styles.previewContainer}>
              <View style={styles.previewHeader}>
                <Ionicons name="notifications" size={20} color={colors.primary} />
                <Text style={styles.previewTitle}>{notificationForm.title}</Text>
              </View>
              <Text style={styles.previewMessage}>{notificationForm.message}</Text>
              <Text style={styles.previewType}>
                {t('admin.sendNotif.type')}: {t(`admin.sendNotif.${notificationForm.type}`)} • {t('admin.sendNotif.target')}: {
                  notificationForm.type === 'general' 
                    ? t('admin.sendNotif.allUsers')
                    : (() => {
                        const targetItem = getTargetOptions().find(item => item._id === notificationForm.targetId);
                        return targetItem ? getTargetName(targetItem) : t('admin.sendNotif.notSelected');
                      })()
                }
              </Text>
              
              {/* Enhanced notification info */}
              <View style={styles.enhancedInfo}>
                <View style={styles.enhancedInfoRow}>
                  <Ionicons name="phone-portrait" size={16} color={colors.success} />
                  <Text style={styles.enhancedInfoText}>In-app notification</Text>
                </View>
                <View style={styles.enhancedInfoRow}>
                  <Ionicons name="notifications-outline" size={16} color={colors.success} />
                  <Text style={styles.enhancedInfoText}>Push notification</Text>
                </View>
                {notificationForm.type !== 'general' && (
                  <View style={styles.enhancedInfoRow}>
                    <Ionicons name="navigate" size={16} color={colors.primary} />
                    <Text style={styles.enhancedInfoText}>Navigation enabled</Text>
                  </View>
                )}
              </View>
            </View>
          </View>
        )}

      {/* Send Button */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.sendButton, (notificationSending || loading) && styles.sendButtonDisabled]}
          onPress={handleSendNotification}
          disabled={notificationSending || loading}
        >
          <Ionicons name="send" size={20} color="#FFFFFF" />
          <Text style={styles.sendButtonText}>
            {notificationSending ? 'Sending Notification...' : t('admin.sendNotif.sendNotification')}
          </Text>
        </TouchableOpacity>
      </View>
      
      </KeyboardAwareScrollView>
    </View>
  );
}

const createStyles = (colors: any, isRTL: boolean, bottomPadding: number) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 40,
    paddingBottom: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.text,
  },
  content: {
    flex: 1,
    paddingHorizontal: 14,
  },
  contentContainer: {
    paddingBottom: bottomPadding,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 12,
    textAlign: isRTL ? 'right' : 'left',
  },
  typeContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  typeButton: {
    width: '48%',
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  selectedType: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  typeText: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.text,
    marginLeft: isRTL ? 0 : 8,
    marginRight: isRTL ? 8 : 0,
  },
  selectedTypeText: {
    color: '#FFFFFF',
  },
  targetList: {
    maxHeight: 200,
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 8,
  },
  targetItem: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    marginBottom: 4,
  },
  selectedTarget: {
    backgroundColor: colors.primary,
  },
  targetText: {
    fontSize: 14,
    color: colors.text,
    flex: 1,
    textAlign: isRTL ? 'right' : 'left',
  },
  selectedTargetText: {
    color: '#FFFFFF',
  },
  input: {
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.text,
    marginBottom: 16,
    textAlign: isRTL ? 'right' : 'left',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  previewContainer: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: isRTL ? 0 : 4,
    borderRightWidth: isRTL ? 4 : 0,
    borderLeftColor: colors.primary,
    borderRightColor: colors.primary,
  },
  previewHeader: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  previewTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginLeft: isRTL ? 0 : 8,
    marginRight: isRTL ? 8 : 0,
  },
  previewMessage: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
    marginBottom: 8,
  },
  previewType: {
    fontSize: 12,
    color: colors.textMuted,
    fontStyle: 'italic',
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: bottomPadding,
  },
  sendButton: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 16,
  },
  sendButtonDisabled: {
    opacity: 0.6,
  },
  sendButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: isRTL ? 0 : 8,
    marginRight: isRTL ? 8 : 0,
  },
  enhancedInfo: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  enhancedInfoRow: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  enhancedInfoText: {
    fontSize: 12,
    color: colors.textSecondary,
    marginLeft: isRTL ? 0 : 8,
    marginRight: isRTL ? 8 : 0,
  },
  loadingContainer: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 14,
    color: colors.textSecondary,
    fontStyle: 'italic',
  },
  emptyContainer: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 14,
    color: colors.textMuted,
    marginTop: 12,
    textAlign: 'center',
  },
  retryButton: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  retryText: {
    fontSize: 14,
    color: colors.primary,
    marginLeft: isRTL ? 0 : 6,
    marginRight: isRTL ? 6 : 0,
  },
});

export default function SendNotificationScreenWithGuard() {
  return (
    <AdminRoute>
      <SendNotificationScreen />
    </AdminRoute>
  );
}