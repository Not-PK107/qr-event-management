import axios from 'axios';
import { appConfig } from '../config/theme';

const api = axios.create({
  baseURL: appConfig.apiBaseUrl,
  withCredentials: true
});

api.interceptors.response.use(
  (res) => res.data,
  (err) => {
    const message =
      err?.response?.data?.message || err.message || 'An unexpected error occurred';
    const customErr = new Error(message);
    customErr.status = err?.response?.status;
    customErr.code = err?.response?.data?.code;
    return Promise.reject(customErr);
  }
);

export const authApi = {
  login: (data) => api.post('/auth/login', data),
  signup: (data) => api.post('/auth/signup', data),
  logout: () => api.post('/auth/logout'),
  catalystSync: (data) => api.post('/auth/catalyst-sync', data),
  getMe: () => api.get('/auth/me'),
  updateMe: (data) => api.patch('/auth/me', data)
};

export const eventsApi = {
  list: (params) => api.get('/events', { params }),
  get: (id) => api.get(`/events/${id}`)
};

export const registrationsApi = {
  register: (eventId) => api.post('/registrations', { event_id: eventId }),
  getMy: (params) => api.get('/registrations/me', { params }),
  cancel: (id) => api.patch(`/registrations/${id}/cancel`)
};

export const ticketsApi = {
  getMy: (params) => api.get('/tickets/me', { params }),
  getQr: (id) => api.post(`/tickets/${id}/qr`)
};

export default api;
