const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL || '';

export const API_BASE_URL = configuredApiBaseUrl.replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export const fetchApi = async (endpoint, options = {}) => {
  const url = endpoint.startsWith('http') 
    ? endpoint 
    : `${API_BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
    
  const response = await fetch(url, { ...options, credentials: 'include' });
  if (!response.ok) {
    const payload = response.headers.get('content-type')?.includes('application/json')
      ? await response.json()
      : null;
    throw new ApiError(
      response.status,
      payload?.error || `API request failed with status ${response.status}`,
    );
  }
  if (response.status === 204) return null;
  return response.json();
};