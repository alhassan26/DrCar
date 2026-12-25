import { useLanguage } from '../contexts/LanguageContext';

export const useI18n = () => {
  const { language, t, isRTL, changeLanguage, availableLanguages } = useLanguage();

  return {
    t,
    locale: language,
    isRTL,
    languages: availableLanguages,
    changeLanguage,
  };
};
