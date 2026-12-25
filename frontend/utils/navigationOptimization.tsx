import React, { useRef, useEffect } from 'react';
import { InteractionManager } from 'react-native';

/**
 * Hook to defer heavy operations until after navigation is complete
 */
export const useNavigationReady = (callback: () => void, deps: any[] = []) => {
  const hasRun = useRef(false);
  
  useEffect(() => {
    if (!hasRun.current) {
      const task = InteractionManager.runAfterInteractions(() => {
        callback();
        hasRun.current = true;
      });
      
      return () => {
        task.cancel();
      };
    }
  }, deps);
};

/**
 * HOC to wrap screens with performance optimizations
 */
export const withNavigationOptimization = <P extends object>(Component: React.ComponentType<P>) => {
  const OptimizedComponent = React.memo<P>((props: P) => {
    const [isReady, setIsReady] = React.useState(false);
    
    useEffect(() => {
      const task = InteractionManager.runAfterInteractions(() => {
        setIsReady(true);
      });
      
      return () => task.cancel();
    }, []);
    
    if (!isReady) {
      return null; // Or return a loading skeleton
    }
    
    return <Component {...props} />;
  });
  
  OptimizedComponent.displayName = `withNavigationOptimization(${Component.displayName || Component.name})`;
  
  return OptimizedComponent;
};

/**
 * Debounced navigation function to prevent rapid taps
 */
export const createDebouncedNavigator = () => {
  let lastNavigation = 0;
  const debounceTime = 300; // 300ms debounce
  
  return (navigationFn: () => void) => {
    const now = Date.now();
    if (now - lastNavigation > debounceTime) {
      lastNavigation = now;
      navigationFn();
    }
  };
};

/**
 * Performance monitoring for navigation
 */
export const navigationPerformanceMonitor = {
  startTime: 0,
  
  start() {
    this.startTime = performance.now();
  },
  
  end(screenName: string) {
    const duration = performance.now() - this.startTime;
    if (__DEV__ && duration > 100) {
      console.warn(`Slow navigation to ${screenName}: ${duration.toFixed(2)}ms`);
    }
  }
};
