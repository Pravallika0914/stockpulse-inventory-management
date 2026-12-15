import { apiRequest, buildQueryString } from './client';

export const warehousesApi = {
  list: (params) => apiRequest(`/warehouses${buildQueryString(params)}`),
  get: (id) => apiRequest(`/warehouses/${id}`),
  create: (body) =>
    apiRequest('/warehouses', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) =>
    apiRequest(`/warehouses/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  remove: (id) => apiRequest(`/warehouses/${id}`, { method: 'DELETE' }),
};
