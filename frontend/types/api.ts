// API response types
export interface APIResponse<T = any> {
  success: boolean;
  data: T;
  message?: string;
  pagination?: PaginationInfo;
}

export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

// Error types
export interface ValidationError {
  field: string;
  message: string;
  value?: any;
}

export interface APIErrorResponse {
  success: false;
  message: string;
  errors?: ValidationError[];
  details?: Record<string, string[]>;
  statusCode?: number;
}

// Request configuration extensions
declare module 'axios' {
  interface AxiosRequestConfig {
    _retry?: boolean;
    _retryCount?: number;
    _retryConfig?: {
      maxRetries: number;
      baseDelay: number;
      maxDelay: number;
      retryCondition: (error: any) => boolean;
    };
    metadata?: {
      startTime: number;
    };
  }
}