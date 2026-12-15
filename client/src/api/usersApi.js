import { apiRequest, buildQueryString } from './client';

export const usersApi = {
  list: (params) => apiRequest(`/users${buildQueryString(params)}`),
  updateRole: (id, role) =>
    apiRequest(`/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) }),
  updateStatus: (id, isActive) =>
    apiRequest(`/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ isActive }) }),
};
