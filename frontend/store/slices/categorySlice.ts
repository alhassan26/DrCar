import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { apiWithCache } from '../../services/api';
import { CacheInvalidation } from '../../services/cache';

export interface Category {
  _id: string;
  name: string;
  description?: string;
}

interface CategoryState {
  categories: Category[];
  isLoading: boolean;
  error: string | null;
  cacheMetadata: {
    lastFetch: number | null;
    cacheValid: boolean;
  };
}

const initialState: CategoryState = {
  categories: [],
  isLoading: false,
  error: null,
  cacheMetadata: {
    lastFetch: null,
    cacheValid: false,
  },
};

export const fetchCategories = createAsyncThunk(
  'categories/fetchCategories',
  async (options: { forceRefresh?: boolean } = {}, { rejectWithValue }) => {
    try {
      // If forceRefresh is true, skip cache entirely
      const response = await apiWithCache.get('/categories', {
        useCache: !options.forceRefresh,
        cacheTTL: 15 * 60 * 1000 // 15 minutes - categories change infrequently
      });
      // Only log if no categories returned for debugging  
      if (__DEV__ && !response.data?.data?.length) {
        console.warn('No categories returned from API');
      }
      // Backend returns wrapped structure: {count, data: [...], success}
      return response.data.data || [];
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch categories');
    }
  }
);

export const createCategory = createAsyncThunk(
  'categories/createCategory',
  async (categoryData: { name: string; description?: string }, { rejectWithValue }) => {
    try {
      const response = await apiWithCache.post('/categories', categoryData);
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to create category');
    }
  }
);

export const updateCategory = createAsyncThunk(
  'categories/updateCategory',
  async ({ id, categoryData }: { id: string; categoryData: { name: string; description?: string } }, { rejectWithValue }) => {
    try {
      const response = await apiWithCache.put(`/categories/${id}`, categoryData);
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update category');
    }
  }
);

export const deleteCategory = createAsyncThunk(
  'categories/deleteCategory',
  async (id: string, { rejectWithValue }) => {
    try {
      await apiWithCache.delete(`/categories/${id}`);
      return id;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to delete category');
    }
  }
);

const categorySlice = createSlice({
  name: 'categories',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch Categories
      .addCase(fetchCategories.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchCategories.fulfilled, (state, action) => {
        state.isLoading = false;
        state.categories = action.payload;
      })
      .addCase(fetchCategories.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Create Category
      .addCase(createCategory.fulfilled, (state, action) => {
        state.categories.push(action.payload);
        
        // Invalidate category cache to ensure fresh data on next fetch
        CacheInvalidation.invalidateAllCategories().catch(error => 
          console.warn('Failed to invalidate category cache after creation:', error)
        );
      })
      // Update Category
      .addCase(updateCategory.fulfilled, (state, action) => {
        const index = state.categories.findIndex(cat => cat._id === action.payload._id);
        if (index !== -1) {
          state.categories[index] = action.payload;
        }
      })
      // Delete Category
      .addCase(deleteCategory.fulfilled, (state, action) => {
        state.categories = state.categories.filter(cat => cat._id !== action.payload);
      });
  },
});

export const { clearError } = categorySlice.actions;
export default categorySlice.reducer;
