import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import safeSecureStore from '../../utils/safeSecureStore';

const SecureStore = safeSecureStore;

export type Theme = 'light' | 'dark' | 'system';

interface ThemeState {
  theme: Theme;
  isLoading: boolean;
}

const initialState: ThemeState = {
  theme: 'dark',
  isLoading: false,
};

export const loadTheme = createAsyncThunk(
  'theme/loadTheme',
  async (_, { rejectWithValue }) => {
    try {
      const savedTheme = await SecureStore.getItemAsync('theme');
      const validThemes: Theme[] = ['light', 'dark', 'system'];
      const theme = savedTheme as Theme;
      
      // Validate the saved theme
      if (theme && validThemes.includes(theme)) {
        return theme;
      }
      
      // Return default theme if invalid or not found
      return 'dark';
    } catch (error: any) {
      console.error('Error loading theme from SecureStore:', error);
      return rejectWithValue(error.message || 'Failed to load theme');
    }
  }
);

export const setTheme = createAsyncThunk(
  'theme/setTheme',
  async (theme: Theme, { rejectWithValue }) => {
    try {
      const validThemes: Theme[] = ['light', 'dark', 'system'];
      
      // Validate theme before saving
      if (!validThemes.includes(theme)) {
        throw new Error(`Invalid theme: ${theme}`);
      }
      
      await SecureStore.setItemAsync('theme', theme);
      return theme;
    } catch (error: any) {
      console.error('Error saving theme to SecureStore:', error);
      return rejectWithValue(error.message || 'Failed to save theme');
    }
  }
);

const themeSlice = createSlice({
  name: 'theme',
  initialState,
  reducers: {
    // Immediate theme update for instant UI response
    setThemeImmediate: (state, action) => {
      state.theme = action.payload;
      state.isLoading = false;
    },
    cycleTheme: (state) => {
      if (state.theme === 'light') {
        state.theme = 'dark';
      } else if (state.theme === 'dark') {
        state.theme = 'system';
      } else {
        state.theme = 'light';
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loadTheme.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(loadTheme.fulfilled, (state, action) => {
        state.isLoading = false;
        state.theme = action.payload;
      })
      .addCase(loadTheme.rejected, (state, action) => {
        state.isLoading = false;
        console.error('Failed to load theme:', action.payload);
        // Keep current theme on error
      })
      .addCase(setTheme.pending, (state) => {
        console.log('Theme change pending...');
        // Don't set loading to true for theme changes to prevent navigation disruption
        // state.isLoading = true;
      })
      .addCase(setTheme.fulfilled, (state, action) => {
        console.log('Theme change successful:', action.payload);
        state.isLoading = false;
        state.theme = action.payload;
      })
      .addCase(setTheme.rejected, (state, action) => {
        console.error('Theme change failed:', action.payload);
        state.isLoading = false;
        // Keep current theme on error
      });
  },
});

export const { cycleTheme, setThemeImmediate } = themeSlice.actions;
export default themeSlice.reducer;
