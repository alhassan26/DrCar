import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { apiWithCache } from '../../services/api';
import { CacheInvalidation } from '../../services/cache';

export interface Brand {
  _id: string;
  name: string;
  logo: string;
  description?: string;
}

interface BrandState {
  brands: Brand[];
  isLoading: boolean;
  error: string | null;
  cacheMetadata: {
    lastFetch: number | null;
    cacheValid: boolean;
  };
}

const initialState: BrandState = {
  brands: [],
  isLoading: false,
  error: null,
  cacheMetadata: {
    lastFetch: null,
    cacheValid: false,
  },
};

export const fetchBrands = createAsyncThunk(
  'brands/fetchBrands',
  async (options: { forceRefresh?: boolean } = {}, { rejectWithValue }) => {
    try {
      // If forceRefresh is true, skip cache entirely
      const response = await apiWithCache.get('/brands', {
        useCache: !options.forceRefresh,
        cacheTTL: 15 * 60 * 1000, // 15 minutes - brands change infrequently
        params: options.forceRefresh ? { _ts: Date.now() } : undefined,
      });
      // Only log if no brands returned for debugging
      if (__DEV__ && !response.data?.data?.length) {
        console.warn('No brands returned from API');
      }
      // Backend returns wrapped structure: {count, data: [...], success}
      return response.data.data || [];
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch brands');
    }
  }
);

export const createBrand = createAsyncThunk(
  'brands/createBrand',
  async (brandData: FormData, { rejectWithValue }) => {
    try {
      const response = await apiWithCache.post('/brands', brandData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to create brand');
    }
  }
);

export const updateBrand = createAsyncThunk(
  'brands/updateBrand',
  async ({ id, brandData }: { id: string; brandData: FormData }, { rejectWithValue }) => {
    try {
      const response = await apiWithCache.put(`/brands/${id}`, brandData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update brand');
    }
  }
);

export const deleteBrand = createAsyncThunk(
  'brands/deleteBrand',
  async (id: string, { rejectWithValue }) => {
    try {
      await apiWithCache.delete(`/brands/${id}`);
      return id;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to delete brand');
    }
  }
);

const brandSlice = createSlice({
  name: 'brands',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch Brands
      .addCase(fetchBrands.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchBrands.fulfilled, (state, action) => {
        state.isLoading = false;
        state.brands = action.payload;
      })
      .addCase(fetchBrands.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Create Brand
      .addCase(createBrand.fulfilled, (state, action) => {
        state.brands.push(action.payload);
        
        // Invalidate brand cache to ensure fresh data on next fetch
        CacheInvalidation.invalidateAllBrands().catch(error => 
          console.warn('Failed to invalidate brand cache after creation:', error)
        );
      })
      // Update Brand
      .addCase(updateBrand.fulfilled, (state, action) => {
        const index = state.brands.findIndex(brand => brand._id === action.payload._id);
        if (index !== -1) {
          state.brands[index] = action.payload;
        }
      })
      // Delete Brand
      .addCase(deleteBrand.fulfilled, (state, action) => {
        state.brands = state.brands.filter(brand => brand._id !== action.payload);
      });
  },
});

export const { clearError } = brandSlice.actions;
export default brandSlice.reducer;
