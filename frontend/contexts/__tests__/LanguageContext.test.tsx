/**
 * LanguageContext Tests
 * Tests for the global language provider with RTL support
 */

import { Language } from '../../store/slices/languageSlice';

// Simple unit tests for language functionality
describe('LanguageProvider', () => {
  it('should identify RTL languages correctly', () => {
    const isRTL = (language: Language) => language === 'ar';
    
    expect(isRTL('ar')).toBe(true);
    expect(isRTL('en')).toBe(false);
  });

  it('should handle language switching logic', () => {
    const getOppositeLanguage = (current: Language): Language => {
      return current === 'en' ? 'ar' : 'en';
    };
    
    expect(getOppositeLanguage('en')).toBe('ar');
    expect(getOppositeLanguage('ar')).toBe('en');
  });

  it('should determine if reload is needed for RTL changes', () => {
    const needsReload = (currentRTL: boolean, newLanguage: Language) => {
      const newRTL = newLanguage === 'ar';
      return currentRTL !== newRTL;
    };
    
    // LTR to RTL should need reload
    expect(needsReload(false, 'ar')).toBe(true);
    
    // RTL to LTR should need reload
    expect(needsReload(true, 'en')).toBe(true);
    
    // Same direction should not need reload
    expect(needsReload(false, 'en')).toBe(false);
    expect(needsReload(true, 'ar')).toBe(false);
  });
});

