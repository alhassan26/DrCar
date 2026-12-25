import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { imagePreloadService } from '../../services/ImagePreloadService';
import { smartImageCache } from '../../utils/SmartImageCache';
import { CustomAlert } from '../CustomAlert';

interface CacheStatisticsProps {
  showTitle?: boolean;
  style?: any;
}

const CacheStatistics: React.FC<CacheStatisticsProps> = ({ 
  showTitle = true, 
  style 
}) => {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const [statistics, setStatistics] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Load cache statistics
  const loadStatistics = async () => {
    try {
      const stats = await imagePreloadService.getCacheStatistics();
      const size = await imagePreloadService.getCacheSize();
      setStatistics({ ...stats, ...size });
    } catch (error) {
      console.error('Failed to load cache statistics:', error);
    }
  };

  // Load statistics on mount and set up interval
  useEffect(() => {
    loadStatistics();
    const interval = setInterval(loadStatistics, 30000); // Update every 30 seconds
    return () => clearInterval(interval);
  }, []);

  // Clear cache handler
  const handleClearCache = () => {
    CustomAlert.alert(
      t('settings.clearImageCache') || 'Clear Image Cache',
      t('settings.clearImageCacheConfirm') || 'This will clear all cached images. They will be re-downloaded when needed. Continue?',
      [
        { text: t('common.cancel') || 'Cancel', role: 'cancel' },
        {
          text: t('common.clear') || 'Clear',
          role: 'destructive',
          onPress: async () => {
            setIsLoading(true);
            try {
              await smartImageCache.clearAll();
              await loadStatistics();
              CustomAlert.alert(
                t('common.success') || 'Success',
                t('settings.imageCacheCleared') || 'Image cache cleared successfully',
                [{ text: t('common.ok') || 'OK' }]
              );
            } catch (error) {
              CustomAlert.alert(
                t('common.error') || 'Error',
                t('settings.failedToClearCache') || 'Failed to clear cache',
                [{ text: t('common.ok') || 'OK', role: 'cancel' }]
              );
            } finally {
              setIsLoading(false);
            }
          },
        },
      ]
    );
  };

  // Cleanup cache handler
  const handleCleanupCache = async () => {
    setIsLoading(true);
    try {
      await smartImageCache.cleanup();
      await loadStatistics();
      CustomAlert.alert(
        t('common.success') || 'Success',
        t('settings.cacheCleanedUp') || 'Cache cleaned up successfully',
        [{ text: t('common.ok') || 'OK' }]
      );
    } catch (error) {
      CustomAlert.alert(
        t('common.error') || 'Error',
        t('settings.failedToCleanupCache') || 'Failed to cleanup cache',
        [{ text: t('common.ok') || 'OK' }]
      );
    } finally {
      setIsLoading(false);
    }
  };

  const styles = createStyles(colors);

  if (!statistics) {
    return (
      <View style={[styles.container, style]}>
        {showTitle && (
          <Text style={styles.title}>
            {t('settings.imageCache') || 'Image Cache'}
          </Text>
        )}
        <Text style={styles.loadingText}>
          {t('common.loading') || 'Loading...'}
        </Text>
      </View>
    );
  }

  const hitRatio = Math.round((statistics.hitRatio || 0) * 100);

  return (
    <View style={[styles.container, style]}>
      {showTitle && (
        <Text style={styles.title}>
          {t('settings.imageCache') || 'Image Cache'}
        </Text>
      )}

      <View style={styles.statsGrid}>
        {/* Cache Size */}
        <View style={styles.statItem}>
          <View style={styles.statHeader}>
            <Ionicons name="folder-outline" size={20} color={colors.primary} />
            <Text style={styles.statLabel}>
              {t('settings.cacheSize') || 'Cache Size'}
            </Text>
          </View>
          <Text style={styles.statValue}>
            {statistics.estimatedSize || '0 MB'}
          </Text>
          <Text style={styles.statSubtext}>
            {statistics.items || 0} {t('settings.images') || 'images'}
          </Text>
        </View>

        {/* Hit Ratio */}
        <View style={styles.statItem}>
          <View style={styles.statHeader}>
            <Ionicons name="analytics-outline" size={20} color={colors.primary} />
            <Text style={styles.statLabel}>
              {t('settings.hitRatio') || 'Hit Ratio'}
            </Text>
          </View>
          <Text style={styles.statValue}>
            {hitRatio}%
          </Text>
          <Text style={styles.statSubtext}>
            {statistics.hitCount || 0} hits / {(statistics.hitCount || 0) + (statistics.missCount || 0)} total
          </Text>
        </View>

        {/* Last Cleanup */}
        <View style={styles.statItem}>
          <View style={styles.statHeader}>
            <Ionicons name="time-outline" size={20} color={colors.primary} />
            <Text style={styles.statLabel}>
              {t('settings.lastCleanup') || 'Last Cleanup'}
            </Text>
          </View>
          <Text style={styles.statValue}>
            {statistics.lastCleanup 
              ? new Date(statistics.lastCleanup).toLocaleDateString()
              : t('common.never') || 'Never'
            }
          </Text>
        </View>
      </View>

      {/* Action Buttons */}
      <View style={styles.actionButtons}>
        <TouchableOpacity
          style={[styles.actionButton, styles.cleanupButton]}
          onPress={handleCleanupCache}
          disabled={isLoading}
        >
          <Ionicons name="trash-outline" size={20} color={colors.primary} />
          <Text style={[styles.actionButtonText, { color: colors.primary }]}>
            {t('settings.cleanup') || 'Cleanup'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.clearButton]}
          onPress={handleClearCache}
          disabled={isLoading}
        >
          <Ionicons name="close-circle-outline" size={20} color={colors.error} />
          <Text style={[styles.actionButtonText, { color: colors.error }]}>
            {t('settings.clearAll') || 'Clear All'}
          </Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.infoText}>
        {t('settings.cacheInfo') || 'Images are cached to improve loading speed. Cleanup removes expired items, while Clear All removes everything.'}
      </Text>
    </View>
  );
};

const createStyles = (colors: any) => StyleSheet.create({
  container: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 16,
    marginVertical: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 16,
  },
  loadingText: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    padding: 20,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  statItem: {
    width: '48%',
    backgroundColor: colors.surface,
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
  },
  statHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.textSecondary,
    marginLeft: 6,
    flex: 1,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 2,
  },
  statSubtext: {
    fontSize: 11,
    color: colors.textMuted,
  },
  actionButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    marginHorizontal: 4,
  },
  cleanupButton: {
    borderColor: '#E3F2FD',
    backgroundColor: '#E3F2FD',
  },
  clearButton: {
    borderColor: '#FFEBEE',
    backgroundColor: '#FFEBEE',
  },
  actionButtonText: {
    fontSize: 14,
    fontWeight: '500',
    marginLeft: 6,
  },
  infoText: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 16,
  },
});

export default CacheStatistics;
