import { apiRequest } from './client';

export const dashboardApi = {
  summary: () => apiRequest('/dashboard/summary'),
};
