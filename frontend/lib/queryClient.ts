import { QueryClient } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Use AsyncStorage as fallback for persistence
const storage = {
  setItem: async (key: string, value: string) => {
    try {
      await AsyncStorage.setItem(key, value);
    } catch (error) {
      console.warn('Failed to store cache data:', error);
    }
  },
  getItem: async (key: string) => {
    try {
      return await AsyncStorage.getItem(key);
    } catch (error) {
      console.warn('Failed to retrieve cache data:', error);
      return null;
    }
  },
  removeItem: async (key: string) => {
    try {
      await AsyncStorage.removeItem(key);
    } catch (error) {
      console.warn('Failed to remove cache data:', error);
    }
  }
};

// Throttled persistence to avoid excessive IO
let lastPersist = 0;
const PERSIST_THROTTLE_MS = 10000; // 10 seconds

// Query client configuration optimized for car app
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Cache data for 5 minutes by default
      staleTime: 1000 * 60 * 5,
      // Keep in cache for 30 minutes
      gcTime: 1000 * 60 * 30,
      // Retry failed requests
      retry: 2,
      retryDelay: attemptIndex => Math.min(1000 * 2 ** attemptIndex, 30000),
      // Enable background refetch for better UX
      refetchOnWindowFocus: false,
      refetchOnMount: true,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: 1,
    },
  },
});

// Persist hot queries to AsyncStorage in background
const persistQuerySnapshot = async () => {
  const now = Date.now();
  if (now - lastPersist < PERSIST_THROTTLE_MS) return;

  try {
    const cache = queryClient.getQueryCache();
    const hotQueries = cache.getAll()
      .filter(query => {
        // Only persist car-related queries with data
        const key = query.queryKey[0];
        return (key === 'car' || key === 'cars') && query.state.data;
      })
      .slice(0, 20) // Limit to 20 most recent
      .map(query => ({
        queryKey: query.queryKey,
        data: query.state.data,
        dataUpdatedAt: query.state.dataUpdatedAt,
      }));

    await storage.setItem('querySnapshot', JSON.stringify(hotQueries));
    lastPersist = now;
  } catch (error) {
    console.warn('Failed to persist query snapshot:', error);
  }
};

// Hydrate cache from AsyncStorage on startup
export const hydrateQueryCache = async () => {
  try {
    const snapshotJson = await storage.getItem('querySnapshot');
    if (!snapshotJson) return;

    const snapshot = JSON.parse(snapshotJson);
    const now = Date.now();
    
    snapshot.forEach((item: any) => {
      // Only hydrate if data is less than 30 minutes old
      if (now - item.dataUpdatedAt < 1000 * 60 * 30) {
        queryClient.setQueryData(item.queryKey, item.data);
      }
    });
    
    console.log(`Hydrated ${snapshot.length} queries from cache`);
  } catch (error) {
    console.warn('Failed to hydrate query cache:', error);
  }
};

// Subscribe to cache changes for persistence
queryClient.getQueryCache().subscribe(() => {
  persistQuerySnapshot().catch(error => 
    console.warn('Failed to persist query snapshot:', error)
  );
});

// Clear old cache data
export const clearOldCache = async () => {
  await storage.removeItem('querySnapshot');
};
