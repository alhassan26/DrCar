import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Modal, RefreshControl, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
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

function CategoriesManagementScreen() {
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const { token } = useSelector((state: RootState) => state.auth);
  const insets = useSafeAreaInsets();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<any>(null);
  const [newCategory, setNewCategory] = useState({ name: '', image: '' as string | null });
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    type: 'success' | 'error' | 'info';
  }>({
    visible: false,
    message: '',
    type: 'info',
  });

  useEffect(() => {
    fetchCategories();
  }, []);

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToast({ visible: true, message, type });
  };

  const hideToast = () => {
    setToast(prev => ({ ...prev, visible: false }));
  };

  const fetchCategories = async () => {
    try {
      setLoading(true);
      const response = await apiWithCache.get('/categories', {
        // Admin views should always fetch fresh data to reflect mutations immediately
        useCache: false,
        params: { _ts: Date.now() }
      });
      console.log('Fetched categories response:', response.data);
      console.log('Categories array:', response.data.data);
      response.data.data.forEach((category: any, index: number) => {
        console.log(`Category ${index}:`, {
          id: category._id,
          name: category.name,
          image: category.image,
          imagePublicId: category.imagePublicId
        });
      });
      setCategories(response.data.data);
    } catch (error) {
      console.error('Error fetching categories:', error);
      showToast('Failed to fetch categories', 'error');
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchCategories();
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


  const handleAddCategory = async () => {
    if (!newCategory.name) {
      showToast(t('admin.manageCategories.enterCategoryName'), 'error');
      return;
    }

    try {
      setUploading(true);
      
      // Create FormData for category with image
      const formData = new FormData();
      formData.append('name', newCategory.name);
            
      if (selectedImage) {
        console.log('Uploading image:', selectedImage);
        formData.append('image', {
          uri: selectedImage,
          type: 'image/jpeg',
          name: 'category-image.jpg',
        } as any);
      } else {
        console.log('No image selected');
      }

      const response = await apiWithCache.post('/categories', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          'Authorization': `Bearer ${token}`,
        },
      });
      
      console.log('Category created:', response.data);
      
      showToast(t('admin.manageCategories.addedSuccessfully'), 'success');
      setShowAddModal(false);
      setNewCategory({ name: '', image: null });
      setSelectedImage(null);
      await fetchCategories();
    } catch (error: any) {
      console.error('Category upload error:', error.response?.data || error.message);
      showToast(error.response?.data?.message || 'Failed to add category', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleEditCategory = (category: any) => {
    setEditingCategory({ ...category, image: category.image || null });
    setNewCategory({ name: category.name, image: category.image || null });
    setSelectedImage(category.image);
    setShowEditModal(true);
  };

  const handleUpdateCategory = async () => {
    if (!newCategory.name) {
      showToast('Please enter category name', 'error');
      return;
    }

    try {
      setUploading(true);
      
      // Create FormData for category with image
      const formData = new FormData();
      formData.append('name', newCategory.name);
            
      if (selectedImage && selectedImage !== editingCategory?.image) {
        console.log('Updating image:', selectedImage);
        formData.append('image', {
          uri: selectedImage,
          type: 'image/jpeg',
          name: 'category-image.jpg',
        } as any);
      } else {
        console.log('No image update needed');
      }

      await apiWithCache.put(`/categories/${editingCategory!._id}`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          'Authorization': `Bearer ${token}`,
        },
      });
      
      showToast(t('admin.manageCategories.updatedSuccessfully'), 'success');
      setShowEditModal(false);
      setEditingCategory(null);
      setNewCategory({ name: '', image: null });
      setSelectedImage(null);
      await fetchCategories();
    } catch (error: any) {
      showToast(error.response?.data?.message || 'Failed to update category', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteCategory = (categoryId: string, categoryName: string) => {
    CustomAlert.alert(
      t('admin.manageCategories.deleteCategory'),
      t('admin.manageCategories.deleteConfirm', { categoryName }),
      [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('common.delete'),
          role: 'destructive',
          onPress: async () => {
            try {
              await apiWithCache.delete(`/categories/${categoryId}`);
              showToast(t('admin.manageCategories.deletedSuccessfully'), 'success');
              await fetchCategories();
            } catch (error: any) {
              showToast(error.response?.data?.message || 'Failed to delete category', 'error');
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
        <Text style={styles.title}>{t('admin.manageCategories.title')}</Text>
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
          <Text style={styles.loadingText}>{t('admin.manageCategories.loadingCategories')}</Text>
        ) : categories.length === 0 ? (
          <Text style={styles.emptyText}>{t('admin.manageCategories.noCategoriesFound')}</Text>
        ) : (
          categories.map((category: any) => (
            <View key={category._id} style={styles.categoryCard}>
              {category.image ? (
                <CachedImage 
                  source={{ uri: category.image }} 
                  style={styles.categoryImage} 
                  contentFit="contain"
                  priority="normal"
                  cacheBuster={category.updatedAt || category.createdAt}
                  onError={() => console.log('Image load error for', category.name)}
                  onLoad={() => console.log('Image loaded successfully for', category.name, ':', category.image)}
                />
              ) : (
                <View style={[styles.categoryImage, { backgroundColor: colors.border, justifyContent: 'center', alignItems: 'center' }]}>
                  <Ionicons name="image-outline" size={20} color={colors.textMuted} />
                </View>
              )}
              <View style={styles.categoryInfo}>
                <Text style={styles.categoryName}>{category.name}</Text>
              </View>
              <View style={styles.actionContainer}>
                <TouchableOpacity
                  style={styles.editButton}
                  onPress={() => handleEditCategory(category)}
                >
                  <Ionicons name="pencil-outline" size={20} color={colors.primary} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.deleteButton}
                  onPress={() => handleDeleteCategory(category._id, category.name)}
                >
                  <Ionicons name="trash-outline" size={20} color={colors.error} />
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* Add Category Modal */}
      <Modal visible={showAddModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('admin.manageCategories.addNewCategory')}</Text>
              <TouchableOpacity onPress={() => setShowAddModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            
            <View style={styles.modalBody}>
              <TextInput
                style={styles.input}
                placeholder={t('admin.manageCategories.categoryNameRequired')}
                placeholderTextColor={colors.textMuted}
                value={newCategory.name}
                onChangeText={(text) => setNewCategory({ ...newCategory, name: text })}
              />
              
              {/* Image Upload Section */}
              <View style={styles.imageSection}>
                <Text style={styles.imageLabel}>{t('admin.manageCategories.categoryImage')}</Text>
                <TouchableOpacity style={styles.imageUpload} onPress={pickImage} disabled={uploading}>
                  {selectedImage ? (
                    <CachedImage 
                      source={{ uri: selectedImage }} 
                      style={styles.imagePreview}
                      contentFit="contain"
                      priority="normal"
                    />
                  ) : (
                    <View style={styles.imagePlaceholder}>
                      <Ionicons name="image-outline" size={32} color={colors.textMuted} />
                      <Text style={styles.imagePlaceholderText}>{t('admin.manageCategories.uploadImage')}</Text>
                    </View>
                  )}
                </TouchableOpacity>
                {selectedImage && (
                  <TouchableOpacity 
                    style={styles.removeImageButton}
                    onPress={() => setSelectedImage(null)}
                  >
                    <Text style={styles.removeImageText}>{t('admin.manageCategories.removeImage')}</Text>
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
                  setNewCategory({ name: '', image: null });
                }}
              >
                <Text style={styles.cancelButtonText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.button, styles.addButton, uploading && styles.addButtonDisabled]}
                onPress={handleAddCategory}
                disabled={uploading}
              >
                <Text style={styles.addButtonText}>
                  {uploading ? t('common.loading') : t('admin.manageCategories.addCategory')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Edit Category Modal */}
      <Modal visible={showEditModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('admin.manageCategories.editCategory')}</Text>
              <TouchableOpacity onPress={() => {
                setShowEditModal(false);
                setEditingCategory(null);
                setNewCategory({ name: '', image: null });
              }}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            
            <View style={styles.modalBody}>
              <TextInput
                style={styles.input}
                placeholder={t('admin.manageCategories.categoryNameRequired')}
                placeholderTextColor={colors.textMuted}
                value={newCategory.name}
                onChangeText={(text) => setNewCategory({ ...newCategory, name: text })}
              />
              
              {/* Image Upload Section */}
              <View style={styles.imageSection}>
                <Text style={styles.imageLabel}>{t('admin.manageCategories.categoryImage')}</Text>
                <TouchableOpacity style={styles.imageUpload} onPress={pickImage} disabled={uploading}>
                  {selectedImage ? (
                    <CachedImage 
                      source={{ uri: selectedImage }} 
                      style={styles.imagePreview}
                      contentFit="contain"
                      priority="normal"
                    />
                  ) : (
                    <View style={styles.imagePlaceholder}>
                      <Ionicons name="image-outline" size={32} color={colors.textMuted} />
                      <Text style={styles.imagePlaceholderText}>{t('admin.manageCategories.uploadImage')}</Text>
                    </View>
                  )}
                </TouchableOpacity>
                {selectedImage && (
                  <TouchableOpacity 
                    style={styles.removeImageButton}
                    onPress={() => setSelectedImage(null)}
                  >
                    <Text style={styles.removeImageText}>{t('admin.manageCategories.removeImage')}</Text>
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
                  setShowEditModal(false);
                  setEditingCategory(null);
                  setSelectedImage(null);
                  setNewCategory({ name: '', image: null });
                }}
              >
                <Text style={styles.cancelButtonText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.button, styles.addButton, uploading && styles.addButtonDisabled]}
                onPress={handleUpdateCategory}
                disabled={uploading}
              >
                <Text style={styles.addButtonText}>
                  {uploading ? t('common.loading') : t('admin.manageCategories.updateCategory')}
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
  categoryCard: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  categoryInfo: {
    flex: 1,
  },
  categoryName: {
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
  imageSection: {
    marginTop: 16,
  },
  imageLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 12,
    textAlign: isRTL ? 'right' : 'left',
  },
  imageUpload: {
    width: "100%",
    height: 100,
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
  imagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  imagePlaceholderText: {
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
  categoryImage: {
    width: 50,
    height: 50,
    borderRadius: 8,
    marginRight: isRTL ? 0 : 12,
    marginLeft: isRTL ? 12 : 0,
  },
});

export default function CategoriesManagementScreenWithGuard() {
  return (
    <AdminRoute>
      <CategoriesManagementScreen />
    </AdminRoute>
  );
}