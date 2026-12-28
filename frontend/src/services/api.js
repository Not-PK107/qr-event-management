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
  verifyAdminPasskey: (data) => api.post('/auth/verify-admin-passkey', data),
  getMe: () => api.get('/auth/me'),
  updateMe: (data) => api.patch('/auth/me', data),
  listUsers: (params) => api.get('/auth/users', { params }),
  updateUser: (id, data) => api.patch(`/auth/users/${id}`, data)
};

export const eventsApi = {
  list: (params) => api.get('/events', { params }),
  get: (id) => api.get(`/events/${id}`),
  create: (data) => api.post('/events', data),
  update: (id, data) => api.patch(`/events/${id}`, data),
  uploadPoster: (id, file) => {
    const formData = new FormData();
    formData.append('poster', file);
    return api.post(`/events/${id}/poster`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  getPosterUrl: (id) => `${appConfig.apiBaseUrl}/events/${id}/poster`
};

export const registrationsApi = {
  register: (eventId) => api.post('/registrations', { event_id: eventId }),
  getMy: (params) => api.get('/registrations/me', { params }),
  getByEvent: (eventId, params) => api.get(`/registrations/event/${eventId}`, { params }),
  cancel: (id) => api.patch(`/registrations/${id}/cancel`)
};

export const ticketsApi = {
  getMy: (params) => api.get('/tickets/me', { params }),
  getQr: (id) => api.post(`/tickets/${id}/qr`),
  revoke: (id) => api.patch(`/tickets/${id}/revoke`)
};

export const staffApi = {
  assign: (data) => api.post('/staff/assign', data),
  remove: (assignmentId) => api.delete(`/staff/assign/${assignmentId}`),
  listEventStaff: (eventId) => api.get(`/staff/event/${eventId}`),
  getMyAssignedEvents: () => api.get('/staff/my-events'),
  checkIn: (data) => api.post('/staff/checkin', data)
};

export default api;
