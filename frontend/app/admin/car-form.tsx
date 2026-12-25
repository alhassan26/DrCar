import React, { useState, useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';
import CarForm from '../../components/CarForm';
import AdminRoute from '../../components/AdminRoute';
import { apiWithCache } from '../../services/api';

function CarFormScreen() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const params = useLocalSearchParams();
  const [car, setCar] = useState(null);
  const [loading, setLoading] = useState(false);

  const carId = params.id as string;
  const isEditing = Boolean(carId);

  useEffect(() => {
    if (isEditing) {
      fetchCarData();
    }
  }, [carId]);

  const fetchCarData = async () => {
    if (!carId) return;
    
    setLoading(true);
    try {
      const response = await apiWithCache.get(`/cars/${carId}`, {
        useCache: true,
        cacheTTL: 5 * 60 * 1000 // 5 minutes
      });
      setCar(response.data.data);
    } catch (error) {
      console.error('Failed to fetch car data:', error);
      // If car not found, go back
      router.back();
    } finally {
      setLoading(false);
    }
  };

  const handleFormSubmit = (success: boolean) => {
    if (success) {
      // Force a small delay to ensure state is updated before navigation
      setTimeout(() => {
        router.back();
      }, 100);
    }
  };

  const handleFormCancel = () => {
    router.back();
  };

  const styles = createStyles(colors);

  if (loading) {
    return (
      <View style={styles.container}>
        <StatusBar style={colors.statusBar as any} />
        {/* Loading state can be handled by CarForm component */}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style={colors.statusBar as any} />
      <CarForm
        car={car}
        onSubmit={handleFormSubmit}
        onCancel={handleFormCancel}
      />
    </View>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
});

export default function CarFormScreenWithGuard() {
  return (
    <AdminRoute>
      <CarFormScreen />
    </AdminRoute>
  );
}