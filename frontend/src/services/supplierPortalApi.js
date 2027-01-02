import axios from 'axios'

// Supplier portal API. Separate from the customer auth client: suppliers have
// their own session cookie (supplier_token) and token in localStorage.

const TOKEN_KEY = 'supplier_token'

const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_URL}/api/supplier-portal`,
  withCredentials: true
})

// Header fallback for browsers that block the cross-site cookie
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export const saveSupplierToken = (token) => token && localStorage.setItem(TOKEN_KEY, token)
export const clearSupplierToken = () => localStorage.removeItem(TOKEN_KEY)

export const apiError = (err, fallback = 'Something went wrong. Please try again.') =>
  err?.response?.data?.message || (err?.code === 'ERR_NETWORK' ? 'Cannot reach the server. Check your connection.' : fallback)

const data = (p) => p.then((r) => r.data)

/* ---------- auth ---------- */
export const sendSupplierOtp = (email) => data(api.post('/auth/send-otp', { email }))
export const verifySupplierOtp = (email, otp) => data(api.post('/auth/verify-otp', { email, otp }))
export const supplierSignup = (body) => data(api.post('/auth/signup', body))
export const supplierLogin = (email, password) => data(api.post('/auth/login', { email, password }))
export const supplierLogout = () => data(api.post('/auth/logout'))
export const getSupplierSession = () => data(api.get('/auth/me'))
export const supplierForgotPassword = (email) => data(api.post('/auth/forgot-password', { email }))
export const supplierResetPassword = (token, password) => data(api.post(`/auth/reset-password/${token}`, { password }))

/* ---------- account ---------- */
export const updateSupplierAccount = (body) => data(api.put('/account', body))
export const changeSupplierPassword = (currentPassword, newPassword) =>
  data(api.put('/account/password', { currentPassword, newPassword }))

/* ---------- profile ---------- */
export const getSupplierProfile = () => data(api.get('/profile'))
export const updateSupplierProfile = (body) => data(api.put('/profile', body))
export const submitSupplierProfile = () => data(api.post('/profile/submit'))

/* ---------- products ---------- */
export const listSupplierProducts = () => data(api.get('/products'))
export const getProductCategories = () => data(api.get('/products/catalogue-categories'))
export const createSupplierProduct = (body) => data(api.post('/products', body))
export const updateSupplierProduct = (id, body) => data(api.put(`/products/${id}`, body))
export const deleteSupplierProduct = (id) => data(api.delete(`/products/${id}`))

/* ---------- documents ---------- */
export const listSupplierDocuments = (params = {}) => data(api.get('/documents', { params }))
export const uploadSupplierDocument = (file, meta = {}, onProgress) => {
  const fd = new FormData()
  fd.append('file', file)
  Object.entries(meta).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') fd.append(k, v)
  })
  return data(
    api.post('/documents', fd, {
      onUploadProgress: (e) => onProgress && e.total && onProgress(Math.round((e.loaded / e.total) * 100))
    })
  )
}
export const getSupplierDocumentLink = (id, download = false) =>
  data(api.get(`/documents/${id}/link`, { params: download ? { download: 'true' } : {} }))
export const deleteSupplierDocument = (id) => data(api.delete(`/documents/${id}`))

/* ---------- plans & subscription ---------- */
export const getSupplierPlans = () => data(api.get('/plans'))
export const getSupplierSubscription = () => data(api.get('/subscription'))
export const quoteSupplierPlan = (plan, months) => data(api.get('/subscription/quote', { params: { plan, months } }))
export const changeSupplierPlan = (plan, months) => data(api.post('/subscription/change', { plan, months }))
export const resumeSupplierPlan = () => data(api.post('/subscription/resume'))
export const cancelSupplierInvoice = (id) => data(api.post(`/subscription/invoices/${id}/cancel`))
export const checkoutSupplierInvoice = (id) => data(api.post(`/subscription/invoices/${id}/checkout`))
export const verifySupplierPayment = (id, body) => data(api.post(`/subscription/invoices/${id}/verify-payment`, body))
export const getSupplierPaymentStatus = (id) => data(api.get(`/subscription/invoices/${id}/payment-status`))

/* ---------- warehouse add-on ---------- */
export const getSupplierWarehouse = () => data(api.get('/warehouse'))
export const subscribeSupplierWarehouse = (months) => data(api.post('/warehouse/subscribe', { months }))
export const createWarehouseShipment = (body) => data(api.post('/warehouse/shipments', body))
export const updateWarehouseTracking = (id, body) => data(api.put(`/warehouse/shipments/${id}/tracking`, body))
export const cancelWarehouseShipment = (id) => data(api.post(`/warehouse/shipments/${id}/cancel`))

/* ---------- brand presentation ---------- */
const imageForm = (file) => {
  const fd = new FormData()
  fd.append('image', file)
  return fd
}
export const updateSupplierBranding = (body) => data(api.put('/branding', body))
export const uploadSupplierBrandImage = (kind, file) => data(api.post(`/branding/${kind}`, imageForm(file)))
export const deleteSupplierBrandImage = (kind) => data(api.delete(`/branding/${kind}`))

/* ---------- product media & bulk upload ---------- */
export const addSupplierProductImage = (productId, file) => data(api.post(`/products/${productId}/images`, imageForm(file)))
export const deleteSupplierProductImage = (productId, imageId) => data(api.delete(`/products/${productId}/images/${imageId}`))
export const bulkCreateSupplierProducts = (rows) => data(api.post('/products/bulk', { rows }))

/* ---------- analytics ---------- */
export const getSupplierAnalytics = () => data(api.get('/analytics'))

/* ---------- contact visiting cards ---------- */
// Uploads the file only; the returned card is saved with the contact on "Save changes"
export const uploadContactCard = (file) => {
  const fd = new FormData()
  fd.append('file', file)
  return data(api.post('/contacts/card', fd))
}
