import api, { apiWithRetry, APIError } from './api';
import { APIResponse } from '../types/api';

export interface Car {
  _id: string;
  name: string;
  brandId: string;
  categoryId: string;
  price: number;
  year: number;
  specifications: {
    engine: string;
    transmission: string;
    fuelType: string;
    horsepower: number;
    torque: number;
    mileage: number;
    seats: number;
    colorOptions: string[];
  };
  features: string[];
  mainImage: string;
  gallery: string[];
  featured: boolean;
  createdAt: string;
  updatedAt: string;
  brand?: {
    _id: string;
    name: string;
  };
  category?: {
    _id: string;
    name: string;
  };
}

export interface CarFilters {
  brandId?: string;
  categoryId?: string;
  featured?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

export class CarService {
  // Get all cars with optional filters
  static async getCars(filters: CarFilters = {}): Promise<APIResponse<Car[]>> {
    const params = new URLSearchParams();
    
    if (filters.brandId) params.append('brandId', filters.brandId);
    if (filters.categoryId) params.append('categoryId', filters.categoryId);
    if (filters.featured !== undefined) params.append('featured', filters.featured.toString());
    if (filters.search) params.append('search', filters.search);
    if (filters.page) params.append('page', filters.page.toString());
    if (filters.limit) params.append('limit', filters.limit.toString());
    
    const queryString = params.toString();
    const url = `/cars${queryString ? `?${queryString}` : ''}`;
    
    const response = await api.get<APIResponse<Car[]>>(url);
    return response.data;
  }

  // Get featured cars with enhanced retry logic
  static async getFeaturedCars(): Promise<APIResponse<Car[]>> {
    // Use enhanced retry for critical featured content
    const apiWithEnhancedRetry = apiWithRetry({
      maxRetries: 5,
      baseDelay: 500,
      maxDelay: 5000,
    });
    
    const response = await apiWithEnhancedRetry.get<APIResponse<Car[]>>('/cars/featured');
    return response.data;
  }

  // Get single car by ID
  static async getCarById(id: string): Promise<APIResponse<Car>> {
    const response = await api.get<APIResponse<Car>>(`/cars/${id}`);
    return response.data;
  }

  // Create new car (admin only)
  static async createCar(carData: Partial<Car>): Promise<APIResponse<Car>> {
    const response = await api.post<APIResponse<Car>>('/admin/cars', carData);
    return response.data;
  }

  // Update car (admin only)
  static async updateCar(id: string, carData: Partial<Car>): Promise<APIResponse<Car>> {
    const response = await api.put<APIResponse<Car>>(`/admin/cars/${id}`, carData);
    return response.data;
  }

  // Delete car (admin only)
  static async deleteCar(id: string): Promise<APIResponse<void>> {
    const response = await api.delete<APIResponse<void>>(`/admin/cars/${id}`);
    return response.data;
  }

  // Upload car image
  static async uploadCarImage(imageFile: FormData): Promise<APIResponse<{ url: string }>> {
    const response = await api.post<APIResponse<{ url: string }>>('/upload/car-image', imageFile, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 60000, // Extended timeout for file uploads
    });
    return response.data;
  }

  // Example of handling specific API errors
  static async getCarWithErrorHandling(id: string): Promise<Car | null> {
    try {
      const response = await this.getCarById(id);
      return response.data;
    } catch (error) {
      const apiError = error as APIError;
      
      // Handle specific error types
      switch (apiError.type) {
        case 'NOT_FOUND_ERROR':
          console.log('Car not found, returning null');
          return null;
        case 'NETWORK_ERROR':
          console.log('Network error, will retry automatically');
          throw apiError; // Let retry logic handle it
        default:
          console.error('Unexpected error:', apiError.message);
          throw apiError;
      }
    }
  }
}

export default CarService;