import { apiClient } from './api';

export async function listCustomers(params = {}) {
  const response = await apiClient.get('/api/customers', { params });
  return response.data;
}

export async function getCustomerDetails(customerId) {
  const response = await apiClient.get(`/api/customers/${encodeURIComponent(customerId)}`);
  return response.data;
}

export async function getCustomerPredictions(customerId) {
  const response = await apiClient.get(
    `/api/customers/${encodeURIComponent(customerId)}/predictions`
  );
  return response.data;
}
