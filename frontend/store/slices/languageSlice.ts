import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import safeSecureStore from '../../utils/safeSecureStore';
import { I18nManager } from 'react-native';
import Constants from 'expo-constants';

const SecureStore = safeSecureStore;

export type Language = 'en' | 'ar';

interface LanguageState {
  language: Language;
  isLoading: boolean;
  isRTL: boolean;
  needsReload: boolean;
}

const initialState: LanguageState = {
  language: 'en',
  isLoading: false,
  isRTL: false,
  needsReload: false,
};
export const loadLanguage = createAsyncThunk(
  'language/loadLanguage',
  async (_, { rejectWithValue }) => {
    try {
      const savedLanguage = await SecureStore.getItemAsync('language');
      const language = (savedLanguage as Language) || 'en';
      const isRTL = language === 'ar';
      
      // Check if RTL direction needs to be updated
      const currentRTL = I18nManager.isRTL;
      const appOwnership = (Constants as any)?.appOwnership;
      const isExpoGo = appOwnership === 'expo';
      const needsReload = isExpoGo ? false : (currentRTL !== isRTL);
      
      return { language, isRTL, needsReload };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

export const setLanguage = createAsyncThunk(
  'language/setLanguage',
  async (language: Language, { rejectWithValue }) => {
    try {
      await SecureStore.setItemAsync('language', language);
      const isRTL = language === 'ar';

      // Check if RTL direction needs to be updated
      const currentRTL = I18nManager.isRTL;
      const appOwnership = (Constants as any)?.appOwnership;
      const isExpoGo = appOwnership === 'expo';
      const needsReload = isExpoGo ? false : (currentRTL !== isRTL);

      return { language, isRTL, needsReload };
    } catch (error: any) {
      return rejectWithValue(error.message);
    }
  }
);

const languageSlice = createSlice({
  name: 'language',
  initialState,
  reducers: {
    setLanguageImmediate: (state, action) => {
      state.language = action.payload.language;
      state.isRTL = action.payload.isRTL;
      state.isLoading = false;
    },
    clearReloadFlag: (state) => {
      state.needsReload = false;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadLanguage.fulfilled, (state, action) => {
        state.language = action.payload.language;
        state.isRTL = action.payload.isRTL;
        state.needsReload = action.payload.needsReload;
      })
      .addCase(setLanguage.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(setLanguage.fulfilled, (state, action) => {
        state.isLoading = false;
        state.language = action.payload.language;
        state.isRTL = action.payload.isRTL;
        state.needsReload = action.payload.needsReload;
      })
      .addCase(setLanguage.rejected, (state) => {
        state.isLoading = false;
      });
  },
});

export const { clearReloadFlag, setLanguageImmediate } = languageSlice.actions;

export default languageSlice.reducer;
