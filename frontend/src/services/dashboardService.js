import { apiClient } from './api';

export async function getDashboardSummary(params = {}) {
  const response = await apiClient.get('/api/dashboard/summary', { params });
  return response.data;
}

export async function getChurnDistribution(params = {}) {
  const response = await apiClient.get('/api/dashboard/churn-distribution', { params });
  return response.data;
}

export async function getRiskDistribution(params = {}) {
  const response = await apiClient.get('/api/dashboard/risk-distribution', { params });
  return response.data;
}
