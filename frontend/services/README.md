# Enhanced API Client

This directory contains the enhanced API client implementation with robust error handling, retry logic, and authentication management.

## Features

### 🔄 Automatic Retry Logic
- Exponential backoff for failed requests
- Configurable retry attempts and delays
- Smart retry conditions (network errors, timeouts, 5xx errors)
- No retry for client errors (4xx)

### 🛡️ Centralized Error Handling
- Typed error responses with specific error types
- User-friendly error messages
- Comprehensive error logging
- Validation error extraction

### 🔐 Enhanced Authentication
- Automatic JWT token attachment
- Silent token refresh on 401 errors
- Request queuing during token refresh
- Secure logout on refresh failure

### 📊 Request/Response Interceptors
- Request timing and logging
- Unique request ID tracking
- Response time monitoring
- Metadata attachment

## Usage

### Basic API Calls

```typescript
import api from './services/api';

try {
  const response = await api.get('/cars');
  console.log(response.data);
} catch (error) {
  const apiError = error as APIError;
  console.error(apiError.message);
}
```

### Enhanced Retry Configuration

```typescript
import { apiWithRetry } from './services/api';

const criticalApi = apiWithRetry({
  maxRetries: 5,
  baseDelay: 500,
  maxDelay: 5000,
});

const response = await criticalApi.get('/critical-endpoint');
```

### Using the Error Hook

```typescript
import { useApiError } from './hooks/useApiError';

const { handleApiCall } = useApiError({
  showAlert: true,
  customMessages: {
    [APIErrorType.NETWORK_ERROR]: 'Check your connection',
  },
});

const loadData = async () => {
  const data = await handleApiCall(
    () => api.get('/data'),
    'Loading data'
  );
};
```

### Service Layer Pattern

```typescript
import CarService from './services/carService';

// Automatically handles errors and retries
const cars = await CarService.getCars({ featured: true });
```

## Error Types

| Type | Description | Retry | User Action |
|------|-------------|-------|-------------|
| `NETWORK_ERROR` | Connection issues | ✅ | Check connection |
| `TIMEOUT_ERROR` | Request timeout | ✅ | Try again |
| `AUTHENTICATION_ERROR` | Invalid/expired token | ❌ | Login required |
| `AUTHORIZATION_ERROR` | Insufficient permissions | ❌ | Contact admin |
| `VALIDATION_ERROR` | Invalid input data | ❌ | Fix input |
| `NOT_FOUND_ERROR` | Resource not found | ❌ | Check URL/ID |
| `SERVER_ERROR` | 5xx server errors | ✅ | Try again later |
| `UNKNOWN_ERROR` | Unexpected errors | ❌ | Contact support |

## Configuration

### Retry Settings

```typescript
interface RetryConfig {
  maxRetries: number;      // Default: 3
  baseDelay: number;       // Default: 1000ms
  maxDelay: number;        // Default: 10000ms
  retryCondition: (error: AxiosError) => boolean;
}
```

### App Configuration

Update `config/appConfig.ts`:

```typescript
export const APP_CONFIG = {
  API_TIMEOUT: 30000,           // 30 seconds
  API_RETRY_ATTEMPTS: 3,        // Max retry attempts
  API_RETRY_BASE_DELAY: 1000,   // Base delay (1 second)
  API_RETRY_MAX_DELAY: 10000,   // Max delay (10 seconds)
};
```

## Testing

Run the test suite:

```bash
npm test -- --testPathPatterns=api.test.ts
```

The test suite covers:
- Error type creation and classification
- User-friendly message generation
- Utility function behavior
- Error logging functionality

## Best Practices

### 1. Use Service Layer
Prefer service classes over direct API calls:

```typescript
// ✅ Good
const cars = await CarService.getCars();

// ❌ Avoid
const response = await api.get('/cars');
```

### 2. Handle Specific Errors
Handle different error types appropriately:

```typescript
try {
  const data = await apiCall();
} catch (error) {
  const apiError = error as APIError;
  
  switch (apiError.type) {
    case APIErrorType.NOT_FOUND_ERROR:
      showEmptyState();
      break;
    case APIErrorType.NETWORK_ERROR:
      showRetryButton();
      break;
    default:
      showGenericError();
  }
}
```

### 3. Use Error Hook in Components
Leverage the `useApiError` hook for consistent error handling:

```typescript
const { handleApiCall } = useApiError({
  showAlert: true,
  onError: (error) => logError(error),
});
```

### 4. Configure Retries for Critical Operations
Use enhanced retry for important operations:

```typescript
const criticalApi = apiWithRetry({
  maxRetries: 5,
  baseDelay: 500,
});
```

## Files

- `api.ts` - Main API client with interceptors and error handling
- `carService.ts` - Example service implementation
- `../hooks/useApiError.ts` - React hook for error handling
- `../types/api.ts` - TypeScript type definitions
- `__tests__/api.test.ts` - Test suite
- `../examples/apiUsageExample.ts` - Usage examples

## Requirements Addressed

This implementation addresses the following requirements:

- **11.1**: JWT authorization with proper token attachment
- **11.2**: Silent token refresh with fallback to login redirect
- **11.3**: Secure token storage and cleanup on logout

The enhanced API client provides a robust foundation for all network operations in the Car Show application.