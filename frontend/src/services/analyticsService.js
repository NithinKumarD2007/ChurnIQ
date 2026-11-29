import { apiClient } from './api';

export async function getChurnAnalytics(params = {}) {
  const response = await apiClient.get('/api/analytics/churn', { params });
  return response.data;
}

export async function getCustomerSegments(params = {}) {
  const response = await apiClient.get('/api/analytics/segments', { params });
  return response.data;
}
