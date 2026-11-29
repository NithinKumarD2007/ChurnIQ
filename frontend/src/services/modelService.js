import { apiClient } from './api';

export async function getModelInfo() {
  const response = await apiClient.get('/api/model/info');
  return response.data;
}

export async function getModelMetrics() {
  const response = await apiClient.get('/api/model/metrics');
  return response.data;
}

export async function getModelFeatures() {
  const response = await apiClient.get('/api/model/features');
  return response.data;
}
