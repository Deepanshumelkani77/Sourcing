import api from '../config/axios'

// Normalise axios responses/errors into { success, message, ...data }
const call = async (fn) => {
  try {
    const res = await fn()
    return res.data
  } catch (err) {
    return { success: false, message: err.response?.data?.message || err.message, ...(err.response?.data || {}) }
  }
}

const clean = (params) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null))

export const listSampleRequests = (params = {}) =>
  call(() => api.get('/api/crm/sample-requests', { params: clean(params) }))

export const getSampleRequest = (id) => call(() => api.get(`/api/crm/sample-requests/${id}`))

export const updateSampleRequest = (id, data) => call(() => api.patch(`/api/crm/sample-requests/${id}`, data))

export const convertSampleRequestToLead = (id) => call(() => api.post(`/api/crm/sample-requests/${id}/convert-to-lead`))

export const deleteSampleRequest = (id) => call(() => api.delete(`/api/crm/sample-requests/${id}`))

export const getAssignableEmployees = () => call(() => api.get('/api/crm/employees'))
