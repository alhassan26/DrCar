import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import NavigationLoadingOverlay from '../components/NavigationLoadingOverlay';

export type InteractionLockType = 'navigation' | 'loading_cars' | 'loading_details';

const waitForNextFrames = (frames: number = 1) =>
  new Promise<void>((resolve) => {
    const rafImpl = typeof globalThis?.requestAnimationFrame === 'function'
      ? globalThis.requestAnimationFrame.bind(globalThis)
      : (cb: FrameRequestCallback) => setTimeout(() => cb(Date.now()), 16);

    const step = (remaining: number) => {
      rafImpl(() => {
        if (remaining <= 1) {
          resolve();
        } else {
          step(remaining - 1);
        }
      });
    };

    step(Math.max(1, frames));
  });

export const waitForInteractionOverlay = (frames?: number) => waitForNextFrames(frames ?? 2);

interface LockOptions {
  message?: string;
  type?: InteractionLockType;
}

type UnlockFn = () => void;

interface InteractionLockContextValue {
  lock: (options?: LockOptions) => UnlockFn | null;
  withLock: <T>(task: () => Promise<T> | T, options?: LockOptions) => Promise<T>;
  isLocked: boolean;
}

const InteractionLockContext = createContext<InteractionLockContextValue | undefined>(undefined);

interface InteractionLockProviderProps {
  children: React.ReactNode;
}

export const InteractionLockProvider: React.FC<InteractionLockProviderProps> = ({ children }) => {
  const [lockState, setLockState] = useState<{ id: number; options?: LockOptions } | null>(null);
  const lockRef = useRef<{ id: number; options?: LockOptions } | null>(null);

  const lock = useCallback((options?: LockOptions) => {
    if (lockRef.current) {
      return null;
    }
    const id = Date.now() + Math.random();
    lockRef.current = { id, options };
    setLockState({ id, options });

    let released = false;
    return () => {
      if (released) return;
      released = true;
      lockRef.current = (current => (current?.id === id ? null : current))(lockRef.current);
      setLockState((current) => (current?.id === id ? null : current));
    };
  }, []);

  const withLock = useCallback<InteractionLockContextValue['withLock']>(
    async (task, options) => {
      const release = lock(options);
      if (!release) {
        return task();
      }
      await waitForInteractionOverlay();
      try {
        return await task();
      } finally {
        release();
      }
    },
    [lock]
  );

  const contextValue = useMemo<InteractionLockContextValue>(
    () => ({
      lock,
      withLock,
      isLocked: Boolean(lockState),
    }),
    [lock, withLock, lockState]
  );

  return (
    <InteractionLockContext.Provider value={contextValue}>
      {children}
      <NavigationLoadingOverlay
        visible={Boolean(lockState)}
        message={lockState?.options?.message}
        type={lockState?.options?.type ?? 'navigation'}
      />
    </InteractionLockContext.Provider>
  );
};

export const useInteractionLock = (): InteractionLockContextValue => {
  const context = useContext(InteractionLockContext);

  if (context === undefined) {
    throw new Error('useInteractionLock must be used within an InteractionLockProvider');
  }

  return context;
};
