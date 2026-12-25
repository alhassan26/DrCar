import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { I18nextProvider } from 'react-i18next';
import { I18nManager } from 'react-native';
import * as Localization from 'expo-localization';
import * as SecureStore from 'expo-secure-store';
import i18n, { SupportedLanguage } from '../lib/i18n';

type Language = SupportedLanguage;
type LanguagePreferenceSource = 'device' | 'user';

interface LanguageContextType {
  language: Language;
  isRTL: boolean;
  direction: 'ltr' | 'rtl';
  writingDirection: 'ltr' | 'rtl';
  deviceLanguage: Language;
  deviceDirection: 'ltr' | 'rtl';
  languageSource: LanguagePreferenceSource;
  t: ReturnType<typeof i18n.getFixedT>;
  changeLanguage: (language: Language) => Promise<void>;
  setLanguage: (language: Language) => Promise<void>; // backwards compatibility
  dir: <T>(ltrValue: T, rtlValue?: T) => T;
  flip: () => number;
  availableLanguages: Language[];
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const SUPPORTED_LANGUAGES: Language[] = ['en', 'ar'];
const RTL_LANGUAGES: Language[] = ['ar'];
const LANGUAGE_STORAGE_KEY = 'language';
const LANGUAGE_SOURCE_STORAGE_KEY = 'language_source';

const isSupportedLanguage = (value: string | null | undefined): value is Language =>
  !!value && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);

interface DeviceLanguageSettings {
  language: Language;
  isRTL: boolean;
}

const detectDeviceSettings = (): DeviceLanguageSettings => {
  try {
    const locales = Localization.getLocales?.();
    if (Array.isArray(locales) && locales.length > 0) {
      const primary = locales[0];
      const code = primary.languageCode?.toLowerCase();
      const language: Language = isSupportedLanguage(code) ? (code as Language) : 'en';
      const textDirection = primary.textDirection?.toLowerCase();
      const isRTLFromLocale = textDirection ? textDirection === 'rtl' : undefined;
      const isRTL = isRTLFromLocale ?? RTL_LANGUAGES.includes(language);

      return { language, isRTL };
    }
  } catch (error) {
    console.warn('[language] Failed to detect device language', error);
  }

  return { language: 'en', isRTL: false };
};

const initialDeviceSettings = detectDeviceSettings();

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const deviceSettings = initialDeviceSettings;
  const [language, setLanguageState] = useState<Language>(deviceSettings.language);
  const [languageSource, setLanguageSource] = useState<LanguagePreferenceSource>('device');
  const [isHydrated, setIsHydrated] = useState(false);

  // Disable automatic RTL to prevent conflicts with manual RTL handling
  useEffect(() => {
    // Force LTR at native level - we handle RTL manually through context
    if (I18nManager.isRTL) {
      I18nManager.allowRTL(false);
      I18nManager.forceRTL(false);
    }
  }, []);

  // Hydrate language selection from secure storage once on mount
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const [savedLanguage, savedSource] = await Promise.all([
          SecureStore.getItemAsync(LANGUAGE_STORAGE_KEY),
          SecureStore.getItemAsync(LANGUAGE_SOURCE_STORAGE_KEY),
        ]);

        const normalizedSource: LanguagePreferenceSource = savedSource === 'user' ? 'user' : 'device';

        if (
          normalizedSource === 'user' &&
          isSupportedLanguage(savedLanguage) &&
          savedLanguage !== language
        ) {
          if (isMounted) {
            setLanguageState(savedLanguage);
            setLanguageSource('user');
          }
        } else if (isMounted) {
          setLanguageSource('device');
        }
      } catch (error) {
        console.warn('[language] Failed to read stored language', error);
      } finally {
        if (isMounted) {
          setIsHydrated(true);
        }
      }
    })();

    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep i18next in sync with the selected language
  useEffect(() => {
    i18n.changeLanguage(language).catch((error: unknown) => {
      console.warn('[i18n] Failed to change language', error);
    });
  }, [language]);

  const isRTL = useMemo(() => RTL_LANGUAGES.includes(language), [language]);
  const direction = isRTL ? 'rtl' : 'ltr';


  const persistLanguage = useCallback(async (nextLanguage: Language, source: LanguagePreferenceSource) => {
    try {
      await SecureStore.setItemAsync(LANGUAGE_STORAGE_KEY, nextLanguage);
      await SecureStore.setItemAsync(LANGUAGE_SOURCE_STORAGE_KEY, source);
    } catch (error) {
      console.warn('[language] Failed to persist language', error);
    }
  }, []);

  const changeLanguage = useCallback(async (nextLanguage: Language) => {
    if (nextLanguage === language) {
      return;
    }

    const nextSource: LanguagePreferenceSource =
      nextLanguage === deviceSettings.language ? 'device' : 'user';

    setLanguageState(nextLanguage);
    setLanguageSource(nextSource);
    await persistLanguage(nextLanguage, nextSource);
  }, [deviceSettings.language, language, persistLanguage]);

  const dir = useCallback(<T,>(ltrValue: T, rtlValue?: T) => (isRTL ? (rtlValue ?? ltrValue) : ltrValue), [isRTL]);

  const flip = useCallback(() => (isRTL ? -1 : 1), [isRTL]);

  const t = useMemo(() => i18n.getFixedT(language), [language]);

  const contextValue: LanguageContextType = useMemo(() => ({
    language,
    isRTL,
    direction,
    writingDirection: direction,
    deviceLanguage: deviceSettings.language,
    deviceDirection: deviceSettings.isRTL ? 'rtl' : 'ltr',
    languageSource,
    t,
    changeLanguage,
    setLanguage: changeLanguage,
    dir,
    flip,
    availableLanguages: SUPPORTED_LANGUAGES,
  }), [changeLanguage, deviceSettings.isRTL, deviceSettings.language, dir, direction, flip, isRTL, language, languageSource, t]);

  return (
    <I18nextProvider i18n={i18n}>
      <LanguageContext.Provider value={contextValue}>
        {isHydrated ? children : null}
      </LanguageContext.Provider>
    </I18nextProvider>
  );
}

export function useLanguage(): LanguageContextType {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}
