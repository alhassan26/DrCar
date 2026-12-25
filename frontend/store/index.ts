import { configureStore } from '@reduxjs/toolkit';
import authSlice from './slices/authSlice';
import carSlice from './slices/carSlice';
import categorySlice from './slices/categorySlice';
import brandSlice from './slices/brandSlice';
import notificationSlice from './slices/notificationSlice';
import themeSlice from './slices/themeSlice';
import adminSlice from './slices/adminSlice';
import carSpecsSlice from './slices/carSpecsSlice';

export const store = configureStore({
  reducer: {
    auth: authSlice,
    cars: carSlice,
    categories: categorySlice,
    brands: brandSlice,
    notifications: notificationSlice,
    theme: themeSlice,
    admin: adminSlice,
    carSpecs: carSpecsSlice,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: ['persist/PERSIST', 'persist/REHYDRATE'],
      },
    }),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
