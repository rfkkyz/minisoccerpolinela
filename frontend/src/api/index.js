/**
 * Centralized API Client Layer - POLISOCCER
 * Single authoritative source for all backend HTTP communications.
 */
import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  withCredentials: true,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
});

function getCookieValue(name) {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

// Request Interceptor: Attach Session ID, CSRF Token, and Bearer Token
api.interceptors.request.use((config) => {
  let sessionId = localStorage.getItem('polisoccer_session_id');
  if (!sessionId) {
    sessionId = 'sess_' + Math.random().toString(36).substring(2, 15);
    localStorage.setItem('polisoccer_session_id', sessionId);
  }
  config.headers['X-Session-Id'] = sessionId;

  const token = localStorage.getItem('polisoccer_token');
  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`;
  }

  const method = String(config.method || 'get').toUpperCase();
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const csrf = getCookieValue('csrf_token');
    if (csrf) {
      config.headers['X-CSRF-Token'] = csrf;
    }
  }

  return config;
}, (error) => Promise.reject(error));

// Response Interceptor: Global 401 handler
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    if (error.response?.status === 401) {
      // Clear token and broadcast logout if session expired
      const isAuthEndpoint = error.config?.url?.includes('/auth/login') || error.config?.url?.includes('/auth/register');
      if (!isAuthEndpoint) {
        localStorage.removeItem('polisoccer_token');
        localStorage.removeItem('polisoccer_user');
        window.dispatchEvent(new CustomEvent('polisoccer_unauthorized'));
      }
    }
    return Promise.reject(error);
  }
);

export const apiClient = {
  // 1. AUTHENTICATION
  auth: {
    sendRegisterOtp: (email) => api.post('/auth/send-register-otp', { email }),
    verifyRegisterOtp: (email, otp) => api.post('/auth/verify-register-otp', { email, otp }),
    register: (formData) => api.post('/auth/register', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
    login: (credentials) => api.post('/auth/login', credentials),
    logout: () => api.post('/auth/logout'),
    me: () => api.get('/auth/me'),
    updateProfile: (data) => api.patch('/auth/profile', data),
    changePassword: (data) => api.patch('/auth/password', data),
    forgotPassword: (data) => api.post('/auth/forgot-password', data),
    verifyForgotPasswordOtp: (data) => api.post('/auth/forgot-password/verify-otp', data),
    resetPassword: (data) => api.post('/auth/reset-password', data)
  },

  // 2. PUBLIC ENDPOINTS
  public: {
    getFields: () => api.get('/public/fields'),
    fields: () => api.get('/public/fields'),
    getAvailability: (fieldId, date) => api.get(`/public/availability?field_id=${fieldId}&date=${date}`),
    availability: (fieldId, date) => api.get(`/public/availability?field_id=${fieldId}&date=${date}`),
    getMonthAvailability: (fieldId, yearOrMonth, month) => {
      const monthParam = month ? `${yearOrMonth}-${String(month).padStart(2, '0')}` : yearOrMonth;
      return api.get(`/public/availability/month?field_id=${fieldId}&month=${monthParam}`);
    },
    monthAvailability: (fieldId, yearOrMonth, month) => {
      const monthParam = month ? `${yearOrMonth}-${String(month).padStart(2, '0')}` : yearOrMonth;
      return api.get(`/public/availability/month?field_id=${fieldId}&month=${monthParam}`);
    },
    getSummary: () => api.get('/public/summary'),
    summary: () => api.get('/public/summary'),
    getNews: (params) => api.get('/public/news', { params: typeof params === 'string' ? { category: params } : params }),
    news: (params) => api.get('/public/news', { params: typeof params === 'string' ? { category: params } : params }),
    getNewsDetail: (id) => api.get(`/public/news/${id}`),
    newsDetail: (id) => api.get(`/public/news/${id}`)
  },

  // 3. BOOKINGS
  bookings: {
    searchCivitas: (q = '', tier = 'mahasiswa') => api.get(`/bookings/search-civitas?q=${encodeURIComponent(q)}&tier=${encodeURIComponent(tier)}`),
    lock: (data) => api.post('/bookings/lock', data),
    extendLock: (data) => api.post('/bookings/lock/extend', data),
    releaseLock: (data) => api.post('/bookings/lock/release', data),
    quote: (data) => api.post('/bookings/quote', data),
    reserve: (formData, idempotencyKey) => api.post('/bookings/reserve', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
        'Idempotency-Key': idempotencyKey || `resv_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
      }
    }),
    uploadPayment: (formData) => api.post('/bookings/upload-payment', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
    checkStatus: (code, whatsapp) => api.get(`/bookings/status?code=${encodeURIComponent(code)}&whatsapp=${encodeURIComponent(whatsapp)}`)
  },

  // 4. USER (ME) DASHBOARD
  user: {
    getSummary: () => api.get('/me/summary'),
    getBookings: (params) => api.get('/me/bookings', { params }),
    getBookingDetail: (id) => api.get(`/me/bookings/${id}`),
    cancelBooking: (id, reason) => api.patch(`/me/bookings/${id}/cancel`, { reason }),
    getNotifications: () => api.get('/me/notifications')
  },

  // 5. ADMIN CONSOLE
  admin: {
    getSummary: () => api.get('/admin/summary'),
    getBookings: (params) => api.get('/admin/bookings', { params }),
    getBookingDetail: (id) => api.get(`/admin/bookings/${id}`),
    scanBooking: (code) => api.get(`/admin/bookings/scan/${encodeURIComponent(code)}`),
    settleOrCheckIn: (data) => api.post('/admin/bookings/check-in', data),
    confirmDp: (id) => api.patch(`/admin/bookings/${id}/confirm-dp`),
    confirmPayment: (id) => api.patch(`/admin/bookings/${id}/confirm-payment`),
    rejectProof: (id, data) => api.patch(`/admin/bookings/${id}/reject-proof`, data),
    verifyIdentity: (id, data) => api.patch(`/admin/bookings/${id}/verify-identity`, data),
    changeToUmum: (id, data) => api.patch(`/admin/bookings/${id}/change-to-umum`, typeof data === 'string' ? { reason: data } : data),
    downgradeToUmum: (id, data) => api.patch(`/admin/bookings/${id}/change-to-umum`, typeof data === 'string' ? { reason: data } : data),
    rescheduleBooking: (id, data) => api.patch(`/admin/bookings/${id}/reschedule`, data),
    cancelBooking: (id, reason) => api.patch(`/admin/bookings/${id}/cancel`, { reason }),
    manualBooking: (data) => api.post('/admin/bookings/manual', data),
    getSchedule: (fieldId, date) => api.get(`/admin/schedule?field_id=${fieldId}${date ? `&date=${encodeURIComponent(date)}` : ''}`),
    getAvailability: (fieldId, date) => api.get(`/admin/availability?field_id=${fieldId}&date=${encodeURIComponent(date)}`),
    getBlockedSlots: (fieldId, date) => api.get(`/admin/schedule?field_id=${fieldId}${date ? `&date=${encodeURIComponent(date)}` : ''}`).then(res => ({ data: res.data?.blocked_slots || [] })),
    blockSlot: (data) => api.post('/admin/blocked-slots', data),
    unblockSlot: (id) => api.delete(`/admin/blocked-slots/${id}`),
    getUsers: (params) => api.get('/admin/users', { params }),
    verifyUserIdentity: (id, data) => api.patch(`/admin/users/${id}/identity`, data),
    resetUserPassword: (id, data) => api.post(`/admin/users/${id}/reset-password`, data),
    getNews: () => api.get('/admin/news'),
    createNews: (formData) => api.post('/admin/news', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
    updateNews: (id, formData) => api.put(`/admin/news/${id}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
    deleteNews: (id) => api.delete(`/admin/news/${id}`),
    getFields: () => api.get('/public/fields'),
    updateFieldTariff: (id, data) => api.patch(`/admin/fields/${id}`, data),
    uploadFieldQris: (id, formData) => api.post(`/admin/fields/${id}/qris`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
    getFileUrl: (type, filename) => `${import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}/admin/files/${type}/${filename}`
  },

  // 6. SUPERADMIN CONSOLE
  superadmin: {
    getSummary: () => api.get('/superadmin/summary'),
    getAdmins: () => api.get('/superadmin/admins'),
    createAdmin: (data) => api.post('/superadmin/admins', data),
    resetAdminPassword: (id, data) => api.post(`/superadmin/admins/${id}/reset-password`, data),
    resetPassword: (id, data) => api.post(`/superadmin/admins/${id}/reset-password`, data),
    toggleAdminStatus: (id, is_active) => api.patch(`/superadmin/admins/${id}/status`, { is_active }),
    deleteAdmin: (id) => api.delete(`/superadmin/admins/${id}`),
    getActivityLogs: (params) => api.get('/superadmin/activity', { params }),
    getFields: () => api.get('/public/fields'),
    updateField: (id, data) => api.patch(`/admin/fields/${id}`, data),
    updateFieldTariff: (id, data) => api.patch(`/admin/fields/${id}`, data),
    uploadFieldQris: (id, formData) => api.post(`/admin/fields/${id}/qris`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }),
    getUsers: (params) => api.get('/admin/users', { params }),
    updateUserCategory: (id, data) => api.patch(`/admin/users/${id}/identity`, data),
    toggleUserStatus: (id) => api.patch(`/admin/users/${id}/identity`, { toggle_active: true }),
    deleteUser: (id) => api.delete(`/superadmin/users/${id}`),
    getSettings: () => api.get('/superadmin/settings'),
    updateSettings: (data) => api.put('/superadmin/settings', data),
    getReports: (params) => api.get('/superadmin/reports', { params })
  },

  // 7. ENTERPRISE PBD (15 TABEL)
  enterprise: {
    getWeather: () => api.get('/enterprise/weather'),
    searchNewsFulltext: (q) => api.get('/enterprise/news/fulltext', { params: { q } }),
    getSessions: () => api.get('/enterprise/sessions'),
    revokeSession: (id) => api.delete(`/enterprise/sessions/${id}`),
    revokeAllSessions: () => api.post('/enterprise/sessions/revoke-all'),
    toggleTrustDevice: (id) => api.patch(`/enterprise/sessions/${id}/trust`),
    getLoginHistory: () => api.get('/enterprise/login-history'),
    toggleTwoFactor: (enabled) => api.post('/enterprise/2fa/toggle', { enabled }),
    getGoogleLinks: () => api.get('/enterprise/oauth/google/links'),
    linkGoogle: (data) => api.post('/enterprise/oauth/google/link', data),
    unlinkGoogle: () => api.delete('/enterprise/oauth/google/unlink'),
    googleLogin: (google_email) => api.post('/enterprise/oauth/google', { google_email }),
    savePrivacyConsent: (version) => api.post('/enterprise/privacy/consent', { version }),
    exportMyData: () => api.get('/enterprise/privacy/export'),
    anonymizeMyAccount: (reason) => api.post('/enterprise/privacy/anonymize', { reason }),
    getNotifications: () => api.get('/enterprise/notifications'),
    markNotificationRead: (id) => api.patch(`/enterprise/notifications/${id}/read`),
    markAllNotificationsRead: () => api.post('/enterprise/notifications/read-all'),
    updateNotificationPrefs: (prefs) => api.patch('/enterprise/notifications/prefs', prefs),
    getMyActivities: () => api.get('/enterprise/my-activities'),
    getBookingComments: (id) => api.get(`/enterprise/bookings/${id}/comments`),
    addBookingComment: (id, comment) => api.post(`/enterprise/bookings/${id}/comments`, { comment }),
    getRbac: () => api.get('/enterprise/rbac'),
    createRbacEntry: (data) => api.post('/enterprise/rbac/entries', data),
    requestRoleChange: (data) => api.post('/enterprise/rbac/approval-request', data),
    decideRoleChange: (id, decision) => api.patch(`/enterprise/rbac/approval-request/${id}`, { decision }),
    getCampusUnits: () => api.get('/enterprise/master/campus-units'),
    getTrash: () => api.get('/enterprise/master/trash'),
    restoreTrash: (data) => api.post('/enterprise/master/restore', data),
    getFieldVersions: (id) => api.get(`/enterprise/master/fields/${id}/versions`),
    saveOrRestoreFieldVersion: (id, data) => api.post(`/enterprise/master/fields/${id}/versions`, data),
    importMasterCsv: (data) => api.post('/enterprise/master/import-csv', data),
    exportMasterData: (params) => api.get('/enterprise/master/export', { params }),
    getLedger: (params) => api.get('/enterprise/ledger', { params }),
    closePeriod: (data) => api.post('/enterprise/period/close', data),
    reopenPeriod: (data) => api.post('/enterprise/period/reopen', data),
    getOverdueBookings: () => api.get('/enterprise/bookings/overdue'),
    runOverdueCursor: () => api.post('/enterprise/bookings/run-overdue-cursor'),
    verifyBookingSp: (id, data) => api.post(`/enterprise/bookings/${id}/verify-sp`, data),
    signWebhookDemo: (payload) => api.post('/enterprise/webhooks/sign-demo', payload),
    getViewDashboard: () => api.get('/enterprise/reports/dashboard-view'),
    getPeriodComparison: (params) => api.get('/enterprise/reports/comparison', { params }),
    getPivotReport: (params) => api.get('/enterprise/reports/pivot', { params }),
    getWindowTrend: () => api.get('/enterprise/reports/window-trend'),
    getSavedFilters: () => api.get('/enterprise/reports/saved-filters'),
    saveReportFilter: (data) => api.post('/enterprise/reports/saved-filters', data),
    deleteSavedFilter: (id) => api.delete(`/enterprise/reports/saved-filters/${id}`),
    verifyAuditChain: () => api.get('/enterprise/audit/verify-chain'),
    getDocumentTimeline: (type, id) => api.get(`/enterprise/audit/timeline/${type}/${id}`),
    getErrorLogs: () => api.get('/enterprise/audit/errors'),
    getSecurityAlerts: () => api.get('/enterprise/audit/security-alerts'),
    getSystemHealth: () => api.get('/enterprise/health/system'),
    listApiKeys: () => api.get('/enterprise/api-keys'),
    createApiKey: (data) => api.post('/enterprise/api-keys', data),
    revokeApiKey: (id) => api.delete(`/enterprise/api-keys/${id}`),
    listQueues: () => api.get('/enterprise/queues'),
    enqueueQueue: (data) => api.post('/enterprise/queues', data),
    processQueuesNow: () => api.post('/enterprise/queues/process-now')
  },

  // 8. ENTERPRISE AI ASSISTANT & GOVERNANCE
  ai: {
    chat: (question) => api.post('/ai/chat', { question }),
    getQuota: () => api.get('/ai/quota'),
    textToSql: (data) => api.post('/ai/text-to-sql', data),
    listSummaries: () => api.get('/ai/summaries'),
    generateSummary: (period) => api.post('/ai/summaries/generate', { period }),
    submitSummaryFeedback: (id, data) => api.post(`/ai/summaries/${id}/feedback`, data),
    listLabels: () => api.get('/ai/labels'),
    createLabel: (data) => api.post('/ai/labels', data),
    correctLabel: (id, data) => api.patch(`/ai/labels/${id}/correct`, data),
    listApprovals: () => api.get('/ai/approvals'),
    decideApproval: (id, data) => api.patch(`/ai/approvals/${id}/decide`, data),
    getLogs: () => api.get('/ai/logs'),
    listEvaluations: () => api.get('/ai/evaluations'),
    runEvaluation: () => api.post('/ai/evaluations/run')
  }
};

export default apiClient;

