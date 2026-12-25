import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { apiWithCache } from '../../services/api';
import { CACHE_KEYS } from '../../constants/CacheKeys';
import { CacheInvalidation } from '../../services/cache';

export interface CarSpecifications {
  transmissionTypes: string[];
  fuelTypes: string[];
}

interface CarSpecsState {
  specifications: CarSpecifications;
  isLoading: boolean;
  error: string | null;
}

const initialState: CarSpecsState = {
  specifications: {
    transmissionTypes: [], // Start empty to prevent interference with fresh API data
    fuelTypes: [] // Start empty to prevent interference with fresh API data
  },
  isLoading: false,
  error: null,
};

export const fetchCarSpecifications = createAsyncThunk(
  'carSpecs/fetchCarSpecifications',
  async (_, { rejectWithValue }) => {
    try {
      // Use the same apiWithCache approach as add/remove operations but with cache bypassing
      const timestamp = Date.now(); // Cache busting parameter
      const response = await apiWithCache.get(`/car-specs?_t=${timestamp}`, {
        useCache: false,
        cacheTTL: 0,
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        }
      });
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch car specifications');
    }
  }
);

export const addTransmissionType = createAsyncThunk(
  'carSpecs/addTransmissionType',
  async (type: string, { rejectWithValue, dispatch }) => {
    try {
      const response = await apiWithCache.post('/car-specs/transmission-types', { type });
      // Clear all cache layers and force fresh data fetch
      await CacheInvalidation.invalidateAllCarSpecs();
      await dispatch(fetchCarSpecifications());
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to add transmission type');
    }
  }
);

export const addFuelType = createAsyncThunk(
  'carSpecs/addFuelType',
  async (type: string, { rejectWithValue, dispatch }) => {
    try {
      const response = await apiWithCache.post('/car-specs/fuel-types', { type });
      // Clear all cache layers and force fresh data fetch
      await CacheInvalidation.invalidateAllCarSpecs();
      await dispatch(fetchCarSpecifications());
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to add fuel type');
    }
  }
);

export const removeTransmissionType = createAsyncThunk(
  'carSpecs/removeTransmissionType',
  async (type: string, { rejectWithValue, dispatch }) => {
    try {
      const encodedType = encodeURIComponent(type);
      const response = await apiWithCache.delete(`/car-specs/transmission-types/${encodedType}`);
      // Force fresh data fetch after successful removal
      await dispatch(fetchCarSpecifications());
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to remove transmission type');
    }
  }
);

export const removeFuelType = createAsyncThunk(
  'carSpecs/removeFuelType',
  async (type: string, { rejectWithValue, dispatch }) => {
    try {
      const encodedType = encodeURIComponent(type);
      const response = await apiWithCache.delete(`/car-specs/fuel-types/${encodedType}`);
      // Force fresh data fetch after successful removal
      await dispatch(fetchCarSpecifications());
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to remove fuel type');
    }
  }
);

const carSpecsSlice = createSlice({
  name: 'carSpecs',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch Car Specifications
      .addCase(fetchCarSpecifications.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchCarSpecifications.fulfilled, (state, action) => {
        state.isLoading = false;
        state.specifications = action.payload;
      })
      .addCase(fetchCarSpecifications.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Add Transmission Type
      .addCase(addTransmissionType.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(addTransmissionType.fulfilled, (state, action) => {
        state.isLoading = false;
        state.specifications = action.payload;
      })
      .addCase(addTransmissionType.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Add Fuel Type
      .addCase(addFuelType.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(addFuelType.fulfilled, (state, action) => {
        state.isLoading = false;
        state.specifications = action.payload;
      })
      .addCase(addFuelType.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Remove Transmission Type
      .addCase(removeTransmissionType.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(removeTransmissionType.fulfilled, (state, action) => {
        state.isLoading = false;
        state.specifications = action.payload;
      })
      .addCase(removeTransmissionType.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Remove Fuel Type
      .addCase(removeFuelType.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(removeFuelType.fulfilled, (state, action) => {
        state.isLoading = false;
        state.specifications = action.payload;
      })
      .addCase(removeFuelType.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export const { clearError } = carSpecsSlice.actions;
export default carSpecsSlice.reducer;
