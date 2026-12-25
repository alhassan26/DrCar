import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api, { apiWithCache } from '../../services/api';

export const PAGE_SIZE = 8;

// Helper function to apply filters to inventory
const applyFiltersToInventory = (inventory: Car[], filters: FilterState): Car[] => {
  if (!filters.isActive) {
    return inventory;
  }

  const filteredCars = inventory.filter(car => {
    // Brand filter
    if (filters.brandId) {
      const carBrandIdRaw = car.brand?._id
        || (typeof car.brandId === 'object' ? car.brandId?._id : undefined)
        || (typeof car.brandId === 'string' ? car.brandId : undefined)
        || (typeof car.brand === 'string' ? car.brand : undefined);
      const carBrandId = carBrandIdRaw != null ? String(carBrandIdRaw) : null;
      if (!carBrandId || carBrandId !== String(filters.brandId)) return false;
    }

    // Category filter
    if (filters.categoryId) {
      const carCategoryIdRaw = car.category?._id
        || (typeof car.categoryId === 'object' ? car.categoryId?._id : undefined)
        || (typeof car.categoryId === 'string' ? car.categoryId : undefined)
        || (typeof car.category === 'string' ? car.category : undefined);
      const carCategoryId = carCategoryIdRaw != null ? String(carCategoryIdRaw) : null;
      if (!carCategoryId || carCategoryId !== String(filters.categoryId)) return false;
    }

    // Search filter
    if (filters.searchQuery.trim()) {
      const query = filters.searchQuery.toLowerCase();
      const carName = (car.name || car.title || '').toLowerCase();
      const brandName = (car.brand?.name || car.brandId?.name || '').toLowerCase();
      const categoryName = (car.category?.name || car.categoryId?.name || '').toLowerCase();
      const brandPlain = (typeof car.brand === 'string' ? car.brand : '').toLowerCase();
      const categoryPlain = (typeof car.category === 'string' ? car.category : '').toLowerCase();
      const description = (car.description || '').toLowerCase();
      const features = (car.features || []).join(' ').toLowerCase();

      if (!carName.includes(query) && !brandName.includes(query) && 
          !categoryName.includes(query) && !brandPlain.includes(query) &&
          !categoryPlain.includes(query) && !description.includes(query) && 
          !features.includes(query)) {
        return false;
      }
    }
    
    // Price range filter
    if (filters.priceRange) {
      const price = car.price;
      if (price < filters.priceRange.min || price > filters.priceRange.max) {
        return false;
      }
    }
    
    // Year range filter
    if (filters.yearRange && car.year) {
      if (car.year < filters.yearRange.min || car.year > filters.yearRange.max) {
        return false;
      }
    }
    
    // Transmission filter
    if (filters.transmission) {
      const carTransmission = car.specifications?.transmission || car.transmission;
      if (carTransmission !== filters.transmission) return false;
    }
    
    // Fuel type filter
    if (filters.fuelType) {
      const carFuelType = car.specifications?.fuelType;
      if (carFuelType !== filters.fuelType) return false;
    }
    
    // Seats range filter
    if (filters.seatsRange) {
      const carSeats = car.specifications?.seats || car.seats || 4;
      if (carSeats < filters.seatsRange.min || carSeats > filters.seatsRange.max) {
        return false;
      }
    }
    
    // Featured filter
    if (filters.featured) {
      if (!(car.featured || car.isFeatured)) return false;
    }
    
    return true;
  });
  
  return filteredCars;
};

export interface Car {
  _id: string;
  name?: string; // Backend uses 'name'
  title?: string; // Frontend legacy
  updatedAt?: string; // For cache busting
  lastModified?: string; // Alternative timestamp field
  brand?: {
    _id: string;
    name: string;
    logo?: string;
  };
  brandId?: {
    _id: string;
    name: string;
    logo?: string;
  };
  category?: {
    _id: string;
    name: string;
  };
  categoryId?: {
    _id: string;
    name: string;
  };
  price: number;
  year?: number;
  horsepower?: number; // Can be in specifications or root
  transmission?: string; // Can be in specifications or root
  seats?: number; // Can be in specifications or root
  image?: string; // Legacy
  mainImage?: string; // Backend field
  gallery?: string[]; // Backend field
  description?: string;
  featured?: boolean; // Backend uses 'featured'
  isFeatured?: boolean; // Frontend legacy
  images?: Array<{
    url: string;
    publicId: string;
  }>;
  specifications?: {
    engine?: string;
    transmission?: string;
    fuelType?: string;
    horsepower?: number;
    torque?: number;
    mileage?: number;
    seats?: number;
    colorOptions?: string[];
    drivetrain?: string;
    topSpeed?: number;
    acceleration?: string;
    fuelEconomy?: string;
  };
  features?: string[];
}

export interface FilterState {
  brandId: string | null;
  categoryId: string | null;
  searchQuery: string;
  featured: boolean;
  priceRange: { min: number; max: number } | null;
  yearRange: { min: number; max: number } | null;
  transmission: string | null;
  fuelType: string | null;
  seatsRange: { min: number; max: number } | null;
  isActive: boolean;
  appliedFilters: AppliedFilter[];
}

export interface AppliedFilter {
  type: 'brand' | 'category' | 'search' | 'featured' | 'priceRange' | 'yearRange' | 'transmission' | 'fuelType' | 'seatsRange';
  value: string | { min: number; max: number };
  label: string;
}

interface CarState {
  cars: Car[]; // Currently displayed cars (filtered or full)
  cachedFullInventory: Car[]; // Full inventory cache to prevent API calls
  filteredCars: Car[]; // Results of current filter operation
  featuredCars: Car[];
  selectedCar: Car | null;
  isLoading: boolean;
  featuredLoading: boolean;
  error: string | null;
  featuredError: string | null;
  pagination: {
    page: number;
    pages: number;
    total: number;
    pageSize: number;
    loadedPages: number;
  };
  filters: FilterState;
  cacheMetadata: {
    lastFullFetch: number | null;
    lastFilterOperation: number | null;
    cacheValid: boolean;
  };
  lastUnfilteredCars: Car[];
}

const getInventoryForFilters = (state: CarState): Car[] => {
  if (state.cachedFullInventory.length > 0) {
    return state.cachedFullInventory;
  }

  if (state.lastUnfilteredCars.length > 0) {
    return state.lastUnfilteredCars;
  }

  if (!state.filters.isActive && state.cars.length > 0) {
    return state.cars;
  }

  if (state.filteredCars.length > 0) {
    return state.filteredCars;
  }

  return [];
};

const initialState: CarState = {
  cars: [],
  cachedFullInventory: [],
  filteredCars: [],
  featuredCars: [],
  selectedCar: null,
  isLoading: false,
  featuredLoading: false,
  error: null,
  featuredError: null,
  pagination: {
    page: 1,
    pages: 1,
    total: 0,
    pageSize: 8,
    loadedPages: 1,
  },
  filters: {
    brandId: null,
    categoryId: null,
    searchQuery: '',
    featured: false,
    priceRange: null,
    yearRange: null,
    transmission: null,
    fuelType: null,
    seatsRange: null,
    isActive: false,
    appliedFilters: [],
  },
  cacheMetadata: {
    lastFullFetch: null,
    lastFilterOperation: null,
    cacheValid: false,
  },
  lastUnfilteredCars: [],
};

export const fetchCars = createAsyncThunk(
  'cars/fetchCars',
  async (
    params: { page?: number; brand?: string; category?: string; search?: string; featured?: boolean; brandId?: string; categoryId?: string; limit?: number; forceRefresh?: boolean } = {},
    { rejectWithValue }
  ) => {
    try {
      // Set a high limit to get all cars if no limit is specified
      const requestParams: any = {
        ...params,
        limit: params.limit || 1000 // Default to 1000 cars if no limit specified
      };
      if (params.forceRefresh) {
        requestParams._ts = Date.now(); // bust network/proxy caches
      }
      
      const response = await apiWithCache.get('/cars', { 
        params: requestParams,
        useCache: !params.forceRefresh,
        cacheTTL: 5 * 60 * 1000 // 5 minutes
      });
      // Only log in development for debugging
      if (__DEV__ && !response.data?.data?.length) {
        console.warn('No cars returned from API');
      }
      return { 
        ...response.data, 
        isSearch: !!params.search,
        // Ensure we have the data array
        data: response.data.data || response.data
      };
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch cars');
    }
  }
);

export const hydrateFullInventory = createAsyncThunk(
  'cars/hydrateFullInventory',
  async (options: { forceRefresh?: boolean } | undefined, { rejectWithValue }) => {
    try {
      const params: any = {
        limit: 1000,
      };
      if (options?.forceRefresh) {
        params._ts = Date.now();
      }

      const response = await apiWithCache.get('/cars', {
        params,
        useCache: !(options?.forceRefresh),
        cacheTTL: 5 * 60 * 1000,
      });

      const payload = response.data?.data ?? response.data ?? [];
      return Array.isArray(payload) ? payload : [];
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to hydrate cars');
    }
  }
);

export const fetchFeaturedCars = createAsyncThunk(
  'cars/fetchFeaturedCars',
  async (options: { forceRefresh?: boolean } | undefined, { rejectWithValue }) => {
    try {
      const response = await apiWithCache.get('/cars/featured', {
        useCache: !(options && options.forceRefresh),
        cacheTTL: 10 * 60 * 1000, // 10 minutes
        params: (options && options.forceRefresh) ? { _ts: Date.now() } : undefined,
      });
      // Only log errors or empty responses
      if (__DEV__ && !response.data?.data?.length) {
        console.warn('No featured cars returned from API');
      }
      // Backend returns wrapped structure: {count, data: [...], success, fallback}
      return response.data.data || [];
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch featured cars');
    }
  }
);

export const fetchCar = createAsyncThunk(
  'cars/fetchCar',
  async (id: string, { rejectWithValue }) => {
    try {
      const response = await apiWithCache.get(`/cars/${id}`, {
        useCache: true,
        cacheTTL: 15 * 60 * 1000 // 15 minutes
      });
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch car');
    }
  }
);

export const createCar = createAsyncThunk(
  'cars/createCar',
  async (carData: FormData, { rejectWithValue }) => {
    try {
      const response = await apiWithCache.post('/cars', carData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to create car');
    }
  }
);

export const updateCar = createAsyncThunk(
  'cars/updateCar',
  async ({ id, carData }: { id: string; carData: FormData }, { rejectWithValue }) => {
    try {
      const response = await apiWithCache.put(`/cars/${id}`, carData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update car');
    }
  }
);

export const deleteCar = createAsyncThunk(
  'cars/deleteCar',
  async (id: string, { rejectWithValue }) => {
    try {
      await apiWithCache.delete(`/cars/${id}`);
      return id;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to delete car');
    }
  }
);

const carSlice = createSlice({
  name: 'cars',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    clearFeaturedError: (state) => {
      state.featuredError = null;
    },
    clearSelectedCar: (state) => {
      state.selectedCar = null;
    },
    // Filter management actions
    applyFilter: (state, action) => {
      const { type, value, label } = action.payload;
      const wasActive = state.filters.isActive;

      // Update filter state
      switch (type) {
        case 'brand':
          state.filters.brandId = value;
          break;
        case 'category':
          state.filters.categoryId = value;
          break;
        case 'search':
          state.filters.searchQuery = value;
          break;
        case 'featured':
          state.filters.featured = value === 'true';
          break;
        case 'priceRange':
          state.filters.priceRange = value;
          break;
        case 'yearRange':
          state.filters.yearRange = value;
          break;
        case 'transmission':
          state.filters.transmission = value;
          break;
        case 'fuelType':
          state.filters.fuelType = value;
          break;
        case 'seatsRange':
          state.filters.seatsRange = value;
          break;
      }

      // Update applied filters
      const existingFilterIndex = state.filters.appliedFilters.findIndex(f => f.type === type);
      if (existingFilterIndex >= 0) {
        state.filters.appliedFilters[existingFilterIndex] = { type, value, label };
      } else {
        state.filters.appliedFilters.push({ type, value, label });
      }

      state.filters.isActive = state.filters.appliedFilters.length > 0;
      if (!wasActive && state.filters.isActive) {
        if (state.cachedFullInventory.length > 0) {
          state.lastUnfilteredCars = state.cachedFullInventory.slice();
        } else if (state.cars.length > 0) {
          state.lastUnfilteredCars = state.cars.slice();
        } else {
          state.lastUnfilteredCars = [];
        }
      }

      const inventory = getInventoryForFilters(state);
      state.filteredCars = applyFiltersToInventory(inventory, state.filters);
      state.cars = state.filteredCars;
      state.cacheMetadata.lastFilterOperation = Date.now();
    },

    
    applyMultipleFilters: (state, action) => {
      const filters = action.payload; // Array of filter objects
      const wasActive = state.filters.isActive;
      
      // Clear current filters
      state.filters.brandId = null;
      state.filters.categoryId = null;
      state.filters.searchQuery = '';
      state.filters.featured = false;
      state.filters.priceRange = null;
      state.filters.yearRange = null;
      state.filters.transmission = null;
      state.filters.fuelType = null;
      state.filters.seatsRange = null;
      state.filters.appliedFilters = [];
      
      // Apply each filter
      filters.forEach(({ type, value, label }: any) => {
        switch (type) {
          case 'brand':
            state.filters.brandId = value;
            break;
          case 'category':
            state.filters.categoryId = value;
            break;
          case 'search':
            state.filters.searchQuery = value;
            break;
          case 'featured':
            state.filters.featured = value === 'true';
            break;
          case 'priceRange':
            state.filters.priceRange = value;
            break;
          case 'yearRange':
            state.filters.yearRange = value;
            break;
          case 'transmission':
            state.filters.transmission = value;
            break;
          case 'fuelType':
            state.filters.fuelType = value;
            break;
          case 'seatsRange':
            state.filters.seatsRange = value;
            break;
        }
        
        state.filters.appliedFilters.push({ type, value, label });
      });
      
      state.filters.isActive = state.filters.appliedFilters.length > 0;
      if (!wasActive && state.filters.isActive && state.cars.length > 0) {
        state.lastUnfilteredCars = state.cars.slice();
      }
      
      const inventory = getInventoryForFilters(state);
      state.filteredCars = applyFiltersToInventory(inventory, state.filters);
      state.cars = state.filteredCars;
      state.cacheMetadata.lastFilterOperation = Date.now();
    },
    
    removeFilter: (state, action) => {
      const { type } = action.payload;
      
      // Clear specific filter
      switch (type) {
        case 'brand':
          state.filters.brandId = null;
          break;
        case 'category':
          state.filters.categoryId = null;
          break;
        case 'search':
          state.filters.searchQuery = '';
          break;
        case 'featured':
          state.filters.featured = false;
          break;
        case 'priceRange':
          state.filters.priceRange = null;
          break;
        case 'yearRange':
          state.filters.yearRange = null;
          break;
        case 'transmission':
          state.filters.transmission = null;
          break;
        case 'fuelType':
          state.filters.fuelType = null;
          break;
        case 'seatsRange':
          state.filters.seatsRange = null;
          break;
      }
      
      // Remove from applied filters
      state.filters.appliedFilters = state.filters.appliedFilters.filter(f => f.type !== type);
      state.filters.isActive = state.filters.appliedFilters.length > 0;
      
      // Reapply remaining filters or restore full inventory
      if (state.filters.isActive) {
        const inventory = getInventoryForFilters(state);
        state.filteredCars = applyFiltersToInventory(inventory, state.filters);
        state.cars = state.filteredCars;
      } else {
        const inventory = getInventoryForFilters(state);
        const pageSize = state.pagination.pageSize || PAGE_SIZE;
        state.filteredCars = [];
        state.cars = inventory.slice(0, pageSize);
        state.pagination.page = 1;
        state.pagination.total = inventory.length;
        state.pagination.pages = pageSize > 0 ? Math.max(1, Math.ceil(state.pagination.total / pageSize)) : 1;
        state.lastUnfilteredCars = inventory.slice();
      }
      state.cacheMetadata.lastFilterOperation = Date.now();
    },

    clearAllFilters: (state) => {
      // Reset all filters
      state.filters = {
        brandId: null,
        categoryId: null,
        searchQuery: '',
        featured: false,
        priceRange: null,
        yearRange: null,
        transmission: null,
        fuelType: null,
        seatsRange: null,
        isActive: false,
        appliedFilters: [],
      };
      const inventory = getInventoryForFilters(state);
      const pageSize = state.pagination.pageSize || PAGE_SIZE;
      state.filteredCars = [];
      state.cars = inventory.slice(0, pageSize);
      state.pagination.page = 1;
      state.pagination.total = inventory.length;
      state.pagination.pages = pageSize > 0 ? Math.max(1, Math.ceil(state.pagination.total / pageSize)) : 1;
      state.lastUnfilteredCars = inventory.slice();
      state.cacheMetadata.lastFilterOperation = Date.now();
    },

    invalidateCache: (state, action) => {
      const { keys = ['cars', 'featured'] } = action.payload || {};

      if (keys.includes('cars')) {
        state.cachedFullInventory = [];
        state.cars = [];
        state.filteredCars = [];
      }

      if (keys.includes('featured')) {
        state.featuredCars = [];
      }

      state.cacheMetadata.cacheValid = false;
      state.cacheMetadata.lastFullFetch = null;
    },

    refreshCache: (state) => {
      // Mark cache as needing refresh
      state.cacheMetadata.cacheValid = false;
    },
    restoreFromCache: (state) => {
      // Restore cars from cache, respecting current filters
      if (state.filters.isActive) {
        const inventory = getInventoryForFilters(state);
        state.filteredCars = applyFiltersToInventory(inventory, state.filters);
        state.cars = state.filteredCars;
      } else {
        const inventory = getInventoryForFilters(state);
        const pageSize = state.pagination.pageSize || inventory.length;
        const currentPage = Math.max(1, state.pagination.page || 1);
        const visibleCount = pageSize > 0
          ? Math.min(inventory.length, currentPage * pageSize)
          : inventory.length;

        state.cars = inventory.slice(0, visibleCount);
        state.pagination.total = inventory.length;
        state.pagination.pages = pageSize > 0 ? Math.max(1, Math.ceil(state.pagination.total / pageSize)) : 1;
        state.lastUnfilteredCars = inventory.slice();
      }
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch Cars
      .addCase(fetchCars.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchCars.fulfilled, (state, action) => {
        state.isLoading = false;

        const carData = Array.isArray(action.payload.data) ? action.payload.data :
          Array.isArray(action.payload) ? action.payload : [];

        const p = (action.payload && action.payload.pagination) || {};
        const requestedPage = action.meta.arg?.page ?? 1;
        const hasExplicitLimit = typeof action.meta.arg?.limit === 'number';
        const pageSize = hasExplicitLimit
          ? action.meta.arg!.limit as number
          : state.pagination.pageSize || carData.length;
        const currentPage = typeof p.page === 'number' ? p.page : requestedPage;
        const incomingTotal = typeof p.total === 'number' ? p.total : action.payload.total;

        const hasMoreFromPageSize = pageSize > 0 && carData.length === pageSize;
        const previousTotalPages = state.pagination.pages || 1;
        let resolvedTotalPages: number;
        if (typeof p.totalPages === 'number') {
          resolvedTotalPages = p.totalPages;
        } else if (typeof action.payload.pages === 'number') {
          resolvedTotalPages = action.payload.pages;
        } else if (hasMoreFromPageSize) {
          resolvedTotalPages = Math.max(previousTotalPages, currentPage + 1);
        } else {
          resolvedTotalPages = Math.max(previousTotalPages, currentPage);
        }

        const previousTotal = state.pagination.total || 0;
        const computedTotal = Math.max(previousTotal, (currentPage - 1) * (pageSize || previousTotal) + carData.length);
        const total = incomingTotal ?? computedTotal;

        const hasNoFilterArgs = !action.meta.arg.brand && !action.meta.arg.category &&
          !action.meta.arg.brandId && !action.meta.arg.categoryId && !action.meta.arg.search;
        const requestedLimit = typeof action.meta.arg?.limit === 'number' ? action.meta.arg.limit : undefined;
        const isLimitedRequest = typeof requestedLimit === 'number' && requestedLimit < 1000;
        const shouldOverwriteFullCache = !isLimitedRequest || state.cachedFullInventory.length === 0;
        const shouldMergeIntoCache = !isLimitedRequest;

        if (hasNoFilterArgs) {
          if (currentPage > 1) {
            if (shouldMergeIntoCache) {
              const cacheIds = new Set(state.cachedFullInventory.map(c => c._id));
              const mergedCache = [...state.cachedFullInventory];
              carData.forEach((car: any) => {
                if (!cacheIds.has(car._id)) {
                  cacheIds.add(car._id);
                  mergedCache.push(car);
                }
              });
              state.cachedFullInventory = mergedCache;
            }

            if (state.filters.isActive) {
              const inventory = getInventoryForFilters(state);
              state.filteredCars = applyFiltersToInventory(inventory, state.filters);
              state.cars = state.filteredCars;
            } else {
              const displayIds = new Set(state.cars.map(c => c._id));
              const displayAppend = carData.filter((car: any) => !displayIds.has(car._id));
              if (displayAppend.length) {
                state.cars = state.cars.concat(displayAppend);
              }
              state.lastUnfilteredCars = state.cachedFullInventory.length > 0
                ? state.cachedFullInventory.slice()
                : state.cars.slice();
            }
          } else {
            if (shouldOverwriteFullCache) {
              state.cachedFullInventory = carData;
            }
            if (state.filters.isActive) {
              state.filteredCars = applyFiltersToInventory(state.cachedFullInventory, state.filters);
              state.cars = state.filteredCars;
            } else {
              if (hasExplicitLimit) {
                state.cars = carData;
              } else {
                const currentPageFromState = Math.max(1, state.pagination.page || 1);
                const visibleCount = pageSize > 0
                  ? Math.min(carData.length, currentPageFromState * pageSize)
                  : carData.length;
                state.cars = carData.slice(0, visibleCount);
              }
              state.lastUnfilteredCars = state.cachedFullInventory.length > 0
                ? state.cachedFullInventory.slice()
                : state.cars.slice();
            }
            if (shouldOverwriteFullCache) {
              state.cacheMetadata.lastFullFetch = Date.now();
              state.cacheMetadata.cacheValid = true;
            }
          }
        } else {
          state.filteredCars = carData;
          state.cars = carData;
          state.lastUnfilteredCars = carData.slice();
        }

        if (hasExplicitLimit) {
// ...
          const nextLoadedPages = Math.max(state.pagination.loadedPages || 1, currentPage);
          state.pagination = {
            page: carData.length > 0 || currentPage === 1 ? currentPage : Math.max(1, currentPage - 1),
            pages: resolvedTotalPages,
            total,
            pageSize,
            loadedPages: nextLoadedPages,
          };
        } else {
          state.pagination.pages = resolvedTotalPages;
          state.pagination.total = total;
          state.pagination.pageSize = pageSize;
          state.pagination.page = Math.max(1, state.pagination.page || 1);
        }
      })
      .addCase(fetchCars.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      .addCase(hydrateFullInventory.fulfilled, (state, action) => {
        const incoming = Array.isArray(action.payload) ? action.payload : [];
        state.cachedFullInventory = incoming;
        if (state.filters.isActive) {
          state.filteredCars = applyFiltersToInventory(state.cachedFullInventory, state.filters);
          state.cars = state.filteredCars;
        } else {
          state.lastUnfilteredCars = state.cachedFullInventory.slice();
        }
        state.cacheMetadata.lastFullFetch = Date.now();
        state.cacheMetadata.cacheValid = true;
      })
      .addCase(fetchCar.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchCar.fulfilled, (state, action) => {
        state.isLoading = false;
        state.selectedCar = action.payload;

        const cacheIndex = state.cachedFullInventory.findIndex(car => car._id === action.payload._id);
        if (cacheIndex !== -1) {
          state.cachedFullInventory[cacheIndex] = action.payload;

          if (state.filters.isActive) {
            state.filteredCars = applyFiltersToInventory(state.cachedFullInventory, state.filters);
            state.cars = state.filteredCars;
          } else {
            const displayIndex = state.cars.findIndex(car => car._id === action.payload._id);
            if (displayIndex !== -1) {
              state.cars[displayIndex] = action.payload;
            }
          }

          const featuredIndex = state.featuredCars.findIndex(car => car._id === action.payload._id);
          if (featuredIndex !== -1) {
            state.featuredCars[featuredIndex] = action.payload;
          }
        }
      })
      .addCase(fetchCar.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Create Car
      .addCase(createCar.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(createCar.fulfilled, (state, action) => {
        state.isLoading = false;
        
        // Add to cached inventory
        state.cachedFullInventory.unshift(action.payload);
        
        // Update displayed cars based on current filters
        if (state.filters.isActive) {
          state.filteredCars = applyFiltersToInventory(state.cachedFullInventory, state.filters);
          state.cars = state.filteredCars;
        } else {
          state.cars.unshift(action.payload);
        }
        
        // Update featured cars if applicable
        if (action.payload.featured || action.payload.isFeatured) {
          state.featuredCars.unshift(action.payload);
        }
      })
      .addCase(createCar.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Update Car
      .addCase(updateCar.fulfilled, (state, action) => {
        // Update in cached inventory
        const cacheIndex = state.cachedFullInventory.findIndex(car => car._id === action.payload._id);
        if (cacheIndex !== -1) {
          state.cachedFullInventory[cacheIndex] = action.payload;
        }
        
        // Update in current display
        const displayIndex = state.cars.findIndex(car => car._id === action.payload._id);
        if (displayIndex !== -1) {
          state.cars[displayIndex] = action.payload;
        }
        
        // Update in filtered cars if exists
        const filteredIndex = state.filteredCars.findIndex(car => car._id === action.payload._id);
        if (filteredIndex !== -1) {
          state.filteredCars[filteredIndex] = action.payload;
        }
        
        // Update featured cars
        const featuredIndex = state.featuredCars.findIndex(car => car._id === action.payload._id);
        if (action.payload.featured || action.payload.isFeatured) {
          if (featuredIndex !== -1) {
            state.featuredCars[featuredIndex] = action.payload;
          } else {
            state.featuredCars.push(action.payload);
          }
        } else if (featuredIndex !== -1) {
          state.featuredCars.splice(featuredIndex, 1);
        }
        
        // Update selected car
        if (state.selectedCar?._id === action.payload._id) {
          state.selectedCar = action.payload;
        }

      })
      // Fetch Featured Cars
      .addCase(fetchFeaturedCars.pending, (state) => {
        state.featuredLoading = true;
        state.featuredError = null;
      })
      .addCase(fetchFeaturedCars.fulfilled, (state, action) => {
        state.featuredLoading = false;
        // Action.payload is already the processed array from the thunk
        state.featuredCars = Array.isArray(action.payload) ? action.payload : [];
      })
      .addCase(fetchFeaturedCars.rejected, (state, action) => {
        state.featuredLoading = false;
        state.featuredError = action.payload as string;
      })
      // Delete Car
      .addCase(deleteCar.fulfilled, (state, action) => {
        // Remove from all arrays
        state.cachedFullInventory = state.cachedFullInventory.filter(car => car._id !== action.payload);
        state.cars = state.cars.filter(car => car._id !== action.payload);
        state.filteredCars = state.filteredCars.filter(car => car._id !== action.payload);
        state.featuredCars = state.featuredCars.filter(car => car._id !== action.payload);
        
        if (state.selectedCar?._id === action.payload) {
          state.selectedCar = null;
        }
      });
  },
});

export const { 
  clearError, 
  clearFeaturedError,
  clearSelectedCar, 
  applyFilter,
  applyMultipleFilters,
  removeFilter,
  clearAllFilters,
  invalidateCache,
  refreshCache,
  restoreFromCache
} = carSlice.actions;

// Selectors for filtered vs full inventory
export const selectCars = (state: { cars: CarState }) => state.cars.cars;
export const selectCachedFullInventory = (state: { cars: CarState }) => state.cars.cachedFullInventory;
export const selectFilteredCars = (state: { cars: CarState }) => state.cars.filteredCars;
export const selectFeaturedCars = (state: { cars: CarState }) => state.cars.featuredCars;
export const selectSelectedCar = (state: { cars: CarState }) => state.cars.selectedCar;
export const selectIsLoading = (state: { cars: CarState }) => state.cars.isLoading;
export const selectFeaturedLoading = (state: { cars: CarState }) => state.cars.featuredLoading;
export const selectError = (state: { cars: CarState }) => state.cars.error;
export const selectFeaturedError = (state: { cars: CarState }) => state.cars.featuredError;
export const selectPagination = (state: { cars: CarState }) => state.cars.pagination;

// Filter selectors
export const selectFilters = (state: { cars: CarState }) => state.cars.filters;
export const selectAppliedFilters = (state: { cars: CarState }) => state.cars.filters.appliedFilters;
export const selectIsFilterActive = (state: { cars: CarState }) => state.cars.filters.isActive;
export const selectBrandFilter = (state: { cars: CarState }) => state.cars.filters.brandId;
export const selectCategoryFilter = (state: { cars: CarState }) => state.cars.filters.categoryId;
export const selectSearchFilter = (state: { cars: CarState }) => state.cars.filters.searchQuery;
export const selectFeaturedFilter = (state: { cars: CarState }) => state.cars.filters.featured;

// Cache selectors
export const selectCacheMetadata = (state: { cars: CarState }) => state.cars.cacheMetadata;
export const selectIsCacheValid = (state: { cars: CarState }) => state.cars.cacheMetadata.cacheValid;
export const selectLastFullFetch = (state: { cars: CarState }) => state.cars.cacheMetadata.lastFullFetch;
export const selectLastFilterOperation = (state: { cars: CarState }) => state.cars.cacheMetadata.lastFilterOperation;

// Computed selectors
export const selectHasFilters = (state: { cars: CarState }) => state.cars.filters.appliedFilters.length > 0;
export const selectDisplayedCarsCount = (state: { cars: CarState }) => state.cars.cars.length;
export const selectCachedCarsCount = (state: { cars: CarState }) => state.cars.cachedFullInventory.length;

export default carSlice.reducer;
