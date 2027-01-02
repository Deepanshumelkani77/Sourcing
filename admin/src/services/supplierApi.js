import api from '../config/axios'

// Supplier Management System API client. Every function resolves to the
// response body ({ success, data, ... }) and throws on HTTP errors;
// use `apiError(err)` to get a readable message.

const BASE = '/api/suppliers'
const get = (url, params) => api.get(url, { params }).then((r) => r.data)
const post = (url, body) => api.post(url, body).then((r) => r.data)
const put = (url, body) => api.put(url, body).then((r) => r.data)
const patch = (url, body) => api.patch(url, body).then((r) => r.data)
const del = (url) => api.delete(url).then((r) => r.data)

export const apiError = (err, fallback = 'Something went wrong. Please try again.') =>
  err?.response?.data?.message || err?.message || fallback

// Drop empty filter values so URLs stay clean
const clean = (params = {}) =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined && v !== 'all'))

/* ---------- module ---------- */
export const getSupplierDashboard = () => get(`${BASE}/dashboard`)
export const getSupplierFilters = () => get(`${BASE}/filters`)
export const getAssignees = () => get(`${BASE}/assignees`)
export const checkDuplicateSupplier = (params) => get(`${BASE}/check-duplicate`, clean(params))
export const getSuppliersForProduct = (params) => get(`${BASE}/by-product`, clean(params))
export const lookupCatalogueProducts = (search) => get(`${BASE}/lookup/products`, clean({ search }))
export const lookupCustomerOrders = (search, unlinked = false) => get(`${BASE}/lookup/orders`, clean({ search, unlinked: unlinked ? '1' : '' }))

export const exportSuppliersCsv = async (params) => {
  const res = await api.get(`${BASE}/export`, { params: clean(params), responseType: 'blob' })
  const url = URL.createObjectURL(res.data)
  const a = document.createElement('a')
  a.href = url
  a.download = `suppliers-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

/* ---------- suppliers ---------- */
export const listSuppliers = (params) => get(BASE, clean(params))
export const getSupplier = (id) => get(`${BASE}/${id}`)
export const createSupplier = (body) => post(BASE, body)
export const updateSupplier = (id, body) => put(`${BASE}/${id}`, body)
export const changeSupplierStatus = (id, status, reason = '') => patch(`${BASE}/${id}/status`, { status, reason })
export const updateVerificationChecks = (id, checks) => put(`${BASE}/${id}/verification`, { checks })
export const archiveSupplier = (id, reason = '') => patch(`${BASE}/${id}/archive`, { reason })
export const restoreSupplier = (id) => patch(`${BASE}/${id}/restore`)
export const deleteSupplierPermanently = (id) => del(`${BASE}/${id}`)
export const getSupplierHistory = (id, params) => get(`${BASE}/${id}/history`, clean(params))
export const setSupplierPortalAccess = (id, active, reason = '') => patch(`${BASE}/${id}/portal-access`, { active, reason })

/* ---------- sub-records ---------- */
// segment: 'products' | 'quotations' | 'samples' | 'orders' | 'activities' | 'evaluations'
export const listRecords = (id, segment) => get(`${BASE}/${id}/${segment}`)
export const createRecord = (id, segment, body) => post(`${BASE}/${id}/${segment}`, body)
export const updateRecord = (id, segment, recordId, body) => put(`${BASE}/${id}/${segment}/${recordId}`, body)
export const deleteRecord = (id, segment, recordId) => del(`${BASE}/${id}/${segment}/${recordId}`)
// Bulk product upload: rows are [{ line, body }]
export const bulkCreateProducts = (id, rows) => post(`${BASE}/${id}/products/bulk`, { rows })
export const completeFollowUp = (id, activityId, note) => patch(`${BASE}/${id}/activities/${activityId}/complete`, { note })
// Supplier follow-ups handled by the signed-in employee
export const listMyFollowUps = (status) => get(`${BASE}/my-followups`, status ? { status } : undefined)
export const completeMyFollowUp = (activityId, note) => patch(`${BASE}/my-followups/${activityId}/complete`, { note })

/* ---------- documents ---------- */
export const listDocuments = (id) => get(`${BASE}/${id}/documents`)
export const uploadSupplierDocument = (id, file, meta = {}, onProgress) => {
  const fd = new FormData()
  fd.append('file', file)
  Object.entries(meta).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') fd.append(k, v)
  })
  return api
    .post(`${BASE}/${id}/documents`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => onProgress && e.total && onProgress(Math.round((e.loaded / e.total) * 100))
    })
    .then((r) => r.data)
}
export const updateDocument = (id, docId, body) => put(`${BASE}/${id}/documents/${docId}`, body)
export const reviewDocument = (id, docId, reviewStatus, reviewerNotes = '') =>
  patch(`${BASE}/${id}/documents/${docId}/review`, { reviewStatus, reviewerNotes })
export const getDocumentLink = (id, docId, download = false) =>
  get(`${BASE}/${id}/documents/${docId}/link`, download ? { download: 'true' } : {})
export const deleteDocument = (id, docId) => del(`${BASE}/${id}/documents/${docId}`)

/* ---------- cross-supplier ---------- */
export const listAllQuotations = (params) => get(`${BASE}/quotations`, clean(params))
export const listQuotationGroups = () => get(`${BASE}/quotations/groups`)
export const compareQuotations = (ids) => get(`${BASE}/quotations/compare`, { ids: ids.join(',') })
export const listAllSamples = (params) => get(`${BASE}/samples`, clean(params))

/* ---------- subscription plans & invoices ---------- */
export const getSupplierSubscription = (id) => get(`${BASE}/${id}/subscription`)
export const setSupplierPlan = (id, body) => post(`${BASE}/${id}/subscription`, body)
// One-time platform setup fee paid offline (or waived)
export const recordSupplierSetupFee = (id, body) => post(`${BASE}/${id}/subscription/setup-fee`, body)
export const markSubscriptionInvoicePaid = (id, invoiceId, body) => post(`${BASE}/${id}/subscription/invoices/${invoiceId}/pay`, body)
export const cancelSubscriptionInvoice = (id, invoiceId, reason) => post(`${BASE}/${id}/subscription/invoices/${invoiceId}/cancel`, { reason })
// Razorpay: look up missed payments; refund or resolve a payment flagged for refund
export const syncSubscriptionPayment = (id, invoiceId) => post(`${BASE}/${id}/subscription/invoices/${invoiceId}/sync-payment`)
export const resolveSubscriptionPayment = (id, invoiceId, body) => post(`${BASE}/${id}/subscription/invoices/${invoiceId}/resolve-payment`, body)
export const listSubscriptionInvoices = (params) => get(`${BASE}/subscription-invoices`, clean(params))
export const getSubscriptionOffer = () => get(`${BASE}/subscription-offer`)
export const updateSubscriptionOffer = (body) => put(`${BASE}/subscription-offer`, body)
export const getPaymentSettings = () => get(`${BASE}/payment-settings`)
export const updatePaymentSettings = (body) => put(`${BASE}/payment-settings`, body)

/* ---------- warehouse add-on ---------- */
export const getWarehouseSettings = () => get(`${BASE}/warehouse-settings`)
export const updateWarehouseSettings = (body) => put(`${BASE}/warehouse-settings`, body)
export const listWarehouseShipments = (params) => get(`${BASE}/warehouse-shipments`, clean(params))
export const updateWarehouseShipment = (id, body) => put(`${BASE}/warehouse-shipments/${id}`, body)

/* ---------- verification of supplier-added products ---------- */
export const getCatalogueCategories = () => get(`${BASE}/lookup/catalogue-categories`)
export const verifySupplierProduct = (id, recordId, body) => post(`${BASE}/${id}/products/${recordId}/verify`, body)
export const rejectSupplierProduct = (id, recordId, reason, unpublish = true) => post(`${BASE}/${id}/products/${recordId}/reject`, { reason, unpublish })

/* ---------- contact visiting cards ---------- */
// Uploads the file only; the returned card is saved with the contact when the supplier is saved
export const uploadContactCard = (file) => {
  const fd = new FormData()
  fd.append('file', file)
  return api.post(`${BASE}/contact-card`, fd, { headers: { 'Content-Type': 'multipart/form-data' } }).then((r) => r.data)
}
