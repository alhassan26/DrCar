import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, FlatList, Image, RefreshControl, ActivityIndicator , TextInput, Modal, InteractionManager, Platform} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useSelector } from 'react-redux';
import { RootState } from '../../store';
import Toast from '../../components/Toast';
import AdminRoute from '../../components/AdminRoute';
import CachedImage from '../../components/ui/CachedImage';
import { apiWithCache } from '../../services/api';
import { CustomAlert } from '../../components/CustomAlert';

function BrandsManagementScreen() {
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const { token } = useSelector((state: RootState) => state.auth);
  const insets = useSafeAreaInsets();
  const [brands, setBrands] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingBrand, setEditingBrand] = useState<any>(null);
  const [newBrand, setNewBrand] = useState<{ name: string; logo: string | null }>({ name: '', logo: null });
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<{ visible: boolean; message: string; type: 'success' | 'error' | 'info' }>({ visible: false, message: '', type: 'info' });

  // Defer initial fetch to after interactions to avoid scheduling updates during insertion phase
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      fetchBrands();
    });
    return () => task.cancel();
  }, []);

  // Refetch when the screen regains focus
  useFocusEffect(
    React.useCallback(() => {
      const task = InteractionManager.runAfterInteractions(() => {
        fetchBrands();
      });
      return () => task.cancel();
    }, [])
  );

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToast({ visible: true, message, type });
  };

  const hideToast = () => {
    setToast(prev => ({ ...prev, visible: false }));
  };

  const fetchBrands = async () => {
    try {
      setLoading(true);
      const response = await apiWithCache.get('/brands', {
        // Admin views should always fetch fresh data to reflect mutations immediately
        useCache: false,
        params: { _ts: Date.now() }
      });
      console.log('Fetched brands response:', response.data);
      console.log('Brands array:', response.data.data);
      response.data.data.forEach((brand: any, index: number) => {
        console.log(`Brand ${index}:`, {
          id: brand._id,
          name: brand.name,
          logo: brand.logo,
          logoPublicId: brand.logoPublicId
        });
      });
      setBrands(response.data.data);
    } catch (error) {
      showToast('Failed to fetch brands', 'error');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchBrands();
    setRefreshing(false);
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      showToast(t('admin.manageBrands.cameraRollPermission'), 'error');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: false,
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setSelectedImage(result.assets[0].uri);
    }
  };


  const handleAddBrand = async () => {
    if (!newBrand.name) {
      showToast(t('admin.manageBrands.enterBrandName'), 'error');
      return;
    }

    try {
      setUploading(true);
      
      const formData = new FormData();
      formData.append('name', newBrand.name);
      
      if (selectedImage) {
        console.log('Uploading image:', selectedImage);
        formData.append('logo', {
          uri: selectedImage,
          type: 'image/jpeg',
          name: 'brand-logo.jpg',
        } as any);
      }

      const response = await apiWithCache.post('/brands', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          'Authorization': `Bearer ${token}`,
        },
        timeout: 180000, // 3 minutes for large uploads
      });
      
      showToast(t('admin.manageBrands.addedSuccessfully'), 'success');
      setShowAddModal(false);
      setNewBrand({ name: '', logo: null });
      setSelectedImage(null);
      await fetchBrands();
    } catch (error: any) {
      showToast(error.response?.data?.message || 'Failed to add brand', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleEditBrand = (brand: any) => {
    setEditingBrand({ ...brand, logo: brand.logo || null });
    setNewBrand({ name: brand.name, logo: brand.logo || null });
    setSelectedImage(brand.logo);
    setShowEditModal(true);
  };

  const handleUpdateBrand = async () => {
    if (!newBrand.name) {
      showToast('Please enter brand name', 'error');
      return;
    }

    try {
      setUploading(true);
      
      // Create FormData for brand with logo
      const formData = new FormData();
      formData.append('name', newBrand.name);
            
      if (selectedImage && selectedImage !== editingBrand?.logo) {
        formData.append('logo', {
          uri: selectedImage,
          type: 'image/jpeg',
          name: 'brand-logo.jpg',
        } as any);
      }

      const response = await apiWithCache.put(`/brands/${editingBrand!._id}`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          'Authorization': `Bearer ${token}`,
        },
      });
      
      showToast(t('admin.manageBrands.updatedSuccessfully'), 'success');
      setShowEditModal(false);
      setEditingBrand(null);
      setNewBrand({ name: '', logo: null });
      setSelectedImage(null);
      await fetchBrands();
    } catch (error: any) {
      showToast(error.response?.data?.message || 'Failed to update brand', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteBrand = (brandId: string, brandName: string) => {
    CustomAlert.alert(
      t('admin.manageBrands.deleteBrand'),
      t('admin.manageBrands.deleteConfirm', { brandName }),
      [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('common.delete'),
          role: 'destructive',
          onPress: async () => {
            try {
              await apiWithCache.delete(`/brands/${brandId}`);
              showToast(t('admin.manageBrands.deletedSuccessfully'), 'success');
              await fetchBrands();
            } catch (error: any) {
              showToast(error.response?.data?.message || 'Failed to delete brand', 'error');
            }
          }
        }
      ]
    );
  };

  const bottomPadding = Platform.OS === 'android'
    ? (insets.bottom > 0 ? 20 + insets.bottom : 20)
    : 20 + insets.bottom;

  const styles = createStyles(colors, isRTL, bottomPadding);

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
        <Text style={styles.title}>{t('admin.manageBrands.title')}</Text>
        <TouchableOpacity onPress={() => setShowAddModal(true)}>
          <Ionicons name="add" size={24} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView 
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        {loading && !refreshing ? (
          <Text style={styles.loadingText}>{t('admin.manageBrands.loadingBrands')}</Text>
        ) : brands.length === 0 ? (
          <Text style={styles.emptyText}>{t('admin.manageBrands.noBrandsFound')}</Text>
        ) : (
          brands.map((brand: any) => (
            <View key={brand._id} style={styles.brandCard}>
              {brand.logo ? (
                <CachedImage 
                  source={{ uri: brand.logo }} 
                  style={styles.brandLogo} 
                  contentFit="contain"
                  priority="normal"
                  cacheBuster={brand.updatedAt || brand.createdAt}
                  onError={() => console.log('Image load error for', brand.name)}
                  onLoad={() => console.log('Image loaded successfully for', brand.name, ':', brand.logo)}
                />
              ) : (
                <View style={[styles.brandLogo, { backgroundColor: colors.border, justifyContent: 'center', alignItems: 'center' }]}>
                  <Ionicons name="image-outline" size={20} color={colors.textMuted} />
                </View>
              )}
              <View style={styles.brandInfo}>
                <Text style={styles.brandName}>{brand.name}</Text>
              </View>
              <View style={styles.actionContainer}>
                <TouchableOpacity
                  style={styles.editButton}
                  onPress={() => handleEditBrand(brand)}
                >
                  <Ionicons name="pencil-outline" size={20} color={colors.primary} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.deleteButton}
                  onPress={() => handleDeleteBrand(brand._id, brand.name)}
                >
                  <Ionicons name="trash-outline" size={20} color={colors.error} />
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* Add Brand Modal */}
      <Modal visible={showAddModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('admin.manageBrands.addNewBrand')}</Text>
              <TouchableOpacity onPress={() => setShowAddModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            
            <View style={styles.modalBody}>
              <TextInput
                style={styles.input}
                placeholder={t('admin.manageBrands.brandNameRequired')}
                placeholderTextColor={colors.textMuted}
                value={newBrand.name}
                onChangeText={(text) => setNewBrand({ ...newBrand, name: text })}
              />
              
              {/* Logo Upload Section */}
              <View style={styles.logoSection}>
                <Text style={styles.logoLabel}>{t('admin.manageBrands.brandLogo')}</Text>
                <TouchableOpacity style={styles.logoUpload} onPress={pickImage} disabled={uploading}>
                  {selectedImage ? (
                    <CachedImage 
                      source={{ uri: selectedImage }} 
                      style={styles.logoPreview}
                      contentFit="contain"
                      priority="normal"
                    />
                  ) : (
                    <View style={styles.logoPlaceholder}>
                      <Ionicons name="image-outline" size={32} color={colors.textMuted} />
                      <Text style={styles.logoPlaceholderText}>{t('admin.manageBrands.uploadLogo')}</Text>
                    </View>
                  )}
                </TouchableOpacity>
                {selectedImage && (
                  <TouchableOpacity 
                    style={styles.removeImageButton}
                    onPress={() => setSelectedImage(null)}
                  >
                    <Text style={styles.removeImageText}>{t('admin.manageBrands.removeImage')}</Text>
                  </TouchableOpacity>
                )}
                {uploading && (
                  <Text style={styles.uploadingText}>{t('common.loading')}</Text>
                )}
              </View>
            </View>
            
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.button, styles.cancelButton]}
                onPress={() => {
                  setShowAddModal(false);
                  setSelectedImage(null);
                  setNewBrand({ name: '', logo: null });
                }}
              >
                <Text style={styles.cancelButtonText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.button, styles.addButton, uploading && styles.addButtonDisabled]}
                onPress={handleAddBrand}
                disabled={uploading}
              >
                <Text style={styles.addButtonText}>
                  {uploading ? t('common.loading') : t('admin.manageBrands.addBrand')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit Brand Modal */}
      <Modal visible={showEditModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('admin.manageBrands.editBrand')}</Text>
              <TouchableOpacity onPress={() => {
                setShowEditModal(false);
                setEditingBrand(null);
                setNewBrand({ name: '', logo: null });
              }}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            
            <View style={styles.modalBody}>
              <TextInput
                style={styles.input}
                placeholder={t('admin.manageBrands.brandName')}
                value={newBrand.name}
                onChangeText={(text) => setNewBrand({ ...newBrand, name: text })}
                placeholderTextColor={colors.textMuted}
              />
              
              {/* Logo Upload Section */}
              <View style={styles.logoSection}>
                <Text style={styles.logoLabel}>{t('admin.manageBrands.brandLogo')}</Text>
                <TouchableOpacity style={styles.logoUpload} onPress={pickImage} disabled={uploading}>
                  {selectedImage ? (
                    <CachedImage 
                      source={{ uri: selectedImage }} 
                      style={styles.logoPreview}
                      contentFit="contain"
                      priority="normal"
                    />
                  ) : (
                    <View style={styles.logoPlaceholder}>
                      <Ionicons name="image-outline" size={32} color={colors.textMuted} />
                      <Text style={styles.logoPlaceholderText}>Upload Logo</Text>
                    </View>
                  )}
                </TouchableOpacity>
                {selectedImage && (
                  <TouchableOpacity 
                    style={styles.removeImageButton}
                    onPress={() => setSelectedImage(null)}
                  >
                    <Text style={styles.removeImageText}>Remove Image</Text>
                  </TouchableOpacity>
                )}
                {uploading && (
                  <Text style={styles.uploadingText}>Uploading...</Text>
                )}
              </View>
            </View>
            
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.button, styles.cancelButton]}
                onPress={() => {
                  setShowEditModal(false);
                  setEditingBrand(null);
                  setSelectedImage(null);
                  setNewBrand({ name: '', logo: null });
                }}
              >
                <Text style={styles.cancelButtonText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.button, styles.addButton, uploading && styles.addButtonDisabled]}
                onPress={handleUpdateBrand}
                disabled={uploading}
              >
                <Text style={styles.addButtonText}>
                  {uploading ? t('common.loading') : t('admin.manageBrands.updateBrand')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  loadingText: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 50,
  },
  emptyText: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 50,
  },
  brandCard: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  brandInfo: {
    flex: 1,
  },
  brandName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 4,
    textAlign: isRTL ? 'right' : 'left',
  },
  actionContainer: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    gap: 8,
  },
  editButton: {
    padding: 8,
  },
  deleteButton: {
    padding: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: colors.background,
    borderRadius: 16,
    width: '90%',
  },
  modalHeader: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.text,
    textAlign: isRTL ? 'right' : 'left',
  },
  modalBody: {
    padding: 20,
  },
  input: {
    backgroundColor: colors.card,
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    color: colors.text,
    fontSize: 16,
    textAlign: isRTL ? 'right' : 'left',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  modalActions: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    padding: 20,
    gap: 12,
  },
  button: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: colors.border,
  },
  cancelButtonText: {
    color: colors.text,
    fontWeight: '600',
  },
  addButton: {
    backgroundColor: colors.primary,
  },
  addButtonDisabled: {
    backgroundColor: colors.textMuted,
    opacity: 0.6,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  logoSection: {
    marginTop: 16,
  },
  logoLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 12,
    textAlign: isRTL ? 'right' : 'left',
  },
  logoUpload: {
    width: 180,
    height: 120,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.border,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
  },
  imagePreview: {
    width: '100%',
    height: 100,
    borderRadius: 10,
    resizeMode: 'contain',
  },
  logoPreview: {
    width: '100%',
    height: 100,
    borderRadius: 10,
    resizeMode: 'contain',
  },
  logoPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoPlaceholderText: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 8,
  },
  removeImageButton: {
    alignSelf: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: colors.error,
    borderRadius: 6,
    marginBottom: 8,
  },
  removeImageText: {
    fontSize: 12,
    color: '#FFFFFF',
    fontWeight: '500',
  },
  uploadingText: {
    fontSize: 14,
    color: colors.primary,
    textAlign: 'center',
    fontWeight: '500',
  },
  brandLogo: {
    width: 50,
    height: 50,
    borderRadius: 8,
    marginRight: isRTL ? 0 : 12,
    marginLeft: isRTL ? 12 : 0,
  },
  debugText: {
    fontSize: 10,
    color: colors.textMuted,
    marginTop: 4,
  },
});

export default function BrandsManagementScreenWithGuard() {
  return (
    <AdminRoute>
      <BrandsManagementScreen />
    </AdminRoute>
  );
}