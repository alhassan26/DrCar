import AsyncStorage from '@react-native-async-storage/async-storage';

const CACHED_CARS_KEY = 'cached_cars';
const CACHE_EXPIRY_HOURS = 24; // Cache expires after 24 hours

interface CachedCar {
  id: string;
  data: any;
  timestamp: number;
  expiresAt: number;
}

/**
 * Cache car data for offline access
 */
export const cacheCarData = async (carId: string, carData: any): Promise<void> => {
  try {
    const existingCache = await getCachedCars();
    const timestamp = Date.now();
    const expiresAt = timestamp + (CACHE_EXPIRY_HOURS * 60 * 60 * 1000);

    const cachedCar: CachedCar = {
      id: carId,
      data: carData,
      timestamp,
      expiresAt
    };

    existingCache[carId] = cachedCar;
    await AsyncStorage.setItem(CACHED_CARS_KEY, JSON.stringify(existingCache));
  } catch (error) {
    console.warn('Failed to cache car data:', error);
  }
};

/**
 * Get cached car data
 */
export const getCachedCarData = async (carId: string): Promise<any | null> => {
  try {
    const cachedCars = await getCachedCars();
    const cachedCar = cachedCars[carId];

    if (!cachedCar) return null;

    // Do not auto-delete expired entries; keep until user clears cache explicitly
    return cachedCar.data;
  } catch (error) {
    console.warn('Failed to get cached car data:', error);
    return null;
  }
};

/**
 * Check if car data is cached and valid
 */
export const isCarCached = async (carId: string): Promise<boolean> => {
  try {
    const cachedData = await getCachedCarData(carId);
    return cachedData !== null;
  } catch (error) {
    console.warn('Failed to check if car is cached:', error);
    return false;
  }
};

/**
 * Get all cached cars
 */
export const getCachedCars = async (): Promise<{ [key: string]: CachedCar }> => {
  try {
    const cachedData = await AsyncStorage.getItem(CACHED_CARS_KEY);
    return cachedData ? JSON.parse(cachedData) : {};
  } catch (error) {
    console.warn('Failed to get cached cars:', error);
    return {};
  }
};

/**
 * Remove specific cached car
 */
export const removeCachedCar = async (carId: string): Promise<void> => {
  try {
    const cachedCars = await getCachedCars();
    delete cachedCars[carId];
    await AsyncStorage.setItem(CACHED_CARS_KEY, JSON.stringify(cachedCars));
  } catch (error) {
    console.warn('Failed to remove cached car:', error);
  }
};

/**
 * Clear all cached cars
 */
export const clearAllCachedCars = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(CACHED_CARS_KEY);
  } catch (error) {
    console.warn('Failed to clear cached cars:', error);
  }
};

/**
 * Get list of cached car IDs
 */
export const getCachedCarIds = async (): Promise<string[]> => {
  try {
    const cachedCars = await getCachedCars();
    return Object.keys(cachedCars);
  } catch (error) {
    console.warn('Failed to get cached car IDs:', error);
    return [];
  }
};
