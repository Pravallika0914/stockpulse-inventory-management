import { apiRequest, buildQueryString } from './client';

export const inventoryApi = {
  list: (params) => apiRequest(`/inventory${buildQueryString(params)}`),
  movements: (params) => apiRequest(`/inventory/movements${buildQueryString(params)}`),
  adjust: (body) =>
    apiRequest('/inventory/adjust', { method: 'POST', body: JSON.stringify(body) }),
  transfer: (body) =>
    apiRequest('/inventory/transfer', { method: 'POST', body: JSON.stringify(body) }),
};
