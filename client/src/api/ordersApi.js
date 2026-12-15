import { apiRequest, buildQueryString } from './client';

export const ordersApi = {
  list: (params) => apiRequest(`/orders${buildQueryString(params)}`),
  get: (id) => apiRequest(`/orders/${id}`),
  create: (body) =>
    apiRequest('/orders', { method: 'POST', body: JSON.stringify(body) }),
  updateStatus: (id, body) =>
    apiRequest(`/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify(body) }),
  cancel: (id, body) =>
    apiRequest(`/orders/${id}/cancel`, { method: 'POST', body: JSON.stringify(body || {}) }),
};
