import carReducer, {
  applyFilter,
  removeFilter,
  clearAllFilters,
  invalidateCache,
  selectCars,
  selectFilters,
  selectIsFilterActive,
  Car,
  FilterState
} from '../carSlice';

// Mock car data for testing
const mockCars: Car[] = [
  {
    _id: '1',
    name: 'BMW X5',
    price: 50000,
    year: 2023,
    brand: { _id: 'brand1', name: 'BMW' },
    category: { _id: 'cat1', name: 'SUV' },
    featured: true
  },
  {
    _id: '2',
    name: 'Audi A4',
    price: 40000,
    year: 2023,
    brand: { _id: 'brand2', name: 'Audi' },
    category: { _id: 'cat2', name: 'Sedan' },
    featured: false
  },
  {
    _id: '3',
    name: 'BMW 3 Series',
    price: 35000,
    year: 2022,
    brand: { _id: 'brand1', name: 'BMW' },
    category: { _id: 'cat2', name: 'Sedan' },
    featured: false
  }
];

const initialState = {
  cars: [],
  cachedFullInventory: mockCars,
  filteredCars: [],
  featuredCars: [],
  selectedCar: null,
  isLoading: false,
  error: null,
  pagination: { page: 1, pages: 1, total: 0 },
  filters: {
    brandId: null,
    categoryId: null,
    searchQuery: '',
    featured: false,
    isActive: false,
    appliedFilters: [],
  },
  cacheMetadata: {
    lastFullFetch: Date.now(),
    lastFilterOperation: null,
    cacheValid: true,
  },
};

describe('carSlice', () => {
  describe('filter actions', () => {
    it('should apply brand filter correctly', () => {
      const action = applyFilter({
        type: 'brand',
        value: 'brand1',
        label: 'BMW'
      });
      
      const newState = carReducer(initialState, action);
      
      expect(newState.filters.brandId).toBe('brand1');
      expect(newState.filters.isActive).toBe(true);
      expect(newState.filters.appliedFilters).toHaveLength(1);
      expect(newState.filters.appliedFilters[0]).toEqual({
        type: 'brand',
        value: 'brand1',
        label: 'BMW'
      });
      
      // Should filter cars to only BMW cars
      expect(newState.cars).toHaveLength(2);
      expect(newState.cars.every(car => car.brand?.name === 'BMW')).toBe(true);
    });

    it('should apply category filter correctly', () => {
      const action = applyFilter({
        type: 'category',
        value: 'cat2',
        label: 'Sedan'
      });
      
      const newState = carReducer(initialState, action);
      
      expect(newState.filters.categoryId).toBe('cat2');
      expect(newState.filters.isActive).toBe(true);
      
      // Should filter cars to only Sedan cars
      expect(newState.cars).toHaveLength(2);
      expect(newState.cars.every(car => car.category?.name === 'Sedan')).toBe(true);
    });

    it('should apply search filter correctly', () => {
      const action = applyFilter({
        type: 'search',
        value: 'BMW',
        label: 'BMW'
      });
      
      const newState = carReducer(initialState, action);
      
      expect(newState.filters.searchQuery).toBe('BMW');
      expect(newState.filters.isActive).toBe(true);
      
      // Should filter cars containing 'BMW' in name or brand
      expect(newState.cars).toHaveLength(2);
    });

    it('should apply featured filter correctly', () => {
      const action = applyFilter({
        type: 'featured',
        value: 'true',
        label: 'Featured'
      });
      
      const newState = carReducer(initialState, action);
      
      expect(newState.filters.featured).toBe(true);
      expect(newState.filters.isActive).toBe(true);
      
      // Should filter cars to only featured cars
      expect(newState.cars).toHaveLength(1);
      expect(newState.cars[0].featured).toBe(true);
    });

    it('should remove filter correctly', () => {
      // First apply a filter
      const stateWithFilter = carReducer(initialState, applyFilter({
        type: 'brand',
        value: 'brand1',
        label: 'BMW'
      }));
      
      // Then remove it
      const action = removeFilter({ type: 'brand' });
      const newState = carReducer(stateWithFilter, action);
      
      expect(newState.filters.brandId).toBe(null);
      expect(newState.filters.isActive).toBe(false);
      expect(newState.filters.appliedFilters).toHaveLength(0);
      
      // Should restore full inventory
      expect(newState.cars).toHaveLength(3);
    });

    it('should clear all filters correctly', () => {
      // Apply multiple filters
      let state = carReducer(initialState, applyFilter({
        type: 'brand',
        value: 'brand1',
        label: 'BMW'
      }));
      
      state = carReducer(state, applyFilter({
        type: 'category',
        value: 'cat2',
        label: 'Sedan'
      }));
      
      // Clear all filters
      const newState = carReducer(state, clearAllFilters());
      
      expect(newState.filters.brandId).toBe(null);
      expect(newState.filters.categoryId).toBe(null);
      expect(newState.filters.searchQuery).toBe('');
      expect(newState.filters.featured).toBe(false);
      expect(newState.filters.isActive).toBe(false);
      expect(newState.filters.appliedFilters).toHaveLength(0);
      
      // Should restore full inventory
      expect(newState.cars).toHaveLength(3);
    });

    it('should invalidate cache correctly', () => {
      const action = invalidateCache({ keys: ['cars'] });
      const newState = carReducer(initialState, action);
      
      expect(newState.cachedFullInventory).toHaveLength(0);
      expect(newState.cars).toHaveLength(0);
      expect(newState.cacheMetadata.cacheValid).toBe(false);
      expect(newState.cacheMetadata.lastFullFetch).toBe(null);
    });
  });

  describe('selectors', () => {
    const mockRootState = { cars: initialState };

    it('should select cars correctly', () => {
      expect(selectCars(mockRootState)).toEqual(initialState.cars);
    });

    it('should select filters correctly', () => {
      expect(selectFilters(mockRootState)).toEqual(initialState.filters);
    });

    it('should select filter active state correctly', () => {
      expect(selectIsFilterActive(mockRootState)).toBe(false);
    });
  });
});