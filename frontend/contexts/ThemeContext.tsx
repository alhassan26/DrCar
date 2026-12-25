import React, { createContext, useContext, useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useColorScheme } from 'react-native';
import { useSelector, useDispatch } from 'react-redux';
import { RootState, AppDispatch } from '../store';
import { loadTheme, setTheme as setThemeAction, setThemeImmediate } from '../store/slices/themeSlice';
import { Colors } from '../constants/Colors';
import * as SecureStore from 'expo-secure-store';

type ThemeMode = 'light' | 'dark' | 'system';
type ColorScheme = 'light' | 'dark';

interface ThemeContextType {
  theme: ThemeMode;
  colorScheme: ColorScheme;
  colors: typeof Colors.light;
  isDark: boolean;
  setTheme: (theme: ThemeMode) => Promise<boolean>;
  isLoading: boolean;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

// Pre-compute color objects to eliminate runtime overhead
const lightColors = { ...Colors.light, isDark: false };
const darkColors = { ...Colors.dark, isDark: true };

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const dispatch = useDispatch<AppDispatch>();
  const { theme, isLoading } = useSelector((state: RootState) => state.theme);
  const systemColorScheme = useColorScheme();
  const [isInitialized, setIsInitialized] = useState(false);
  const isChangingThemeRef = useRef(false);

  // Load theme on app start
  useEffect(() => {
    const initializeTheme = async () => {
      try {
        if (dispatch) {
          await dispatch(loadTheme()).unwrap();
        }
        setIsInitialized(true);
      } catch (error) {
        console.error('Failed to load theme:', error);
        setIsInitialized(true);
      }
    };
    
    initializeTheme();
  }, [dispatch]);

  // Calculate color scheme directly from Redux state (no local state)
  const colorScheme: ColorScheme = useMemo(() => {
    if (!isInitialized) return 'dark';
    
    if (theme === 'system') {
      return systemColorScheme || 'dark';
    }
    return theme as ColorScheme;
  }, [theme, systemColorScheme, isInitialized]);

  // Enhanced setTheme function with immediate application
  const setTheme = useCallback(async (newTheme: ThemeMode) => {
    if (!dispatch || !isInitialized) {
      console.warn('Theme context not ready');
      return false;
    }

    // Prevent multiple rapid theme changes
    if (isChangingThemeRef.current) {
      return false;
    }

    try {
      isChangingThemeRef.current = true;
      
      // Immediately update Redux state for instant UI response
      dispatch(setThemeImmediate(newTheme));
      
      // Persist to storage in background (non-blocking)
      setTimeout(() => {
        dispatch(setThemeAction(newTheme));
        isChangingThemeRef.current = false;
      }, 50); // Small delay to ensure UI updates complete
      
    } catch (error) {
      console.error('Failed to set theme:', error);
      isChangingThemeRef.current = false;
      return false;
    }
    return true;
  }, [dispatch, isInitialized]);

  const isDark = useMemo(() => colorScheme === 'dark', [colorScheme]);
  
  const colors = useMemo(() => {
    // Use pre-computed objects for maximum performance
    return colorScheme === 'dark' ? darkColors : lightColors;
  }, [colorScheme]);

  const value: ThemeContextType = useMemo(() => ({
    theme: theme || 'dark',
    colorScheme,
    colors,
    isDark,
    setTheme,
    // Only show loading during initial load, not during theme changes
    isLoading: !isInitialized,
  }), [theme, colorScheme, colors, isDark, setTheme, isInitialized]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextType {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
