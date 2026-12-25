import React, { useEffect, useState, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, FlatList, RefreshControl, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import { useDispatch, useSelector } from 'react-redux';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { AppDispatch, RootState } from '../../store';
import { fetchCategories } from '../../store/slices/categorySlice';
import { useTheme } from '../../contexts/ThemeContext';
import { useInteractionLock, waitForInteractionOverlay } from '../../contexts/InteractionLockContext';

export default function AllCategoriesScreen() {
  const dispatch = useDispatch<AppDispatch>();
  const { colors } = useTheme();
  const { categories, isLoading, error } = useSelector((state: RootState) => state.categories);
  const [refreshing, setRefreshing] = useState(false);
  const { lock, isLocked } = useInteractionLock();
  const lockReleaseRef = useRef<(() => void) | null>(null);

  const styles = createStyles(colors);

  const loadData = async (options?: { skipPrimaryLoader?: boolean }) => {
    const showFullLoader = !options?.skipPrimaryLoader && categories.length === 0;
    if (showFullLoader) {
      setRefreshing(true);
    }
    try {
      await dispatch(fetchCategories({}));
    } catch (error) {
      console.error('Error loading categories:', error);
    } finally {
      if (showFullLoader) {
        setRefreshing(false);
      }
    }
  };

  useEffect(() => {
    loadData();
  }, [dispatch]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData({ skipPrimaryLoader: true });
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

  const renderCategoryCard = ({ item }: { item: any }) => {
    return (
      <TouchableOpacity
        style={styles.categoryCard}
        onPress={() => pushWithLock(`/category/${item._id}`, 'Loading category...')}
        disabled={Boolean(lockReleaseRef.current) || isLocked}
        activeOpacity={Boolean(lockReleaseRef.current) || isLocked ? 1 : 0.8}
      >
        <View style={styles.categoryIcon}>
          <Ionicons name="car" size={32} color={colors.primary} />
        </View>
        <Text style={styles.categoryName}>{item.name}</Text>
        <Text style={styles.categoryDescription}>{item.description || 'Explore cars in this category'}</Text>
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
        <Text style={styles.title}>All Categories</Text>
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
        {isLoading && categories.length === 0 ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Loading categories...</Text>
          </View>
        ) : error ? (
          <View style={styles.errorState}>
            <Ionicons name="alert-circle" size={64} color={colors.error} />
            <Text style={styles.errorTitle}>Error Loading Categories</Text>
            <Text style={styles.errorSubtitle}>{error}</Text>
            <TouchableOpacity 
              style={styles.retryButton}
              onPress={onRefresh}
            >
              <Text style={styles.retryButtonText}>Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : categories.length > 0 ? (
          <FlatList
            data={categories}
            renderItem={renderCategoryCard}
            keyExtractor={(item) => item._id}
            numColumns={2}
            scrollEnabled={false}
            contentContainerStyle={styles.categoriesGrid}
            ListHeaderComponent={
              <Text style={styles.resultsText}>
                {categories.length} categor{categories.length !== 1 ? 'ies' : 'y'} available
              </Text>
            }
          />
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="grid-outline" size={64} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No categories found</Text>
            <Text style={styles.emptySubtitle}>There are no categories available at the moment.</Text>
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
  categoriesGrid: {
    gap: 16,
    paddingHorizontal: 14,
    paddingBottom: 24,
  },
  categoryCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 24,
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
  categoryIcon: {
    width: 60,
    height: 60,
    backgroundColor: colors.background,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'center',
    marginBottom: 4,
  },
  categoryDescription: {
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