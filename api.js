const configuredApiBaseUrl =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.PROD
    ? 'https://the-stocklyser.onrender.com'
    : 'http://localhost:5000');

export const API_BASE_URL = configuredApiBaseUrl.replace(/\/+$/, '');

/**
 * Universal fetch wrapper for API endpoints
 */
export const fetchApi = async (endpoint, options = {}) => {
  const url = endpoint.startsWith('http') 
    ? endpoint 
    : `${API_BASE_URL}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
    
  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error(`API Request failed with status ${response.status}`);
  }
  return response.json();
};