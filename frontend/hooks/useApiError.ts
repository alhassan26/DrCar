import { useCallback } from 'react';
import { CustomAlert } from '../components/CustomAlert';
import { APIError, APIErrorType, APIErrorHandler } from '../services/api';

export interface UseApiErrorOptions {
  showAlert?: boolean;
  customMessages?: Partial<Record<APIErrorType, string>>;
  onError?: (error: APIError) => void;
}

export const useApiError = (options: UseApiErrorOptions = {}) => {
  const { showAlert = true, customMessages = {}, onError } = options;

  const handleError = useCallback((error: APIError, context?: string) => {
    // Log the error
    APIErrorHandler.logError(error, context);

    // Get user-friendly message
    const message = customMessages[error.type] || APIErrorHandler.getUserFriendlyMessage(error);

    // Call custom error handler if provided
    if (onError) {
      onError(error);
    }

    // Show alert if enabled
    if (showAlert) {
      CustomAlert.alert('Error', message, [{ text: 'OK' }]);
    }

    return message;
  }, [showAlert, customMessages, onError]);

  const handleApiCall = useCallback(async <T>(
    apiCall: () => Promise<T>,
    context?: string
  ): Promise<T | null> => {
    try {
      return await apiCall();
    } catch (error) {
      if (error && typeof error === 'object' && 'type' in error) {
        handleError(error as APIError, context);
      } else {
        // Handle non-API errors
        const apiError: APIError = {
          type: APIErrorType.UNKNOWN_ERROR,
          message: 'An unexpected error occurred',
          originalError: error,
        };
        handleError(apiError, context);
      }
      return null;
    }
  }, [handleError]);

  return {
    handleError,
    handleApiCall,
  };
};

// Utility function for handling API errors in async functions
export const withErrorHandling = async <T>(
  apiCall: () => Promise<T>,
  errorHandler?: (error: APIError) => void
): Promise<T | null> => {
  try {
    return await apiCall();
  } catch (error) {
    if (error && typeof error === 'object' && 'type' in error) {
      const apiError = error as APIError;
      APIErrorHandler.logError(apiError);
      if (errorHandler) {
        errorHandler(apiError);
      }
    }
    return null;
  }
};