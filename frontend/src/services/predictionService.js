import { apiClient } from './api';

export async function predictSingleCustomer(payload) {
  const response = await apiClient.post('/api/predict', payload);
  return response.data;
}

export async function predictBulkCsv(file) {
  const formData = new FormData();
  formData.append('file', file);
  const response = await apiClient.post('/api/predict/bulk', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
}

export async function listPredictionHistory(params = {}) {
  const response = await apiClient.get('/api/predictions', { params });
  return response.data;
}

export async function getPredictionDetail(predictionId) {
  const response = await apiClient.get(`/api/predictions/${encodeURIComponent(predictionId)}`);
  return response.data;
}

export async function listBulkUploads(params = {}) {
  const response = await apiClient.get('/api/bulk-uploads', { params });
  return response.data;
}

export async function getBulkUploadResults(uploadId) {
  const response = await apiClient.get(`/api/bulk-uploads/${encodeURIComponent(uploadId)}`);
  return response.data;
}
