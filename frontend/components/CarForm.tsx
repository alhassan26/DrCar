import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Switch,
  KeyboardAvoidingView,
  Platform,
  FlatList,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useTheme } from '../contexts/ThemeContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useNavigation } from '@react-navigation/native';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { createCar, updateCar, invalidateCache } from '../store/slices/carSlice';
import { fetchCarSpecifications, addTransmissionType, addFuelType, removeTransmissionType, removeFuelType } from '../store/slices/carSpecsSlice';
import LoadingIndicator from './ui/LoadingIndicator';
import Toast from './Toast';
import { apiWithCache } from '../services/api';
import CachedImage from './ui/CachedImage';
import { CustomAlert } from './CustomAlert';

interface CarFormData {
  name: string;
  brandId: string;
  categoryId: string;
  price: string;
  year: string;
  description: string;
  specifications: {
    engine: string;
    transmission: string;
    fuelType: string;
    horsepower: string;
    torque: string;
    mileage: string;
    seats: string;
    colorOptions: string;
  };
  features: string;
  mainImage: string;
  gallery: string[];
  featured: boolean;
}

interface CarFormProps {
  car?: any; // Car data for editing, null/undefined for adding
  onSubmit: (success: boolean) => void;
  onCancel: () => void;
}

interface ValidationErrors {
  [key: string]: string;
}

export default function CarForm({ car, onSubmit, onCancel }: CarFormProps) {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { t, isRTL } = useLanguage();
  const { token } = useSelector((state: RootState) => state.auth);
  const { specifications } = useSelector((state: RootState) => state.carSpecs);
  const insets = useSafeAreaInsets();
  
  const [brands, setBrands] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [validationErrors, setValidationErrors] = useState<ValidationErrors>({});
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    type: 'success' | 'error' | 'info';
  }>({
    visible: false,
    message: '',
    type: 'info',
  });
  const [carForm, setCarForm] = useState<CarFormData>({
    name: '',
    brandId: '',
    categoryId: '',
    price: '',
    year: '',
    description: '',
    specifications: {
      engine: '',
      transmission: 'Manual',
      fuelType: 'Gasoline',
      horsepower: '',
      torque: '',
      mileage: '',
      seats: '',
      colorOptions: '',
    },
    features: '',
    mainImage: '',
    gallery: [],
    featured: false,
  });

  // State for modals and new types
  const [showTransmissionModal, setShowTransmissionModal] = useState(false);
  const [showFuelTypeModal, setShowFuelTypeModal] = useState(false);
  const [newTransmissionType, setNewTransmissionType] = useState('');
  const [newFuelType, setNewFuelType] = useState('');

  const isEditing = Boolean(car);

  // Refs for horizontal ScrollViews to set initial position in RTL
  const brandScrollRef = useRef<any>(null);
  const categoryScrollRef = useRef<any>(null);
  const transmissionScrollRef = useRef<any>(null);
  const fuelScrollRef = useRef<any>(null);

  useEffect(() => {
    fetchBrandsAndCategories();
    // Fetch fresh data directly - bypasses all cache automatically
    dispatch(fetchCarSpecifications()).catch((error: any) => {
      console.warn('Failed to fetch car specifications:', error);
      showToast('Warning: Some features may not work properly. Please refresh the page.', 'error');
    });
    if (car) {
      populateFormWithCarData(car);
    }
  }, [car, dispatch]);

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToast({ visible: true, message, type });
  };

  const hideToast = () => {
    setToast(prev => ({ ...prev, visible: false }));
  };

  const fetchBrandsAndCategories = async () => {
    try {
      const [brandsResponse, categoriesResponse] = await Promise.all([
        apiWithCache.get('/brands', {
          useCache: true,
          cacheTTL: 10 * 60 * 1000 // 10 minutes - brands/categories are stable
        }),
        apiWithCache.get('/categories', {
          useCache: true,
          cacheTTL: 10 * 60 * 1000 // 10 minutes - brands/categories are stable
        })
     ]);
      setBrands(brandsResponse.data.data || []);
      setCategories(categoriesResponse.data.data || []);
    } catch (error) {
      showToast('Failed to fetch brands and categories', 'error');
    }
  };

  const populateFormWithCarData = (carData: any) => {
    setCarForm({
      name: carData.name || '',
      brandId: carData.brandId?._id || carData.brandId || '',
      categoryId: carData.categoryId?._id || carData.categoryId || '',
      price: carData.price?.toString() || '',
      year: carData.year?.toString() || '',
      description: carData.description || '',
      specifications: {
        engine: carData.specifications?.engine || '',
        transmission: carData.specifications?.transmission || 'Manual',
        fuelType: carData.specifications?.fuelType || 'Gasoline',
        horsepower: carData.specifications?.horsepower?.toString() || '',
        torque: carData.specifications?.torque?.toString() || '',
        mileage: carData.specifications?.mileage?.toString() || '',
        seats: carData.specifications?.seats?.toString() || '4',
        colorOptions: Array.isArray(carData.specifications?.colorOptions) 
          ? carData.specifications.colorOptions.join(', ') 
          : '',
      },
      features: Array.isArray(carData.features) 
        ? carData.features.join(', ') 
        : '',
      mainImage: carData.mainImage || '',
      gallery: Array.isArray(carData.gallery) ? carData.gallery : [],
      featured: Boolean(carData.featured),
    });
  };

  const validateForm = (): boolean => {
    const errors: ValidationErrors = {};

    // Required field validation - matches server-side exactly
    if (!carForm.name.trim()) {
      errors.name = 'Car name is required';
    } else if (carForm.name.trim().length < 2) {
      errors.name = 'Name must be at least 2 characters';
    } else if (carForm.name.trim().length > 100) {
      errors.name = 'Name cannot exceed 100 characters';
    } else if (!/^[a-zA-Z0-9\s\-\.]+$/.test(carForm.name.trim())) {
      errors.name = 'Name can only contain letters, numbers, spaces, hyphens, and periods';
    }

    if (!carForm.brandId) {
      errors.brandId = 'Brand is required';
    }

    if (!carForm.categoryId) {
      errors.categoryId = 'Category is required';
    }

    if (!carForm.price.trim()) {
      errors.price = 'Price is required';
    } else {
      const price = parseFloat(carForm.price);
      if (isNaN(price) || !isFinite(price)) {
        errors.price = 'Price must be a valid number';
      } else if (price < 1) {
        errors.price = 'Price must be at least $1';
      } else if (price > 10000000) {
        errors.price = 'Price cannot exceed $10,000,000';
      }
    }

    if (!carForm.year.trim()) {
      errors.year = 'Year is required';
    } else {
      const year = parseInt(carForm.year);
      const currentYear = new Date().getFullYear();
      if (isNaN(year) || !Number.isInteger(year)) {
        errors.year = 'Year must be a whole number';
      } else if (year < 1900) {
        errors.year = 'Year must be after 1900';
      } else if (year > currentYear + 2) {
        errors.year = 'Year cannot be more than 2 years in the future';
      }
    }

    if (!carForm.mainImage.trim()) {
      errors.mainImage = 'Main image is required';
    }

    // Optional field validation - matches server-side exactly
    if (carForm.specifications.engine.trim() && carForm.specifications.engine.trim().length > 100) {
      errors.engine = 'Engine description cannot exceed 100 characters';
    }

    // Validate transmission (should be one of the allowed values from backend)
    // Only validate if specifications are loaded and transmission is not empty
    if (!carForm.specifications.transmission.trim()) {
      errors.transmission = 'Transmission type is required';
    } else if (specifications.transmissionTypes.length > 0 && 
        !specifications.transmissionTypes.includes(carForm.specifications.transmission)) {
      errors.transmission = 'Please select a valid transmission type';
    }

    // Validate fuel type (should be one of the allowed values from backend)  
    // Only validate if specifications are loaded and fuel type is not empty
    if (!carForm.specifications.fuelType.trim()) {
      errors.fuelType = 'Fuel type is required';
    } else if (specifications.fuelTypes.length > 0 && 
        !specifications.fuelTypes.includes(carForm.specifications.fuelType)) {
      errors.fuelType = 'Please select a valid fuel type';
    }

    if (carForm.specifications.horsepower.trim()) {
      const hp = parseInt(carForm.specifications.horsepower);
      if (isNaN(hp) || !Number.isInteger(hp) || hp <= 0) {
        errors.horsepower = 'Horsepower must be a positive whole number';
      }
      // Removed min/max limits - admin can choose any value
    }

    if (carForm.specifications.torque.trim()) {
      const torque = parseInt(carForm.specifications.torque);
      if (isNaN(torque) || !Number.isInteger(torque) || torque <= 0) {
        errors.torque = 'Torque must be a positive whole number';
      }
      // Removed min/max limits - admin can choose any value
    }

    if (carForm.specifications.mileage.trim()) {
      const mileage = parseFloat(carForm.specifications.mileage);
      if (isNaN(mileage) || mileage < 0) {
        errors.mileage = 'Mileage must be a positive number';
      }
      // Removed max limit - admin can choose any value
    }

    if (carForm.specifications.seats.trim()) {
      const seats = parseInt(carForm.specifications.seats);
      if (isNaN(seats) || !Number.isInteger(seats)) {
        errors.seats = 'Seats must be a positive whole number';
      } else if (seats < 1) {
        errors.seats = 'Must have at least 1 seat';
      }
      // Removed max limit - admin can choose any number of seats
    }

    // Validate color options
    if (carForm.specifications.colorOptions.trim()) {
      const colors = carForm.specifications.colorOptions.split(',').map(c => c.trim()).filter(c => c);
      // Removed max limit - admin can add unlimited color options
      if (colors.some(color => color.length < 2)) {
        errors.colorOptions = 'Each color option must be at least 2 characters';
      }
    }

    // Validate description (optional but with length limits)
    if (carForm.description.trim() && carForm.description.trim().length > 1000) {
      errors.description = 'Description cannot exceed 1000 characters';
    }

    // Validate features
    if (carForm.features.trim()) {
      const features = carForm.features.split(',').map(f => f.trim()).filter(f => f);
      // Removed max limit - admin can add unlimited features
      if (features.some(feature => feature.length < 2)) {
        errors.features = 'Each feature must be at least 2 characters';
      }
    }

    // Validate gallery - removed limit, admin can add unlimited images

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const pickMainImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      showToast('Camera roll permission needed', 'error');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.8,
    });

    if (!result.canceled && result.assets[0]) {
      setCarForm({ ...carForm, mainImage: result.assets[0].uri });
      // Clear validation error for mainImage
      if (validationErrors.mainImage) {
        const newErrors = { ...validationErrors };
        delete newErrors.mainImage;
        setValidationErrors(newErrors);
      }
    }
  };

  const pickGalleryImages = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      showToast('Camera roll permission needed', 'error');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets) {
      const newImages = result.assets.map(asset => asset.uri);
      // Removed gallery limit - admin can add unlimited images
      
      setCarForm({ 
        ...carForm, 
        gallery: [...carForm.gallery, ...newImages] 
      });
    }
  };

  const removeGalleryImage = (index: number) => {
    const newGallery = carForm.gallery.filter((_, i) => i !== index);
    setCarForm({ ...carForm, gallery: newGallery });
  };

  const setAsMainImage = (imageUri: string) => {
    setCarForm({ ...carForm, mainImage: imageUri });
    // Clear validation error for mainImage
    if (validationErrors.mainImage) {
      const newErrors = { ...validationErrors };
      delete newErrors.mainImage;
      setValidationErrors(newErrors);
    }
  };

  // Function to add custom transmission type via backend API
  const addCustomTransmissionType = async () => {
    const trimmedType = newTransmissionType.trim();
    
    if (!trimmedType) {
      showToast('Please enter a transmission type', 'error');
      return;
    }
    
    if (specifications.transmissionTypes.some(type => 
      type.toLowerCase() === trimmedType.toLowerCase()
    )) {
      showToast('This transmission type already exists', 'error');
      return;
    }
    
    try {
      setLoading(true);
      await dispatch(addTransmissionType(trimmedType)).unwrap();
      
      // Update form to use the new type
      setCarForm({ 
        ...carForm, 
        specifications: { ...carForm.specifications, transmission: trimmedType }
      });
      
      setNewTransmissionType('');
      setShowTransmissionModal(false);
      showToast(t('admin.addCar.transmissionAdded'), 'success');
    } catch (error: any) {
      showToast(error || t('common.error'), 'error');
    } finally {
      setLoading(false);
    }
  };

  // Function to add custom fuel type via backend API
  const addCustomFuelType = async () => {
    const trimmedType = newFuelType.trim();
    
    if (!trimmedType) {
      showToast('Please enter a fuel type', 'error');
      return;
    }
    
    if (specifications.fuelTypes.some(type => 
      type.toLowerCase() === trimmedType.toLowerCase()
    )) {
      showToast('This fuel type already exists', 'error');
      return;
    }
    
    try {
      setLoading(true);
      await dispatch(addFuelType(trimmedType)).unwrap();
      
      // Update form to use the new type
      setCarForm({ 
        ...carForm, 
        specifications: { ...carForm.specifications, fuelType: trimmedType }
      });
      
      setNewFuelType('');
      setShowFuelTypeModal(false);
      showToast(t('admin.addCar.fuelAdded'), 'success');
    } catch (error: any) {
      showToast(error || t('common.error'), 'error');
    } finally {
      setLoading(false);
    }
  };

  // Function to remove transmission type
  const removeTransmissionTypeHandler = async (type: string) => {
    CustomAlert.alert(
      t('admin.addCar.removeTransmissionTitle'),
      t('admin.addCar.removeTransmissionConfirm', { type }),
      [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('common.delete'),
          role: 'destructive',
          onPress: async () => {
            try {
              setLoading(true);
              await dispatch(removeTransmissionType(type)).unwrap();
              // If the removed type was selected, reset to default
              if (carForm.specifications.transmission === type) {
                setCarForm({ 
                  ...carForm, 
                  specifications: { ...carForm.specifications, transmission: 'Manual' }
                });
              }
              showToast(t('admin.addCar.transmissionRemoved'), 'success');
            } catch (error: any) {
              showToast(error || t('common.error'), 'error');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  // Function to remove fuel type
  const removeFuelTypeHandler = async (type: string) => {
    CustomAlert.alert(
      t('admin.addCar.removeFuelTitle'),
      t('admin.addCar.removeFuelConfirm', { type }),
      [
        { text: t('common.cancel'), role: 'cancel' },
        {
          text: t('common.delete'),
          role: 'destructive',
          onPress: async () => {
            try {
              setLoading(true);
              await dispatch(removeFuelType(type)).unwrap();
              // If the removed type was selected, reset to default
              if (carForm.specifications.fuelType === type) {
                setCarForm({ 
                  ...carForm, 
                  specifications: { ...carForm.specifications, fuelType: 'Gasoline' }
                });
              }
              showToast(t('admin.addCar.fuelRemoved'), 'success');
            } catch (error: any) {
              showToast(error || t('common.error'), 'error');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleSubmit = async () => {
    if (!validateForm()) {
      showToast('Please fix the validation errors before submitting', 'error');
      return;
    }

    setLoading(true);
    try {
      // Create FormData for file uploads
      const formData = new FormData();
      
      // Add car data
      formData.append('name', carForm.name.trim());
      formData.append('brandId', carForm.brandId);
      formData.append('categoryId', carForm.categoryId);
      formData.append('price', carForm.price);
      formData.append('year', carForm.year);
      formData.append('description', carForm.description.trim());
      formData.append('featured', carForm.featured.toString());
      
      // Add specifications
      formData.append('specifications[engine]', carForm.specifications.engine.trim());
      formData.append('specifications[transmission]', carForm.specifications.transmission);
      formData.append('specifications[fuelType]', carForm.specifications.fuelType);
      
      if (carForm.specifications.horsepower.trim()) {
        formData.append('specifications[horsepower]', carForm.specifications.horsepower);
      }
      if (carForm.specifications.torque.trim()) {
        formData.append('specifications[torque]', carForm.specifications.torque);
      }
      if (carForm.specifications.mileage.trim()) {
        formData.append('specifications[mileage]', carForm.specifications.mileage);
      }
      
      formData.append('specifications[seats]', carForm.specifications.seats);
      
      // Add color options as array
      if (carForm.specifications.colorOptions.trim()) {
        const colors = carForm.specifications.colorOptions.split(',').map(c => c.trim()).filter(c => c);
        colors.forEach((color, index) => {
          formData.append(`specifications[colorOptions][${index}]`, color);
        });
      }
      
      // Add features as array
      if (carForm.features.trim()) {
        const features = carForm.features.split(',').map(f => f.trim()).filter(f => f);
        features.forEach((feature, index) => {
          formData.append(`features[${index}]`, feature);
        });
      }

      // Add main image (only if it's a new local image)
      if (carForm.mainImage && carForm.mainImage.startsWith('file://')) {
        formData.append('mainImage', {
          uri: carForm.mainImage,
          type: 'image/jpeg',
          name: 'main-image.jpg',
        } as any);
      } else if (carForm.mainImage && !carForm.mainImage.startsWith('http')) {
        // If it's not a URL and not a file://, it might be a local path
        formData.append('mainImage', {
          uri: carForm.mainImage,
          type: 'image/jpeg',
          name: 'main-image.jpg',
        } as any);
      } else if (carForm.mainImage) {
        // If it's a URL, send it as a regular field
        formData.append('mainImage', carForm.mainImage);
      }

      // Add gallery images (only new local images)
      carForm.gallery.forEach((imageUri, index) => {
        if (imageUri.startsWith('file://') || !imageUri.startsWith('http')) {
          formData.append('gallery', {
            uri: imageUri,
            type: 'image/jpeg',
            name: `gallery-${index}.jpg`,
          } as any);
        }
      });

      // Use Redux actions for proper state management
      let result;
      if (isEditing) {
        result = await dispatch(updateCar({ id: car._id, carData: formData }));
      } else {
        result = await dispatch(createCar(formData));
      }

      if (createCar.fulfilled.match(result) || updateCar.fulfilled.match(result)) {
        showToast(
          isEditing ? 'Car updated successfully' : 'Car added successfully',
          'success'
        );
        
        // Delay to show toast then navigate - Redux state is already updated
        setTimeout(() => {
          onSubmit(true);
        }, 2000);
      } else {
        // Handle Redux action failure
        const errorMessage = result.payload as string || (isEditing ? 'Failed to update car' : 'Failed to add car');
        showToast(errorMessage, 'error');
      }
    } catch (error: any) {
      console.error('Car form submission error:', error);
      
      let errorMessage = isEditing ? 'Failed to update car' : 'Failed to add car';
      
      if (error.response?.data?.errors && Array.isArray(error.response.data.errors)) {
        // Handle validation errors from server
        const serverErrors: ValidationErrors = {};
        error.response.data.errors.forEach((err: any) => {
          serverErrors[err.field] = err.message;
        });
        setValidationErrors(serverErrors);
        errorMessage = 'Please fix the validation errors';
      } else if (error.response?.data?.message) {
        errorMessage = error.response.data.message;
      }
      
      showToast(errorMessage, 'error');
    } finally {
      setLoading(false);
    }
  };

  const renderGalleryImage = ({ item, index }: { item: string; index: number }) => (
    <View style={styles.galleryImageContainer}>
      <CachedImage 
        source={{ uri: item }} 
        style={styles.galleryImage}
        contentFit="cover"
        priority="normal"
      />
      <View style={styles.imageActions}>
        <TouchableOpacity
          style={styles.setMainButton}
          onPress={() => setAsMainImage(item)}
        >
          <Ionicons name="star" size={16} color="#FFFFFF" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.removeButton}
          onPress={() => removeGalleryImage(index)}
        >
          <Ionicons name="close" size={16} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </View>
  );

  const renderValidationError = (field: string) => {
    if (validationErrors[field]) {
      return (
        <Text style={styles.errorText}>{validationErrors[field]}</Text>
      );
    }
    return null;
  };

  const bottomPadding = Platform.OS === 'android'
    ? (insets.bottom > 0 ? 20 + insets.bottom : 20)
    : 20 + insets.bottom;

  const styles = createStyles(colors, isRTL, bottomPadding);

  return (
    <View style={styles.container}>
      <Toast
        visible={toast.visible}
        message={toast.message}
        type={toast.type}
        onHide={hideToast}
      />
      
      <View style={styles.header}>
        <TouchableOpacity onPress={onCancel}>
          <Ionicons name={isRTL ? "arrow-forward" : "arrow-back"} size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.title}>
          {isEditing ? t('admin.editCar.title') : t('admin.addCar.title')}
        </Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Basic Information */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('admin.addCar.basicInfo')}</Text>
          
          <TextInput
            style={[styles.input, validationErrors.name && styles.inputError]}
            placeholder={t('admin.addCar.carNameRequired')}
            placeholderTextColor={colors.textMuted}
            value={carForm.name}
            onChangeText={(text) => {
              setCarForm({ ...carForm, name: text });
              if (validationErrors.name) {
                const newErrors = { ...validationErrors };
                delete newErrors.name;
                setValidationErrors(newErrors);
              }
            }}
          />
          {renderValidationError('name')}

          <View style={styles.pickerContainer}>
            <Text style={styles.label}>{t('admin.addCar.brandRequired')}</Text>
            <ScrollView
              ref={brandScrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
              contentOffset={isRTL ? { x: 10000, y: 0 } : { x: 0, y: 0 }}
              onLayout={() => { if (isRTL) brandScrollRef.current?.scrollToEnd({ animated: false }); }}
              onContentSizeChange={() => { if (isRTL) brandScrollRef.current?.scrollToEnd({ animated: false }); }}
            >
              {brands.map((brand: any) => (
                <TouchableOpacity
                  key={brand._id}
                  style={[
                    styles.optionButton,
                    carForm.brandId === brand._id && styles.selectedOption,
                    validationErrors.brandId && styles.optionButtonError
                  ]}
                  onPress={() => {
                    setCarForm({ ...carForm, brandId: brand._id });
                    if (validationErrors.brandId) {
                      const newErrors = { ...validationErrors };
                      delete newErrors.brandId;
                      setValidationErrors(newErrors);
                    }
                  }}
                >
                  <Text style={[
                    styles.optionText,
                    carForm.brandId === brand._id && styles.selectedOptionText
                  ]}>
                    {brand.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            {renderValidationError('brandId')}
          </View>

          <View style={styles.pickerContainer}>
            <Text style={styles.label}>{t('admin.addCar.categoryRequired')}</Text>
            <ScrollView
              ref={categoryScrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
              contentOffset={isRTL ? { x: 10000, y: 0 } : { x: 0, y: 0 }}
              onLayout={() => { if (isRTL) categoryScrollRef.current?.scrollToEnd({ animated: false }); }}
              onContentSizeChange={() => { if (isRTL) categoryScrollRef.current?.scrollToEnd({ animated: false }); }}
            >
              {categories.map((category: any) => (
                <TouchableOpacity
                  key={category._id}
                  style={[
                    styles.optionButton,
                    carForm.categoryId === category._id && styles.selectedOption,
                    validationErrors.categoryId && styles.optionButtonError
                  ]}
                  onPress={() => {
                    setCarForm({ ...carForm, categoryId: category._id });
                    if (validationErrors.categoryId) {
                      const newErrors = { ...validationErrors };
                      delete newErrors.categoryId;
                      setValidationErrors(newErrors);
                    }
                  }}
                >
                  <Text style={[
                    styles.optionText,
                    carForm.categoryId === category._id && styles.selectedOptionText
                  ]}>
                    {category.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            {renderValidationError('categoryId')}
          </View>

          <TextInput
            style={[styles.input, validationErrors.price && styles.inputError]}
            placeholder={t('admin.addCar.priceRequired')}
            placeholderTextColor={colors.textMuted}
            value={carForm.price}
            onChangeText={(text) => {
              setCarForm({ ...carForm, price: text });
              if (validationErrors.price) {
                const newErrors = { ...validationErrors };
                delete newErrors.price;
                setValidationErrors(newErrors);
              }
            }}
            keyboardType="numeric"
          />
          {renderValidationError('price')}

          <TextInput
            style={[styles.input, validationErrors.year && styles.inputError]}
            placeholder={t('admin.addCar.yearRequired')}
            placeholderTextColor={colors.textMuted}
            value={carForm.year}
            onChangeText={(text) => {
              setCarForm({ ...carForm, year: text });
              if (validationErrors.year) {
                const newErrors = { ...validationErrors };
                delete newErrors.year;
                setValidationErrors(newErrors);
              }
            }}
            keyboardType="numeric"
          />
          {renderValidationError('year')}

          <TextInput
            style={[styles.input, styles.textArea, validationErrors.description && styles.inputError]}
            placeholder={t('admin.addCar.description')}
            placeholderTextColor={colors.textMuted}
            value={carForm.description}
            onChangeText={(text) => {
              setCarForm({ ...carForm, description: text });
              if (validationErrors.description) {
                const newErrors = { ...validationErrors };
                delete newErrors.description;
                setValidationErrors(newErrors);
              }
            }}
            multiline
            numberOfLines={4}
          />
          {renderValidationError('description')}

          <View style={styles.switchContainer}>
            <Text style={styles.label}>{t('admin.addCar.featured')}</Text>
            <Switch
              value={carForm.featured}
              onValueChange={(value) => setCarForm({ ...carForm, featured: value })}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={colors.background}
            />
          </View>
        </View>

        {/* Specifications */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('admin.addCar.specifications')}</Text>
          
          <TextInput
            style={[styles.input, validationErrors.engine && styles.inputError]}
            placeholder={t('admin.addCar.engine')}
            placeholderTextColor={colors.textMuted}
            value={carForm.specifications.engine}
            onChangeText={(text) => {
              setCarForm({ 
                ...carForm, 
                specifications: { ...carForm.specifications, engine: text }
              });
              if (validationErrors.engine) {
                const newErrors = { ...validationErrors };
                delete newErrors.engine;
                setValidationErrors(newErrors);
              }
            }}
          />
          {renderValidationError('engine')}

          <View style={styles.pickerContainer}>
            <Text style={styles.label}>{t('admin.addCar.transmission')}</Text>
            <ScrollView
              ref={transmissionScrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.optionsScrollView}
              contentContainerStyle={styles.optionsRow}
              contentOffset={isRTL ? { x: 10000, y: 0 } : { x: 0, y: 0 }}
              onLayout={() => { if (isRTL) transmissionScrollRef.current?.scrollToEnd({ animated: false }); }}
              onContentSizeChange={() => { if (isRTL) transmissionScrollRef.current?.scrollToEnd({ animated: false }); }}
            >
              {specifications.transmissionTypes.map((type) => (
                <View key={type} style={styles.optionWithDeleteContainer}>
                  <TouchableOpacity
                    style={[
                      styles.optionButton,
                      carForm.specifications.transmission === type && styles.selectedOption
                    ]}
                    onPress={() => {
                      setCarForm({ 
                        ...carForm, 
                        specifications: { ...carForm.specifications, transmission: type }
                      });
                      // Clear validation error for transmission
                      if (validationErrors.transmission) {
                        const newErrors = { ...validationErrors };
                        delete newErrors.transmission;
                        setValidationErrors(newErrors);
                      }
                    }}
                  >
                    <Text style={[
                      styles.optionText,
                      carForm.specifications.transmission === type && styles.selectedOptionText
                    ]}>
                      {type}
                    </Text>
                  </TouchableOpacity>
                  
                  {/* Delete button - only show for non-default types */}
                  {!['Manual', 'Automatic', 'CVT', 'Semi-Automatic'].includes(type) && (
                    <TouchableOpacity
                      style={styles.deleteOptionButton}
                      onPress={() => removeTransmissionTypeHandler(type)}
                    >
                      <Ionicons name="remove-circle" size={16} color={colors.error} />
                    </TouchableOpacity>
                  )}
                </View>
              ))}
              {/* Add Custom Transmission Button */}
              <TouchableOpacity
                style={styles.addOptionButton}
                onPress={() => setShowTransmissionModal(true)}
              >
                <Ionicons name="add" size={18} color={colors.primary} />
                <Text style={styles.addOptionText}>{t('common.add')}</Text>
              </TouchableOpacity>
            </ScrollView>
            {renderValidationError('transmission')}
          </View>

          <View style={styles.pickerContainer}>
            <Text style={styles.label}>{t('admin.addCar.fuelType')}</Text>
           <ScrollView
              ref={fuelScrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.optionsScrollView}
              contentContainerStyle={styles.optionsRow}
              contentOffset={isRTL ? { x: 10000, y: 0 } : { x: 0, y: 0 }}
              onLayout={() => { if (isRTL) fuelScrollRef.current?.scrollToEnd({ animated: false }); }}
              onContentSizeChange={() => { if (isRTL) fuelScrollRef.current?.scrollToEnd({ animated: false }); }}
            >            
            {specifications.fuelTypes.map((type) => (
                <View key={type} style={styles.optionWithDeleteContainer}>
                  <TouchableOpacity
                    style={[
                      styles.optionButton,
                      carForm.specifications.fuelType === type && styles.selectedOption
                    ]}
                    onPress={() => {
                      setCarForm({ 
                        ...carForm, 
                        specifications: { ...carForm.specifications, fuelType: type }
                      });
                      // Clear validation error for fuelType
                      if (validationErrors.fuelType) {
                        const newErrors = { ...validationErrors };
                        delete newErrors.fuelType;
                        setValidationErrors(newErrors);
                      }
                    }}
                  >
                    <Text style={[
                      styles.optionText,
                      carForm.specifications.fuelType === type && styles.selectedOptionText
                    ]}>
                      {type}
                    </Text>
                  </TouchableOpacity>
                  
                  {/* Delete button - only show for non-default types */}
                  {!['Gasoline', 'Diesel', 'Electric', 'Hybrid', 'Plug-in Hybrid', 'Compressed Natural Gas'].includes(type) && (
                    <TouchableOpacity
                      style={styles.deleteOptionButton}
                      onPress={() => removeFuelTypeHandler(type)}
                    >
                      <Ionicons name="remove-circle" size={16} color={colors.error} />
                    </TouchableOpacity>
                  )}
                </View>
              ))}
              {/* Add Custom Fuel Type Button */}
              <TouchableOpacity
                style={styles.addOptionButton}
                onPress={() => setShowFuelTypeModal(true)}
              >
                <Ionicons name="add" size={18} color={colors.primary} />
                <Text style={styles.addOptionText}>{t('common.add')}</Text>
              </TouchableOpacity>
            </ScrollView>
            {renderValidationError('fuelType')}
          </View>

          <TextInput
            style={[styles.input, validationErrors.horsepower && styles.inputError]}
            placeholder={t('admin.addCar.horsepower')}
            placeholderTextColor={colors.textMuted}
            value={carForm.specifications.horsepower}
            onChangeText={(text) => {
              setCarForm({ 
                ...carForm, 
                specifications: { ...carForm.specifications, horsepower: text }
              });
              if (validationErrors.horsepower) {
                const newErrors = { ...validationErrors };
                delete newErrors.horsepower;
                setValidationErrors(newErrors);
              }
            }}
            keyboardType="numeric"
          />
          {renderValidationError('horsepower')}

          <TextInput
            style={[styles.input, validationErrors.torque && styles.inputError]}
            placeholder={t('admin.addCar.torque')}
            placeholderTextColor={colors.textMuted}
            value={carForm.specifications.torque}
            onChangeText={(text) => {
              setCarForm({ 
                ...carForm, 
                specifications: { ...carForm.specifications, torque: text }
              });
              if (validationErrors.torque) {
                const newErrors = { ...validationErrors };
                delete newErrors.torque;
                setValidationErrors(newErrors);
              }
            }}
            keyboardType="numeric"
          />
          {renderValidationError('torque')}
 
          <TextInput
            style={[styles.input, validationErrors.mileage && styles.inputError]}
            placeholder={t('admin.addCar.mileage')}
            placeholderTextColor={colors.textMuted}
            value={carForm.specifications.mileage}
            onChangeText={(text) => {
              setCarForm({ 
                ...carForm, 
                specifications: { ...carForm.specifications, mileage: text }
              });
              if (validationErrors.mileage) {
                const newErrors = { ...validationErrors };
                delete newErrors.mileage;
                setValidationErrors(newErrors);
              }
            }}
            keyboardType="numeric"
          />
          {renderValidationError('mileage')}

          <TextInput
            style={[styles.input, validationErrors.seats && styles.inputError]}
            placeholder={t('admin.addCar.seats')}
            placeholderTextColor={colors.textMuted}
            value={carForm.specifications.seats}
            onChangeText={(text) => {
              setCarForm({ 
                ...carForm, 
                specifications: { ...carForm.specifications, seats: text }
              });
              if (validationErrors.seats) {
                const newErrors = { ...validationErrors };
                delete newErrors.seats;
                setValidationErrors(newErrors);
              }
            }}
            keyboardType="numeric"
          />
          {renderValidationError('seats')}

          <TextInput
            style={[styles.input, validationErrors.colorOptions && styles.inputError]}
            placeholder={t('admin.addCar.colorOptions')}
            placeholderTextColor={colors.textMuted}
            value={carForm.specifications.colorOptions}
            onChangeText={(text) => {
              setCarForm({ 
                ...carForm, 
                specifications: { ...carForm.specifications, colorOptions: text }
              });
              if (validationErrors.colorOptions) {
                const newErrors = { ...validationErrors };
                delete newErrors.colorOptions;
                setValidationErrors(newErrors);
              }
            }}
          />
          {renderValidationError('colorOptions')}
        </View>

        {/* Features */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('admin.addCar.features')}</Text>
          <TextInput
            style={[styles.input, styles.textArea, validationErrors.features && styles.inputError]}
            placeholder={t('admin.addCar.featuresPlaceholder')}
            placeholderTextColor={colors.textMuted}
            value={carForm.features}
            onChangeText={(text) => {
              setCarForm({ ...carForm, features: text });
              if (validationErrors.features) {
                const newErrors = { ...validationErrors };
                delete newErrors.features;
                setValidationErrors(newErrors);
              }
            }}
            multiline
            numberOfLines={3}
          />
          {renderValidationError('features')}
        </View>

        {/* Images */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('admin.addCar.images')}</Text>
          
          {/* Main Image */}
          <View style={styles.imageSection}>
            <Text style={styles.label}>{t('admin.addCar.mainImageRequired')}</Text>
            {carForm.mainImage ? (
              <View style={styles.mainImageContainer}>
                <CachedImage 
                  source={{ uri: carForm.mainImage }} 
                  style={styles.mainImage}
                  contentFit="cover"
                  priority="high"
                />
                <TouchableOpacity
                  style={styles.changeImageButton}
                  onPress={pickMainImage}
                >
                  <Ionicons name="camera" size={20} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity 
                style={[
                  styles.imagePlaceholder,
                  validationErrors.mainImage && styles.imagePlaceholderError
                ]} 
                onPress={pickMainImage}
              >
                <Ionicons name="camera" size={32} color={colors.textMuted} />
                <Text style={styles.imagePlaceholderText}>{t('admin.addCar.tapToSelectMain')}</Text>
              </TouchableOpacity>
            )}
            {renderValidationError('mainImage')}
          </View>

          {/* Gallery */}
          <View style={styles.imageSection}>
            <View style={styles.galleryHeader}>
              <Text style={styles.label}>{t('admin.addCar.galleryImages')}</Text>
              <TouchableOpacity style={styles.addGalleryButton} onPress={pickGalleryImages}>
                <Ionicons name="add" size={20} color="#FFFFFF" />
                <Text style={styles.addGalleryText}>{t('admin.addCar.addImages')}</Text>
              </TouchableOpacity>
            </View>
            
            {carForm.gallery.length > 0 && (
              <FlatList
                data={carForm.gallery}
                renderItem={renderGalleryImage}
                keyExtractor={(item, index) => index.toString()}
                horizontal
                inverted={isRTL}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.galleryList}
              />
            )}
            {renderValidationError('gallery')}
          </View>
        </View>
      </ScrollView>

      {/* Submit Button */}
      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.submitButton, loading && styles.submitButtonDisabled]}
          onPress={handleSubmit}
          disabled={loading}
        >
          {loading ? (
            <LoadingIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.submitButtonText}>
              {isEditing ? t('admin.editCar.updateCar') : t('admin.addCar.addCar')}
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Custom Transmission Modal */}
      <Modal
        visible={showTransmissionModal}
        transparent
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('admin.addCar.addCustomTransmissionTitle')}</Text>
              <TouchableOpacity onPress={() => setShowTransmissionModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.modalInput}
              placeholder={t('admin.addCar.addCustomTransmissionPlaceholder')}
              placeholderTextColor={colors.textMuted}
              value={newTransmissionType}
              onChangeText={setNewTransmissionType}
              autoFocus
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => {
                  setShowTransmissionModal(false);
                  setNewTransmissionType('');
                }}
              >
                <Text style={styles.cancelButtonText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.addButton]}
                onPress={addCustomTransmissionType}
                disabled={loading || !newTransmissionType.trim()}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.addButtonText}>{t('common.add')}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Custom Fuel Type Modal */}
      <Modal
        visible={showFuelTypeModal}
        transparent
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('admin.addCar.addCustomFuelTitle')}</Text>
              <TouchableOpacity onPress={() => setShowFuelTypeModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.modalInput}
              placeholder={t('admin.addCar.addCustomFuelPlaceholder')}
              placeholderTextColor={colors.textMuted}
              value={newFuelType}
              onChangeText={setNewFuelType}
              autoFocus
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalButton, styles.cancelButton]}
                onPress={() => {
                  setShowFuelTypeModal(false);
                  setNewFuelType('');
                }}
              >
                <Text style={styles.cancelButtonText}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalButton, styles.addButton]}
                onPress={addCustomFuelType}
                disabled={loading || !newFuelType.trim()}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.addButtonText}>{t('common.add')}</Text>
                )}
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
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 16,
    textAlign: isRTL ? 'right' : 'left',
  },
  input: {
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.text,
    marginBottom: 8,
    textAlign: isRTL ? 'right' : 'left',
    writingDirection: isRTL ? 'rtl' : 'ltr',
    borderWidth: 1,
    borderColor: colors.border,
  },
  inputError: {
    borderColor: colors.error,
    borderWidth: 2,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.text,
    marginBottom: 8,
    textAlign: isRTL ? 'right' : 'left',
  },
  pickerContainer: {
    marginBottom: 16,
  },
  optionButton: {
    backgroundColor: colors.card,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: isRTL ? 0 : 8,
    marginLeft: isRTL ? 8 : 0,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionButtonError: {
    borderColor: colors.error,
  },
  selectedOption: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  optionText: {
    fontSize: 14,
    color: colors.text,
  },
  selectedOptionText: {
    color: '#FFFFFF',
  },
  switchContainer: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    backgroundColor: colors.card,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  imageSection: {
    marginBottom: 24,
  },
  mainImageContainer: {
    position: 'relative',
  },
  mainImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    resizeMode: 'cover',
  },
  changeImageButton: {
    position: 'absolute',
    top: 12,
    right: isRTL ? undefined : 12,
    left: isRTL ? 12 : undefined,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 20,
    padding: 8,
  },
  imagePlaceholder: {
    height: 200,
    backgroundColor: colors.card,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.border,
    borderStyle: 'dashed',
  },
  imagePlaceholderError: {
    borderColor: colors.error,
  },
  imagePlaceholderText: {
    fontSize: 14,
    color: colors.textMuted,
    marginTop: 8,
  },
  galleryHeader: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  addGalleryButton: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  addGalleryText: {
    color: '#FFFFFF',
    fontSize: 12,
    marginLeft: isRTL ? 0 : 4,
    marginRight: isRTL ? 4 : 0,
  },
  galleryList: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    justifyContent: 'flex-start',
    minWidth: '100%',
    paddingRight: isRTL ? 0 : 24,
    paddingLeft: isRTL ? 24 : 0,
  },
  galleryImageContainer: {
    position: 'relative',
    marginRight: isRTL ? 0 : 12,
    marginLeft: isRTL ? 12 : 0,
  },
  galleryImage: {
    width: 100,
    height: 80,
    borderRadius: 8,
    resizeMode: 'cover',
  },
  imageActions: {
    position: 'absolute',
    top: 4,
    right: isRTL ? undefined : 4,
    left: isRTL ? 4 : undefined,
    flexDirection: isRTL ? 'row-reverse' : 'row',
  },
  setMainButton: {
    backgroundColor: 'rgba(255, 193, 7, 0.8)',
    borderRadius: 12,
    padding: 4,
    marginRight: isRTL ? 0 : 4,
    marginLeft: isRTL ? 4 : 0,
  },
  removeButton: {
    backgroundColor: 'rgba(220, 53, 69, 0.8)',
    borderRadius: 12,
    padding: 4,
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: bottomPadding,
  },
  submitButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    opacity: 0.6,
  },
  submitButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  errorText: {
    color: colors.error,
    fontSize: 12,
    marginBottom: 8,
    marginTop: -4,
  },
  // New styles for custom options
  optionsScrollView: {
    flexDirection: 'row',
    paddingVertical: 10,
  },
  horizontalList: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: isRTL ? 'flex-end' : 'flex-start',
    minWidth: '100%',
    flexGrow: 1,
  },
  optionsRow: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    justifyContent: isRTL ? 'flex-end' : 'flex-start',
    minWidth: '100%',
    flexGrow: 1,
  },
  addOptionButton: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    alignItems: 'center',
    backgroundColor: 'transparent',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: isRTL ? 0 : 8,
    marginLeft: isRTL ? 8 : 0,
    borderWidth: 1,
    borderColor: colors.primary,
    borderStyle: 'dashed',
  },
  addOptionText: {
    fontSize: 14,
    color: colors.primary,
    marginLeft: isRTL ? 0 : 4,
    marginRight: isRTL ? 4 : 0,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContainer: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 20,
    width: '85%',
    maxWidth: 400,
  },
  modalHeader: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    textAlign: isRTL ? 'right' : 'left',
  },
  modalInput: {
    backgroundColor: colors.background,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.text,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.border,
    textAlign: isRTL ? 'right' : 'left',
    writingDirection: isRTL ? 'rtl' : 'ltr',
  },
  modalButtons: {
    flexDirection: isRTL ? 'row-reverse' : 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: colors.border,
  },
  cancelButtonText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '500',
  },
  addButton: {
    backgroundColor: colors.primary,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  // Styles for delete functionality
  optionWithDeleteContainer: {
    position: 'relative',
    marginRight: isRTL ? 0 : 8,
    marginLeft: isRTL ? 8 : 0,
  },
  deleteOptionButton: {
    position: 'absolute',
    top: -8,
    right: isRTL ? undefined : -8,
    left: isRTL ? -8 : undefined,
    backgroundColor: colors.background,
    borderRadius: 10,
    padding: 3,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: colors.shadowOpacity || 0.2,
    shadowRadius: 2,
    elevation: 3,
    zIndex: 10,
  },
});