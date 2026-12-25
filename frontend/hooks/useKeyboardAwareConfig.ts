import { Platform, Dimensions, Keyboard } from 'react-native';
import { useMemo, useEffect, useRef } from 'react';

interface KeyboardAwareConfig {
  extraScrollHeight: number;
  extraHeight: number;
  enableAutomaticScroll: boolean;
  scrollToOverflowEnabled: boolean;
  enableResetScrollToCoords: boolean;
  showsVerticalScrollIndicator: boolean;
  keyboardShouldPersistTaps: 'handled' | 'always' | 'never';
  bounces: boolean;
  enableOnAndroid: boolean;
  resetScrollToCoords: { x: number; y: number };
  contentInsetAdjustmentBehavior?: 'automatic' | 'scrollableAxes' | 'never' | 'always';
  keyboardOpeningTime?: number;
  onKeyboardWillHide?: () => void;
}

interface UseKeyboardAwareConfigOptions {
  screenType?: 'login' | 'signup' | 'forgot' | 'reset-password' | 'change-password' | 'settings' | 'send-notification' | 'verify' | 'default';
  customExtraHeight?: number;
  scrollViewRef?: any;
}

export const useKeyboardAwareConfig = (
  options: UseKeyboardAwareConfigOptions = {}
): KeyboardAwareConfig => {
  const { screenType = 'default', customExtraHeight, scrollViewRef } = options;
  const { height: screenHeight, width: screenWidth } = Dimensions.get('window');
  const keyboardHeight = useRef(0);

  const config = useMemo(() => {
    // Calculate dynamic heights based on screen size
    const baseExtraHeight = screenHeight * (Platform.OS === 'ios' ? 0.08 : 0.1);
    
    // Adjust for different screen types
    let adjustedExtraHeight = baseExtraHeight;
    let extraHeight = Platform.OS === 'ios' ? 50 : 80;

    switch (screenType) {
      case 'login':
        // 2 inputs - moderate spacing needed
        adjustedExtraHeight = screenHeight * (Platform.OS === 'ios' ? 0.07 : 0.09);
        extraHeight = Platform.OS === 'ios' ? 40 : 60;
        break;
      case 'signup':
        // 3 inputs + password requirements - needs more space
        adjustedExtraHeight = screenHeight * (Platform.OS === 'ios' ? 0.12 : 0.18);
        extraHeight = Platform.OS === 'ios' ? 60 : 100;
        break;
      case 'forgot':
        // 1 input + toast - minimal spacing
        adjustedExtraHeight = screenHeight * (Platform.OS === 'ios' ? 0.08 : 0.1);
        extraHeight = Platform.OS === 'ios' ? 50 : 70;
        break;
      case 'reset-password':
        // 2 password inputs + confirmation - moderate spacing
        adjustedExtraHeight = screenHeight * (Platform.OS === 'ios' ? 0.1 : 0.12);
        extraHeight = Platform.OS === 'ios' ? 55 : 75;
        break;
      case 'change-password':
        // 2 password inputs + password requirements - increased spacing
        adjustedExtraHeight = screenHeight * (Platform.OS === 'ios' ? 0.15 : 0.20);
        extraHeight = Platform.OS === 'ios' ? 80 : 120;
        break;
      case 'settings':
        // Form fields + toggles - variable content
        adjustedExtraHeight = screenHeight * (Platform.OS === 'ios' ? 0.08 : 0.1);
        extraHeight = Platform.OS === 'ios' ? 45 : 65;
        break;
      case 'send-notification':
        // Title + message text inputs + notification form - increased spacing
        adjustedExtraHeight = screenHeight * (Platform.OS === 'ios' ? 0.12 : 0.14);
        extraHeight = Platform.OS === 'ios' ? 70 : 40;
        break;
      case 'verify':
        // 6-digit verification code input + minimal spacing
        adjustedExtraHeight = screenHeight * (Platform.OS === 'ios' ? 0.07 : 0.09);
        extraHeight = Platform.OS === 'ios' ? 40 : 60;
        break;
    }

    // Account for smaller screens (phones vs tablets)
    if (screenWidth < 768) {
      adjustedExtraHeight *= 1.2; // Increase for smaller screens
    }

    return {
      extraScrollHeight: customExtraHeight || adjustedExtraHeight,
      extraHeight,
      enableAutomaticScroll: true, // Enable for both platforms
      scrollToOverflowEnabled: true,
      enableResetScrollToCoords: true,
      showsVerticalScrollIndicator: false,
      keyboardShouldPersistTaps: 'handled' as const,
      bounces: false,
      enableOnAndroid: true,
      resetScrollToCoords: { x: 0, y: 0 },
      contentInsetAdjustmentBehavior: 'automatic' as const,
      keyboardOpeningTime: 200,
    };
  }, [screenType, customExtraHeight, screenHeight, screenWidth]);

  // Keyboard event listeners are now handled by enableResetScrollToCoords

  return config;
};

export default useKeyboardAwareConfig;
