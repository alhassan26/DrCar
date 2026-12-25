import React, { useEffect, useState, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, FlatList, Image, RefreshControl, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import { useDispatch, useSelector } from 'react-redux';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { AppDispatch, RootState } from '../../store';
import { fetchBrands } from '../../store/slices/brandSlice';
import { useTheme } from '../../contexts/ThemeContext';
import { useInteractionLock, waitForInteractionOverlay } from '../../contexts/InteractionLockContext';

export default function AllBrandsScreen() {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { brands, isLoading, error } = useSelector((state: RootState) => state.brands);
  const [refreshing, setRefreshing] = useState(false);
  const { lock, isLocked } = useInteractionLock();
  const lockReleaseRef = useRef<(() => void) | null>(null);

  const styles = createStyles(colors);

  const loadData = async () => {
    try {
      await dispatch(fetchBrands({}));
    } catch (error) {
      console.error('Error loading brands:', error);
    }
  };

  useEffect(() => {
    loadData();
  }, [dispatch]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const pushWithLock = useCallback(async (path: string, message: string) => {
    if (lockReleaseRef.current) {
      return;
    }
    const release = lock({ type: 'loading_details', message });
    if (!release) {
      return;
    }
    lockReleaseRef.current = release;
    await waitForInteractionOverlay();
    router.push(path as any);
    setTimeout(() => {
      lockReleaseRef.current?.();
      lockReleaseRef.current = null;
    }, 160);
  }, [lock]);

  React.useEffect(() => () => {
    lockReleaseRef.current?.();
    lockReleaseRef.current = null;
  }, []);

  const renderBrandCard = ({ item }: { item: any }) => {
    const renderBrandLogo = () => {
      if (item.logo) {
        return (
          <Image 
            source={{ uri: item.logo }} 
            style={styles.brandLogo}
            onError={() => console.log('Brand logo failed to load')}
          />
        );
      } else {
        // Fallback with brand initials
        const initials = item.name.split(' ').map((word: string) => word[0]).join('').toUpperCase().slice(0, 2);
        return (
          <View style={[styles.brandLogo, styles.brandLogoFallback]}>
            <Text style={styles.brandInitials}>{initials}</Text>
          </View>
        );
      }
    };

    return (
      <TouchableOpacity
        style={styles.brandCard}
        onPress={() => pushWithLock(`/brand/${item._id}`, 'Loading brand...')}
        disabled={Boolean(lockReleaseRef.current) || isLocked}
        activeOpacity={Boolean(lockReleaseRef.current) || isLocked ? 1 : 0.8}
      >
        {renderBrandLogo()}
        <Text style={styles.brandName}>{item.name}</Text>
        <Text style={styles.brandDescription}>{item.description || 'Explore cars from this brand'}</Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar style={colors.statusBar as any} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.title}>All Brands</Text>
        <View style={styles.placeholder} />
      </View>

      <ScrollView 
        style={styles.content} 
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {isLoading && !refreshing ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Loading brands...</Text>
          </View>
        ) : error ? (
          <View style={styles.errorState}>
            <Ionicons name="alert-circle" size={64} color={colors.error} />
            <Text style={styles.errorTitle}>Error Loading Brands</Text>
            <Text style={styles.errorSubtitle}>{error}</Text>
            <TouchableOpacity 
              style={styles.retryButton}
              onPress={onRefresh}
            >
              <Text style={styles.retryButtonText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : brands.length > 0 ? (
          <FlatList
            data={brands}
            renderItem={renderBrandCard}
            keyExtractor={(item) => item._id}
            numColumns={2}
            scrollEnabled={false}
            contentContainerStyle={styles.brandsGrid}
            ListHeaderComponent={
              <Text style={styles.resultsText}>
                {brands.length} brand{brands.length !== 1 ? 's' : ''} available
              </Text>
            }
          />
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="business" size={64} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No brands found</Text>
            <Text style={styles.emptySubtitle}>There are no brands available at the moment.</Text>
            <TouchableOpacity 
              style={styles.retryButton}
              onPress={onRefresh}
            >
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 60,
    paddingBottom: 20,
  },
  backButton: {
    padding: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.text,
    textAlign: 'center',
  },
  placeholder: {
    width: 40,
  },
  content: {
    flex: 1,
  },
  resultsText: {
    fontSize: 16,
    color: colors.textSecondary,
    marginHorizontal: 24,
    marginBottom: 16,
  },
  brandsGrid: {
    gap: 16,
    paddingHorizontal: 14,
    paddingBottom: 24,
  },
  brandCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginHorizontal: 8,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: colors.shadowOpacity || 0.1,
    shadowRadius: 3,
    elevation: 3,
  },
  brandLogo: {
    width: 60,
    height: 60,
    borderRadius: 30,
    marginBottom: 12,
  },
  brandLogoFallback: {
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandInitials: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: 'bold',
  },
  brandName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'center',
    marginBottom: 4,
  },
  brandDescription: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  loadingText: {
    fontSize: 16,
    color: colors.textSecondary,
    marginTop: 16,
  },
  errorState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 32,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    marginTop: 16,
    marginBottom: 8,
  },
  errorSubtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 20,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 20,
  },
  retryButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});