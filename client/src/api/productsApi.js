import { apiRequest, buildQueryString } from './client';

export const productsApi = {
  list: (params) => apiRequest(`/products${buildQueryString(params)}`),
  get: (id) => apiRequest(`/products/${id}`),
  create: (body) =>
    apiRequest('/products', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) =>
    apiRequest(`/products/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  remove: (id) => apiRequest(`/products/${id}`, { method: 'DELETE' }),
};
