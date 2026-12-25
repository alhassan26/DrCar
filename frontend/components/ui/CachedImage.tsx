import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import { smartImageCache } from '../../utils/SmartImageCache';

interface CachedImageProps {
  source: { uri: string };
  style?: any;
  placeholder?: string;
  fallbackIcon?: string;
  onLoad?: () => void;
  onError?: () => void;
  priority?: 'low' | 'normal' | 'high';
  cacheBuster?: string | number; // Add cache buster support
  contentFit?: 'cover' | 'contain' | 'fill' | 'none' | 'scale-down';
  placeholderContentFit?: 'cover' | 'contain' | 'fill' | 'none' | 'scale-down';
  // External refresh signal: when this changes, retry only if the image previously failed
  retrySignal?: number | string;
  // If false, retry all images when retrySignal changes (default true = retry failed only)
  retryOnErrorOnly?: boolean;
  // Optional transition override in ms (e.g., 0 to disable fade)
  transitionMs?: number;
}

const CachedImage: React.FC<CachedImageProps> = ({
  source,
  style,
  placeholder,
  fallbackIcon = 'image-outline',
  onLoad,
  onError,
  priority = 'normal',
  cacheBuster,
  contentFit = 'cover',
  placeholderContentFit = 'cover',
  retrySignal,
  retryOnErrorOnly = true,
  transitionMs = 200,
}) => {
  const { colors } = useTheme();
  const [isLoading, setIsLoading] = useState(false); // Start as false, only show when actually loading
  const [hasError, setHasError] = useState(false);
  const [isCacheInitialized, setIsCacheInitialized] = useState(false);
  const [localBuster, setLocalBuster] = useState<string | number | undefined>(undefined);

  const handleLoadStart = () => {
    // Only show loading if image is not cached
    setIsLoading(true);
  };

  const handleLoad = () => {
    setIsLoading(false);
    setHasError(false);
    onLoad?.();
  };

  const handleError = () => {
    setIsLoading(false);
    setHasError(true);
    onError?.();
  };

  // Compute the effective URI (only changes when we actually want to reload)
  const effectiveUri = React.useMemo(() => {
    const base = source?.uri || '';
    const buster = localBuster ?? cacheBuster;
    if (!base) return base;
    if (!buster) return base;
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}_cb=${buster}`;
  }, [source?.uri, cacheBuster, localBuster]);

  // Reset state when the effective URI or source changes
  useEffect(() => {
    setIsLoading(false); // Don't show loading immediately, wait for onLoadStart
    setHasError(false);
  }, [effectiveUri]);

  // When retrySignal changes, only retry failed images (unless configured otherwise)
  useEffect(() => {
    if (retrySignal === undefined) return;
    if (retryOnErrorOnly && !hasError) return; // skip if already loaded successfully
    // Trigger a reload by changing local cache buster
    setLocalBuster(retrySignal as any);
  }, [retrySignal, retryOnErrorOnly, hasError]);

  // Get the base URI for smart caching (without cache buster)
  const getBaseUri = () => source.uri;

  // Initialize smart cache and handle image caching
  useEffect(() => {
    const initializeAndCache = async () => {
      try {
        // Initialize cache if not already done
        if (!isCacheInitialized) {
          await smartImageCache.initialize();
          setIsCacheInitialized(true);
        }

        // Cache the image with smart cache system (using base URI for consistent caching)
        const baseUrl = getBaseUri();
        if (baseUrl) {
          await smartImageCache.cacheImage(baseUrl, priority, ['ui-component']);
        }
      } catch (error) {
        console.warn('Smart cache operation failed:', error);
      }
    };

    initializeAndCache();
  }, [source.uri, cacheBuster, priority]);

  // Generate low-res placeholder; avoid using original URI to prevent double-fetch
  const generatePlaceholder = (originalUri: string): string | undefined => {
    if (!originalUri) return placeholder || undefined;

    // For Unsplash images, we can get a very small version for instant loading
    if (originalUri.includes('unsplash.com')) {
      return originalUri.replace(/w=\d+&h=\d+/, 'w=50&h=50&blur=10');
    }

    // For other images, use provided placeholder if any; otherwise undefined
    return placeholder || undefined;
  };

  const styles = createStyles(colors);

  return (
    <View style={[styles.container, style]}>
      <Image
        source={{ uri: effectiveUri }}
        style={[styles.image, style]}
        placeholder={generatePlaceholder(source.uri)}
        placeholderContentFit={placeholderContentFit}
        transition={transitionMs}
        priority={priority}
        cachePolicy="memory-disk" // Always use caching for performance
        recyclingKey={localBuster ? `${source.uri}_${localBuster}` : (cacheBuster ? `${source.uri}_${cacheBuster}` : source.uri)}
        onLoadStart={handleLoadStart}
        onLoad={handleLoad}
        onError={handleError}
        contentFit={contentFit}
      />
      
      {/* Loading overlay */}
      {isLoading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      )}
      
      {/* Error overlay */}
      {hasError && (
        <View style={styles.errorOverlay}>
          <Ionicons name={fallbackIcon as any} size={24} color={colors.textMuted} />
        </View>
      )}
    </View>
  );
};

const createStyles = (colors: any) => StyleSheet.create({
  container: {
    position: 'relative',
    backgroundColor: 'transparent', // Changed from colors.card to transparent
  },
  image: {
    width: '100%',
    height: '100%',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: `${colors.background}CC`,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.card,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default CachedImage;
