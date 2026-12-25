import { useEffect, useState } from 'react';

/**
 * Simple network status using fetch timeout
 */
export const useNetworkStatus = () => {
  const [isOnline, setIsOnline] = useState<boolean>(true);

  useEffect(() => {
    const checkConnection = async () => {
      try {
        const isConnected = await checkNetworkConnectivity();
        setIsOnline(isConnected);
      } catch (error) {
        setIsOnline(false);
      }
    };

    checkConnection();
    
    // Check every 30 seconds
    const interval = setInterval(checkConnection, 30000);
    return () => clearInterval(interval);
  }, []);

  return { isOnline };
};

/**
 * Check if device is currently online using a simple fetch test
 */
export const checkNetworkConnectivity = async (): Promise<boolean> => {
  try {
    // Test with a lightweight request
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout

    const response = await fetch('https://www.google.com/favicon.ico', {
      method: 'HEAD',
      signal: controller.signal,
      cache: 'no-cache'
    });

    clearTimeout(timeoutId);
    return response.ok;
  } catch (error) {
    return false;
  }
};
