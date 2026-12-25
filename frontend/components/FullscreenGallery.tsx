import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  Modal, 
  TouchableOpacity, 
  FlatList, 
  Dimensions,
  StatusBar,
  SafeAreaView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import CachedImage from './ui/CachedImage';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';

const { width, height } = Dimensions.get('window');
const isIOS = Platform.OS === 'ios';
const MIN_SCALE = 1;
const MAX_SCALE = 3;

const clamp = (value: number, min: number, max: number) => {
  'worklet';
  return Math.min(Math.max(value, min), max);
};

interface FullscreenGalleryProps {
  visible: boolean;
  images: string[];
  initialIndex?: number;
  onClose: () => void;
  cacheBuster?: string | number; // Add cache buster support
}

export default function FullscreenGallery({ 
  visible, 
  images, 
  initialIndex = 0, 
  onClose,
  cacheBuster
}: FullscreenGalleryProps) {
  const imageCount = images?.length ?? 0;

  function clampIndex(index: number) {
    if (!imageCount) return 0;
    return Math.min(Math.max(index, 0), imageCount - 1);
  }

  const [currentIndex, setCurrentIndex] = useState(() => clampIndex(initialIndex));
  const flatListRef = useRef<FlatList>(null);
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslate = useSharedValue({ x: 0, y: 0 });

  const resetZoom = useCallback(() => {
    scale.value = withTiming(1, { duration: 160 });
    translateX.value = withTiming(0, { duration: 160 });
    translateY.value = withTiming(0, { duration: 160 });
    savedScale.value = 1;
    savedTranslate.value = { x: 0, y: 0 };
  }, [scale, translateX, translateY, savedScale, savedTranslate]);

  // When modal opens or caller changes the requested starting slide, sync state + scroll
  useEffect(() => {
    if (!visible) {
      resetZoom();
      return;
    }

    const nextIndex = clampIndex(initialIndex);
    setCurrentIndex(nextIndex);
    resetZoom();

    requestAnimationFrame(() => {
      flatListRef.current?.scrollToIndex({ index: nextIndex, animated: false });
    });
    // Intentionally re-run when visible toggles or initialIndex changes
  }, [visible, initialIndex, imageCount, resetZoom]);

  const renderImage = ({ item, index }: { item: string; index: number }) => (
    <View style={[styles.imageContainer, isIOS && styles.imageContainerIOS]}>
      <ZoomableImage
        source={item}
        cacheBuster={cacheBuster}
        scale={scale}
        translateX={translateX}
        translateY={translateY}
        savedScale={savedScale}
        savedTranslate={savedTranslate}
      />
    </View>
  );

  const onMomentumScrollEnd = (event: any) => {
    const index = clampIndex(Math.round(event.nativeEvent.contentOffset.x / width));
    if (index !== currentIndex) {
      resetZoom();
    }
    setCurrentIndex(index);
  };

  const renderNavButtons = () => {
    if (images.length <= 1) return null;

    return (
      <>
        {currentIndex > 0 && (
          <TouchableOpacity
            style={[styles.navButton, styles.prevButton]}
            onPress={() => {
              const newIndex = currentIndex - 1;
              setCurrentIndex(newIndex);
              flatListRef.current?.scrollToIndex({ index: newIndex, animated: true });
              resetZoom();
            }}
          >
            <Ionicons name="chevron-back" size={32} color="#FFFFFF" />
          </TouchableOpacity>
        )}
        
        {currentIndex < images.length - 1 && (
          <TouchableOpacity
            style={[styles.navButton, styles.nextButton]}
            onPress={() => {
              const newIndex = currentIndex + 1;
              setCurrentIndex(newIndex);
              flatListRef.current?.scrollToIndex({ index: newIndex, animated: true });
              resetZoom();
            }}
          >
            <Ionicons name="chevron-forward" size={32} color="#FFFFFF" />
          </TouchableOpacity>
        )}
      </>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent={false}
      animationType="fade"
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar hidden />
        <SafeAreaView style={styles.container} >
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity style={styles.closeButton} onPress={onClose}>
              <Ionicons name="close" size={28} color="#FFFFFF" />
            </TouchableOpacity>
            <Text style={styles.counter}>
              {currentIndex + 1} / {images.length}
            </Text>
            <View style={styles.placeholder} />
          </View>

          {/* Image Gallery */}
          <View style={[styles.galleryContainer, isIOS && styles.galleryContainerIOS]}>
            <FlatList
              ref={flatListRef}
              data={images}
              renderItem={renderImage}
              keyExtractor={(item, index) => index.toString()}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={onMomentumScrollEnd}
              initialScrollIndex={clampIndex(initialIndex)}
              getItemLayout={(data, index) => ({
                length: width,
                offset: width * index,
                index,
              })}
            />
            {isIOS && renderNavButtons()}
          </View>

          {/* Bottom Indicators */}
          {images.length > 1 && (
            <View style={styles.indicatorContainer}>
              {images.map((_, index) => (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.indicator,
                    currentIndex === index && styles.activeIndicator
                  ]}
                  onPress={() => {
                    setCurrentIndex(index);
                    flatListRef.current?.scrollToIndex({ index, animated: true });
                  }}
                />
              ))}
            </View>
          )}

          {!isIOS && renderNavButtons()}
        </SafeAreaView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 40,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  counter: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  placeholder: {
    width: 44,
  },
  galleryContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  galleryContainerIOS: {
    position: 'relative',
  },
  imageContainer: {
    width: width,
    height: height - 250,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 5,
    overflow: 'hidden',
  },
  imageContainerIOS: {
    height: undefined,
    flex: 1,
    paddingHorizontal: 0,
  },
  zoomWrapper: {
    width: width - 10,
    height: height - 250,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  zoomWrapperIOS: {
    width: width,
    height: undefined,
    flex: 1,
  },
  image: {
    width: '100%',
    height: '100%',
    backgroundColor: 'transparent',
  },
  indicatorContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  indicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
    marginHorizontal: 4,
  },
  activeIndicator: {
    backgroundColor: '#4F46E5',
    width: 12,
  },
  navButton: {
    position: 'absolute',
    top: '50%',
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -25,
  },
  prevButton: {
    left: 20,
  },
  nextButton: {
    right: 20,
  },
});

interface ZoomableImageProps {
  source: string;
  cacheBuster?: string | number;
  scale: SharedValue<number>;
  translateX: SharedValue<number>;
  translateY: SharedValue<number>;
  savedScale: SharedValue<number>;
  savedTranslate: SharedValue<{ x: number; y: number }>;
}

const ZoomableImage: React.FC<ZoomableImageProps> = ({
  source,
  cacheBuster,
  scale,
  translateX,
  translateY,
  savedScale,
  savedTranslate,
}) => {
  const pinchGesture = Gesture.Pinch()
    .onStart(() => {
      savedScale.value = scale.value;
    })
    .onUpdate((event) => {
      const next = clamp(savedScale.value * event.scale, MIN_SCALE, MAX_SCALE);
      scale.value = next;
    })
    .onEnd(() => {
      savedScale.value = scale.value;
      if (scale.value <= MIN_SCALE + 0.01) {
        scale.value = withTiming(1, { duration: 160 });
        translateX.value = withTiming(0, { duration: 160 });
        translateY.value = withTiming(0, { duration: 160 });
        savedTranslate.value = { x: 0, y: 0 };
      }
    });

  const panGesture = Gesture.Pan()
    .manualActivation(true)
    .onTouchesMove((_, stateManager) => {
      if (scale.value > MIN_SCALE + 0.01) {
        stateManager.activate();
      } else {
        stateManager.fail();
      }
    })
    .onBegin(() => {
      savedTranslate.value = { x: translateX.value, y: translateY.value };
    })
    .onUpdate((event) => {
      const boundX = ((scale.value - 1) * (width - 10)) / 2;
      const boundY = ((scale.value - 1) * (height - 120)) / 2;
      const nextX = savedTranslate.value.x + event.translationX;
      const nextY = savedTranslate.value.y + event.translationY;
      translateX.value = clamp(nextX, -boundX, boundX);
      translateY.value = clamp(nextY, -boundY, boundY);
    })
    .onEnd(() => {
      savedTranslate.value = { x: translateX.value, y: translateY.value };
    });

  const doubleTapGesture = Gesture.Tap()
    .numberOfTaps(2)
    .maxDelay(250)
    .onEnd(() => {
      if (scale.value > MIN_SCALE + 0.1) {
        scale.value = withTiming(1, { duration: 180 });
        translateX.value = withTiming(0, { duration: 180 });
        translateY.value = withTiming(0, { duration: 180 });
        savedScale.value = 1;
        savedTranslate.value = { x: 0, y: 0 };
      } else {
        scale.value = withTiming(2, { duration: 200 });
        savedScale.value = 2;
      }
    });

  const composedGesture = Gesture.Simultaneous(
    Gesture.Simultaneous(pinchGesture, panGesture),
    doubleTapGesture
  );

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <GestureDetector gesture={composedGesture}>
      <Animated.View style={[styles.zoomWrapper, isIOS && styles.zoomWrapperIOS, animatedStyle]}> 
        <CachedImage
          source={{ uri: source }}
          style={styles.image}
          cacheBuster={cacheBuster}
          priority="high"
          contentFit="contain"
          placeholderContentFit="contain"
        />
      </Animated.View>
    </GestureDetector>
  );
};
