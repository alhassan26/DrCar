import React from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { useTheme } from '../contexts/ThemeContext';
import { useLanguage } from '../contexts/LanguageContext';
import LoadingIndicator from './ui/LoadingIndicator';

interface NavigationLoadingOverlayProps {
  visible: boolean;
  message?: string;
  type?: 'navigation' | 'loading_cars' | 'loading_details';
}

export default function NavigationLoadingOverlay({
  visible,
  message,
  type = 'navigation'
}: NavigationLoadingOverlayProps) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const [fadeAnim] = React.useState(() => new Animated.Value(visible ? 1 : 0));

  React.useEffect(() => {
    if (visible) {
      fadeAnim.stopAnimation();
      fadeAnim.setValue(1);
    } else {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }).start();
    }
  }, [visible, fadeAnim]);

  if (!visible) {
    return null;
  }

  const getLoadingMessage = () => {
    if (message) return message;
    
    switch (type) {
      case 'loading_cars':
        return t('common.loadingCars');
      case 'loading_details':
        return t('common.loadingCarDetails');
      default:
        return t('common.loading');
    }
  };

  const getLoadingType = () => {
    switch (type) {
      case 'loading_cars':
      case 'loading_details':
        return 'car';
      default:
        return 'spinner';
    }
  };

  return (
    <Animated.View 
      style={[
        styles.overlay,
        {
          backgroundColor: `${colors.background}D9`,
          opacity: fadeAnim,
        }
      ]}
    >
      <View style={[styles.container, { backgroundColor: colors.surface }]}>
        <LoadingIndicator 
          size="large" 
          type={getLoadingType()}
          color={colors.primary} 
        />
        <Text style={[styles.message, { color: colors.text }]}>
          {getLoadingMessage()}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: {
    padding: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 150,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  message: {
    marginTop: 16,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
});
