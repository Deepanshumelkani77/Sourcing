import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthProvider'
import { getAllOrders, createOrder, updateOrderStatus, deleteOrder } from '../services/orderApi'
import { getAllUsers } from '../services/userApi'
import { getAllProducts } from '../services/productApi'
import { uploadDocument } from '../services/uploadApi'
import { can } from '../utils/permissions'
import { getSupplier } from '../services/supplierApi'
import GoogleAddressPicker from '../components/maps/GoogleAddressPicker'
import PhoneInput, { isValidPhone } from '../components/suppliers/PhoneInput'
import { SupplierPicker, SupplierDetailsFields, OrderSupplierModal, emptySupplierDetails, validateSupplierDetails } from '../components/suppliers/OrderSupplier'
import {
  BRAND, CONTROL, LABEL, Icon, Modal, Drawer, ConfirmDialog, Button, IconButton, StatusPill, Progress, StatusStepper,
  PageHeader, StagePipeline, Card, InfoRow, EmptyState, TableSkeleton, ErrorBanner, useNotice, useDebounced, formatDate, YEARS
} from '../components/ops/OpsUI'

const TRANSPORT = 'Transportation to Shipping Port/Airport'

// Every order status in pipeline order
const ORDER_STATUSES = [
  { value: 'Pending', label: 'Pending', tone: 'neutral', icon: 'clock', hint: 'Waiting to be confirmed' },
  { value: 'Order Placed', label: 'Order Placed', tone: 'neutral', icon: 'bag', hint: 'Order confirmed with the customer' },
  { value: 'Under Agreement Signing', label: 'Under Agreement Signing', short: 'Agreement signing', tone: 'early', icon: 'doc', hint: 'Contract being signed' },
  { value: 'Under Sample Approval', label: 'Under Sample Approval', short: 'Sample approval', tone: 'early', icon: 'flask', hint: 'Customer reviewing samples' },
  { value: 'Under Production', label: 'Under Production', short: 'Production', tone: 'active', icon: 'cog', hint: 'Goods being produced' },
  { value: 'Under Manufacturing', label: 'Under Manufacturing', short: 'Manufacturing', tone: 'active', icon: 'factory', hint: 'Goods being manufactured' },
  { value: 'Under Inspection', label: 'Under Inspection', short: 'Inspection', tone: 'warn', icon: 'shield', hint: 'Quality check before packing' },
  { value: 'Under Packing', label: 'Under Packing', short: 'Packing', tone: 'warn', icon: 'box', hint: 'Goods being packed' },
  { value: TRANSPORT, label: TRANSPORT, short: 'To port / airport', tone: 'ship', icon: 'truck', hint: 'Ready to load into a container' },
  { value: 'Under Delivery', label: 'Under Delivery', short: 'Under delivery', tone: 'ship', icon: 'ship', hint: 'On the way to the customer' },
  { value: 'Delivered', label: 'Delivered', tone: 'done', icon: 'checkCircle', hint: 'Received by the customer' }
]
const STATUS_BY_VALUE = Object.fromEntries(ORDER_STATUSES.map((s, i) => [s.value, { ...s, index: i }]))
const statusOf = (value) => STATUS_BY_VALUE[value] || { value, label: value || 'Unknown', tone: 'neutral', index: 0 }

const STAGES = [
  { id: 'all', label: 'All orders', icon: 'bag', statuses: null },
  { id: 'agreement', label: 'Agreement signing', icon: 'doc', statuses: ['Under Agreement Signing'] },
  { id: 'sample', label: 'Sample approval', icon: 'flask', statuses: ['Under Sample Approval'] },
  { id: 'production', label: 'Production', icon: 'cog', statuses: ['Under Production', 'Under Manufacturing'] },
  { id: 'inspection', label: 'Inspection', icon: 'shield', statuses: ['Under Inspection'] },
  { id: 'packing', label: 'Packing', icon: 'box', statuses: ['Under Packing'] },
  { id: 'shipping', label: 'Shipping', icon: 'truck', statuses: [TRANSPORT, 'Under Delivery'] },
  { id: 'delivered', label: 'Delivered', icon: 'checkCircle', statuses: ['Delivered'] }
]

const emptyOrder = () => ({
  userId: '',
  items: [{ productId: '', quantity: 1, price: 0, productName: '' }],
  shipperInfo: { firstName: '', middleName: '', lastName: '', address: '', city: '', state: '', country: '', pinCode: '', contactPerson: '', contactNo: '', latitude: null, longitude: null },
  shippingAddress: '',
  billingAddress: '',
  shippingSameAsBuyer: false,
  billingSameAsBuyer: false,
  notes: ''
})

const money = (n) => `$${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`
const customerName = (o) => [o.userId?.firstName, o.userId?.lastName].filter(Boolean).join(' ') || 'Unknown customer'
const initials = (o) => ((o.userId?.firstName?.[0] || '') + (o.userId?.lastName?.[0] || '')).toUpperCase() || '?'
const moneyShort = (n) => {
  const v = Number(n || 0)
  if (v >= 1e6) return `$${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1)}M`
  if (v >= 1e4) return `$${(v / 1e3).toFixed(v >= 1e5 ? 0 : 1)}K`
  return money(v)
}
const AVATARS = ['bg-orange-100 text-orange-700', 'bg-rose-100 text-rose-700', 'bg-amber-100 text-amber-700', 'bg-red-100 text-red-700', 'bg-sky-100 text-sky-700', 'bg-emerald-100 text-emerald-700']
const avatarTone = (o) => AVATARS[[...customerName(o)].reduce((s, c) => s + c.charCodeAt(0), 0) % AVATARS.length]
const TONE_DOT = { neutral: 'bg-gray-300', early: 'bg-sky-400', active: 'bg-orange-500', warn: 'bg-amber-400', ship: 'bg-violet-400', done: 'bg-emerald-500' }
const TONE_BORDER = { neutral: 'border-l-gray-300', early: 'border-l-sky-400', active: 'border-l-orange-500', warn: 'border-l-amber-400', ship: 'border-l-violet-400', done: 'border-l-emerald-500' }
const BOARD_COLUMNS = [
  { id: 'new', label: 'New', tone: 'neutral', statuses: ['Pending', 'Order Placed'] },
  { id: 'agreement', label: 'Agreement', tone: 'early', statuses: ['Under Agreement Signing'] },
  { id: 'sample', label: 'Sample approval', tone: 'early', statuses: ['Under Sample Approval'] },
  { id: 'production', label: 'Production', tone: 'active', statuses: ['Under Production', 'Under Manufacturing'] },
  { id: 'inspection', label: 'Inspection & packing', tone: 'warn', statuses: ['Under Inspection', 'Under Packing'] },
  { id: 'shipping', label: 'Shipping', tone: 'ship', statuses: [TRANSPORT, 'Under Delivery'] },
  { id: 'delivered', label: 'Delivered', tone: 'done', statuses: ['Delivered'] }
]

const FormSection = ({ step, title, hint, children, optional }) => (
  <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
    <div className="mb-4 flex items-start gap-3">
      <span className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg ${BRAND} text-xs font-bold text-white`}>{step}</span>
      <div>
        <h3 className="text-sm font-bold text-gray-900">{title} {optional && <span className="font-normal text-gray-400">(optional)</span>}</h3>
        {hint && <p className="text-xs text-gray-500">{hint}</p>}
      </div>
    </div>
    {children}
  </section>
)

const AdminOrders = () => {
  const { user } = useAuth()
  const perm = (m, a = 'view') => can(user, m, a)
  const navigate = useNavigate()
  const [notify, noticeNode] = useNotice()
  const [orders, setOrders] = useState([])
  const [allOrders, setAllOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [searchTerm, setSearchTerm] = useState('')
  const debouncedSearch = useDebounced(searchTerm)
  const [statusFilter, setStatusFilter] = useState('')
  const [yearFilter, setYearFilter] = useState('')
  const [stageFilter, setStageFilter] = useState('all')
  const [stageCounts, setStageCounts] = useState({})
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showStatusModal, setShowStatusModal] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [viewOrder, setViewOrder] = useState(null)
  const [orderToDelete, setOrderToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [savingStatus, setSavingStatus] = useState(false)
  const [creating, setCreating] = useState(false)
  const [users, setUsers] = useState([])
  const [loadingUsers, setLoadingUsers] = useState(false)
  const [products, setProducts] = useState([])
  const [loadingProducts, setLoadingProducts] = useState(false)
  const [productSearch, setProductSearch] = useState('')
  const [showProductDropdown, setShowProductDropdown] = useState(false)
  const [selectedProductIndex, setSelectedProductIndex] = useState(null)
  const [newOrder, setNewOrder] = useState(emptyOrder)
  const [newStatus, setNewStatus] = useState('')
  const [pincodes, setPincodes] = useState([])
  const [showPinDropdown, setShowPinDropdown] = useState(false)
  const [registrationDocs, setRegistrationDocs] = useState([])
  const [uploadingDocs, setUploadingDocs] = useState(false)
  // Supplier fulfilling the new order (optional)
  const [orderSupplier, setOrderSupplier] = useState(null)
  const [supplierDetails, setSupplierDetails] = useState(emptySupplierDetails())
  const [returnToSupplier, setReturnToSupplier] = useState(null) // opened from a supplier profile
  const [supplierModalOrder, setSupplierModalOrder] = useState(null)
  const [searchParams, setSearchParams] = useSearchParams()

  // Links from a supplier profile: ?create=1&supplier=<id> opens the form with the supplier chosen,
  // ?search=<order number> shows that order
  useEffect(() => {
    const search = searchParams.get('search')
    const create = searchParams.get('create') === '1'
    const supplierId = searchParams.get('supplier')
    if (!search && !create) return
    if (search) setSearchTerm(search)
    if (create && can(user, 'orders', 'create')) {
      setShowCreateModal(true)
      if (supplierId) {
        setReturnToSupplier(supplierId)
        getSupplier(supplierId)
          .then((r) => r?.data && !r.data.isArchived && setOrderSupplier({ _id: r.data._id, companyName: r.data.companyName, supplierCode: r.data.supplierCode }))
          .catch(() => {})
      }
    }
    setSearchParams({}, { replace: true })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const closeCreateModal = () => {
    setShowCreateModal(false)
    setRegistrationDocs([])
    setOrderSupplier(null)
    setSupplierDetails(emptySupplierDetails())
    setReturnToSupplier(null)
  }

  useEffect(() => { fetchStageCounts() }, [reloadKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { fetchOrders() }, [debouncedSearch, statusFilter, yearFilter, stageFilter, reloadKey]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (showCreateModal) {
      fetchUsers()
      fetchProducts()
      fetchPincodes()
    }
  }, [showCreateModal]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (productSearch && showProductDropdown) fetchProducts()
  }, [productSearch]) // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = () => setReloadKey((k) => k + 1)

  const fetchUsers = async () => {
    try {
      setLoadingUsers(true)
      const result = await getAllUsers()
      if (result.success) setUsers(result.users)
    } catch (err) {
      console.error('Error fetching users:', err)
    } finally {
      setLoadingUsers(false)
    }
  }

  const fetchProducts = async () => {
    try {
      setLoadingProducts(true)
      const result = await getAllProducts({ search: productSearch })
      if (result.success) setProducts(result.products)
    } catch (err) {
      console.error('Error fetching products:', err)
    } finally {
      setLoadingProducts(false)
    }
  }

  const fetchPincodes = async () => {
    if (pincodes.length) return
    try {
      const res = await fetch('https://cdn.jsdelivr.net/gh/iaseth/pincodes-india@master/pincodes.json')
      const data = await res.json()
      setPincodes(data.pincodes || [])
    } catch (err) {
      console.error('Error fetching pincodes:', err)
    }
  }

  const handlePinCodeLookup = async (pinCode) => {
    if (!/^\d{6}$/.test(pinCode)) return
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${pinCode}`)
      const data = await res.json()
      const office = data?.[0]?.PostOffice?.[0]
      if (office) {
        setNewOrder((prev) => ({
          ...prev,
          shipperInfo: {
            ...prev.shipperInfo,
            city: office.District || prev.shipperInfo.city,
            state: office.State || prev.shipperInfo.state,
            country: office.Country || prev.shipperInfo.country
          }
        }))
      }
    } catch (err) {
      console.error('Pincode lookup failed:', err)
    }
  }

  const handlePinSelect = (pinCode) => {
    setNewOrder({ ...newOrder, shipperInfo: { ...newOrder.shipperInfo, pinCode } })
    setShowPinDropdown(false)
    handlePinCodeLookup(pinCode)
  }

  const handleProductSelect = (product, index) => {
    const items = [...newOrder.items]
    items[index].productId = product._id
    items[index].productName = product.productName
    items[index].price = product.price || 0
    setNewOrder({ ...newOrder, items })
    setShowProductDropdown(false)
    setProductSearch('')
    setSelectedProductIndex(null)
  }

  const handleProductClear = (index) => {
    const items = [...newOrder.items]
    items[index].productId = ''
    items[index].productName = ''
    items[index].price = 0
    setNewOrder({ ...newOrder, items })
    if (selectedProductIndex === index) setSelectedProductIndex(null)
  }

  const fetchStageCounts = async () => {
    try {
      const result = await getAllOrders()
      if (result.success) {
        const counts = { all: result.orders.length }
        STAGES.forEach((stage) => {
          if (stage.statuses) counts[stage.id] = result.orders.filter((o) => stage.statuses.includes(o.status)).length
        })
        setStageCounts(counts)
        setAllOrders(result.orders)
      }
    } catch (err) {
      console.error('Error fetching stage counts:', err)
    }
  }

  const fetchOrders = async () => {
    try {
      setLoading(true)
      const result = await getAllOrders({ search: debouncedSearch, status: statusFilter, year: yearFilter })
      if (result.success) {
        let filteredOrders = result.orders
        const stage = STAGES.find((s) => s.id === stageFilter)
        if (stage?.statuses) filteredOrders = filteredOrders.filter((o) => stage.statuses.includes(o.status))
        setOrders(filteredOrders)
        setError('')
        // keep an open drawer in sync with fresh data
        setViewOrder((v) => (v ? result.orders.find((o) => o._id === v._id) || v : v))
      } else {
        setError(result.message || 'Could not load orders')
      }
    } catch (err) {
      console.error('Error fetching orders:', err)
      setError(err?.message || 'Could not load orders')
    } finally {
      setLoading(false)
    }
  }

  const handleCreateOrder = async () => {
    if (!newOrder.userId) return notify('Please select the customer for this order', 'error')
    if (!newOrder.items || newOrder.items.length === 0) return notify('Please add at least one item', 'error')
    if (!isValidPhone(newOrder.shipperInfo.contactNo)) return notify('Enter a valid buyer contact number (6–15 digits after the country code)', 'error')
    if (orderSupplier) {
      const problem = validateSupplierDetails(supplierDetails)
      if (problem) return notify(problem, 'error')
    }
    for (const [i, item] of newOrder.items.entries()) {
      if (!item.productId) return notify(`Please select a product for item ${i + 1}`, 'error')
      if (!item.quantity || item.quantity < 1) return notify(`Quantity for item ${i + 1} must be at least 1`, 'error')
      if (!item.price || item.price < 0) return notify(`Enter a price above 0 for item ${i + 1}`, 'error')
    }

    try {
      setCreating(true)
      const uploadedDocs = []
      if (registrationDocs.length > 0) {
        setUploadingDocs(true)
        for (const file of registrationDocs) {
          const result = await uploadDocument(file)
          if (!result.success || !result.documentUrl) {
            setUploadingDocs(false)
            setCreating(false)
            notify(`Could not upload ${file.name}. Please try again.`, 'error')
            return
          }
          uploadedDocs.push({ name: file.name, url: result.documentUrl, publicId: result.publicId })
        }
        setUploadingDocs(false)
      }

      const result = await createOrder({
        ...newOrder,
        registrationDocuments: uploadedDocs,
        supplier: orderSupplier?._id || '',
        supplierDetails: orderSupplier ? supplierDetails : undefined
      })
      if (result.success) {
        const backTo = returnToSupplier && orderSupplier && String(orderSupplier._id) === String(returnToSupplier) ? returnToSupplier : null
        closeCreateModal()
        setNewOrder(emptyOrder())
        notify(result.order?.orderNumber ? `Order ${result.order.orderNumber} created` : 'Order created')
        refresh()
        if (backTo) navigate(`/suppliers/${backTo}?tab=orders`)
      } else {
        notify(result.message || 'Could not create the order', 'error')
      }
    } catch (err) {
      console.error('Error creating order:', err)
      notify(err?.message || 'Could not create the order', 'error')
    } finally {
      setCreating(false)
      setUploadingDocs(false)
    }
  }

  const openStatus = (order) => {
    setSelectedOrder(order)
    setNewStatus(order.status)
    setShowStatusModal(true)
  }
  const closeStatus = () => {
    setShowStatusModal(false)
    setSelectedOrder(null)
    setNewStatus('')
  }

  const saveStatus = async (goToContainers = false) => {
    const order = selectedOrder
    if (goToContainers && newStatus === order.status) {
      closeStatus()
      navigate('/containers', { state: { fromOrder: true, orderId: order._id } })
      return
    }
    try {
      setSavingStatus(true)
      const result = await updateOrderStatus(order._id, newStatus)
      if (result.success) {
        closeStatus()
        notify(`${order.orderNumber} moved to “${statusOf(newStatus).short || newStatus}”`)
        refresh()
        if (goToContainers) navigate('/containers', { state: { fromOrder: true, orderId: order._id } })
      } else {
        notify(result.message || 'Could not update the status', 'error')
      }
    } catch (err) {
      console.error('Error updating status:', err)
      notify(err?.message || 'Could not update the status', 'error')
    } finally {
      setSavingStatus(false)
    }
  }

  const confirmDelete = async () => {
    try {
      setDeleting(true)
      const result = await deleteOrder(orderToDelete._id)
      if (result.success) {
        notify(`Order ${orderToDelete.orderNumber} deleted`)
        if (viewOrder?._id === orderToDelete._id) setViewOrder(null)
        setOrderToDelete(null)
        refresh()
      } else {
        notify(result.message || 'Could not delete the order', 'error')
      }
    } catch (err) {
      console.error('Error deleting order:', err)
      notify(err?.message || 'Could not delete the order', 'error')
    } finally {
      setDeleting(false)
    }
  }

  const addItem = () => setNewOrder({ ...newOrder, items: [...newOrder.items, { productId: '', quantity: 1, price: 0, productName: '' }] })
  const removeItem = (index) => setNewOrder({ ...newOrder, items: newOrder.items.filter((_, i) => i !== index) })
  const updateItem = (index, field, value) => {
    const items = [...newOrder.items]
    items[index][field] = value
    setNewOrder({ ...newOrder, items })
  }
  const setShipper = (field, value) => setNewOrder((prev) => ({ ...prev, shipperInfo: { ...prev.shipperInfo, [field]: value } }))
  // Map pick → buyer address (only fields the map returned); keeps "same as buyer" addresses in step
  const pickBuyerAddress = (p) => setNewOrder((prev) => {
    const si = { ...prev.shipperInfo }
    if (p.address) si.address = p.address
    if (p.city) si.city = p.city
    if (p.province) si.state = p.province
    if (p.country) si.country = p.country
    if (p.postalCode) si.pinCode = String(p.postalCode).replace(/\s/g, '')
    if (p.latitude != null) si.latitude = p.latitude
    if (p.longitude != null) si.longitude = p.longitude
    return {
      ...prev,
      shipperInfo: si,
      ...(prev.shippingSameAsBuyer ? { shippingAddress: si.address } : {}),
      ...(prev.billingSameAsBuyer ? { billingAddress: si.address } : {})
    }
  })

  const filtersOn = !!(searchTerm || statusFilter || yearFilter || stageFilter !== 'all')
  const clearFilters = () => { setSearchTerm(''); setStatusFilter(''); setYearFilter(''); setStageFilter('all') }

  const summary = useMemo(() => {
    const active = allOrders.filter((o) => o.status !== 'Delivered')
    const value = allOrders.reduce((s, o) => s + (Number(o.totalAmount) || 0), 0)
    return {
      total: allOrders.length,
      active: active.length,
      delivered: allOrders.length - active.length,
      shipping: allOrders.filter((o) => [TRANSPORT, 'Under Delivery'].includes(o.status)).length,
      value,
      avg: allOrders.length ? value / allOrders.length : 0,
      noSupplier: active.filter((o) => !o.supplier).length
    }
  }, [allOrders])

  // List or board, remembered on this device
  const [view, setView] = useState(() => { try { return localStorage.getItem('admin_orders_view') === 'board' ? 'board' : 'list' } catch { return 'list' } })
  const setViewMode = (v) => { setView(v); try { localStorage.setItem('admin_orders_view', v) } catch { /* ignore */ } }

  const orderTotal = newOrder.items.reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.price) || 0), 0)
  const canEdit = perm('orders', 'edit')
  const canDelete = perm('orders', 'delete')

  /* ---------- row actions ---------- */
  const RowActions = ({ order }) => (
    <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
      <IconButton icon="eye" label={`View ${order.orderNumber}`} onClick={() => setViewOrder(order)} />
      {order.status !== 'Delivered' && canEdit && (
        <button type="button" onClick={() => openStatus(order)}
          className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-semibold text-gray-700 transition hover:border-[#F41703]/40 hover:text-[#F41703]">
          <Icon name="refresh" className="h-3.5 w-3.5" /> Status
        </button>
      )}
      {canDelete && <IconButton icon="trash" tone="danger" label={`Delete ${order.orderNumber}`} onClick={() => setOrderToDelete(order)} />}
    </div>
  )

  return (
    <div className="space-y-5">
      {/* ---------- Header ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-2xl font-bold text-gray-900">Orders</h1>
          <p className="text-sm text-gray-500">
            <b className="text-gray-700">{summary.active}</b> in progress · <b className="text-gray-700">{moneyShort(summary.value)}</b> total value
            {summary.noSupplier > 0 && <> · <span className="font-medium text-amber-600">{summary.noSupplier} need a supplier</span></>}
          </p>
        </div>
        {perm('orders', 'create') && (
          <button type="button" onClick={() => setShowCreateModal(true)}
            className={`group inline-flex items-center gap-2 rounded-xl ${BRAND} px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-orange-500/25 transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-orange-500/30`}>
            <Icon name="plus" className="h-4 w-4 transition-transform group-hover:rotate-90" /> Create order
          </button>
        )}
      </div>

      {/* ---------- Pipeline ---------- */}
      <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-gray-900">Order pipeline</h2>
          {stageFilter !== 'all' && <button type="button" onClick={() => setStageFilter('all')} className="text-xs font-semibold text-[#F41703] hover:underline">Show all stages</button>}
        </div>
        <div className="overflow-x-auto pb-1 [scrollbar-width:thin]">
          <ol className="flex min-w-[920px] items-stretch">
            {STAGES.map((s, i) => {
              const on = stageFilter === s.id
              const count = stageCounts[s.id]
              return (
                <li key={s.id} className={`flex items-center ${i === 0 ? '' : 'flex-1'}`}>
                  <button type="button" onClick={() => setStageFilter(s.id)} aria-pressed={on}
                    className={`group flex ${i === 0 ? 'w-28' : 'min-w-0 flex-1'} flex-col items-center rounded-2xl px-2 py-3 text-center transition ${on ? 'bg-orange-50 ring-2 ring-[#F41703]/50' : 'hover:bg-gray-50'}`}>
                    <span className={`relative flex h-12 w-12 items-center justify-center rounded-2xl transition duration-200 group-hover:scale-105 ${
                      on ? `${BRAND} text-white shadow-lg shadow-orange-500/30` : s.id === 'delivered' ? 'bg-emerald-50 text-emerald-600' : s.id === 'all' ? 'bg-gray-900 text-white' : 'bg-orange-50 text-[#F41703]'
                    }`}>
                      <Icon name={s.icon} className="h-5 w-5" />
                      <span className={`absolute -right-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums shadow ring-2 ring-white ${on ? 'bg-gray-900 text-white' : count ? 'bg-white text-gray-900' : 'bg-gray-100 text-gray-400'}`}>
                        {count ?? '–'}
                      </span>
                    </span>
                    <span className={`mt-2 text-xs font-semibold leading-tight ${on ? 'text-[#F41703]' : 'text-gray-600'}`}>{s.label}</span>
                  </button>
                  {i > 0 && i < STAGES.length - 1 && (
                    <span className="flex w-5 flex-shrink-0 items-center text-gray-300" aria-hidden="true">
                      <svg viewBox="0 0 24 8" className="h-2 w-5"><path d="M0 4h18m-4-3 4 3-4 3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </span>
                  )}
                  {i === 0 && <span className="mx-2 h-10 w-px bg-gray-200" aria-hidden="true" />}
                </li>
              )
            })}
          </ol>
        </div>
      </section>

      {/* ---------- Toolbar ---------- */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-gray-400"><Icon name="search" /></span>
          <input type="search" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search by order number, customer or product…" aria-label="Search orders"
            className={`${CONTROL} h-11 rounded-xl pl-10 shadow-sm`} />
        </div>
        <div className="flex flex-wrap gap-3 lg:flex-nowrap">
          <div className="w-full sm:w-56"><select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status" className={`${CONTROL} h-11 rounded-xl shadow-sm`}>
            <option value="">All statuses</option>
            {ORDER_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select></div>
          <div className="w-[calc(50%-0.375rem)] sm:w-36"><select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} aria-label="Filter by year" className={`${CONTROL} h-11 rounded-xl shadow-sm`}>
            <option value="">All years</option>
            {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
          </select></div>
          <div className="flex h-11 rounded-xl border border-gray-200 bg-white p-1 shadow-sm" role="group" aria-label="View">
            {[['list', 'List', 'note'], ['board', 'Board', 'box']].map(([v, l, ic]) => (
              <button key={v} type="button" onClick={() => setViewMode(v)} aria-pressed={view === v}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${view === v ? `${BRAND} text-white shadow-sm` : 'text-gray-500 hover:text-gray-800'}`}>
                <Icon name={ic} className="h-3.5 w-3.5" />{l}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="-mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-gray-500">
        <span>Showing <b className="text-gray-800">{orders.length}</b> {orders.length === 1 ? 'order' : 'orders'}{stageFilter !== 'all' && <> in <b className="text-gray-800">{STAGES.find((s) => s.id === stageFilter)?.label}</b></>}</span>
        {filtersOn && <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1 font-semibold text-[#F41703] hover:underline"><Icon name="close" className="h-3.5 w-3.5" /> Clear filters</button>}
      </div>

      {error && <ErrorBanner message={error} onRetry={refresh} />}

      {/* ---------- Orders ---------- */}
      {loading && orders.length === 0 ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl border border-gray-100 bg-white" />)}
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-200 bg-white">
          <EmptyState icon="bag" title={filtersOn ? 'No orders match these filters' : 'No orders yet'} text={filtersOn ? 'Try another search or clear the filters.' : 'Orders you create will appear here.'}>
            {filtersOn && <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
            {perm('orders', 'create') && <Button icon="plus" onClick={() => setShowCreateModal(true)}>Create order</Button>}
          </EmptyState>
        </div>
      ) : view === 'board' ? (
        /* ----- Board ----- */
        <div className={`overflow-x-auto pb-3 [scrollbar-width:thin] ${loading ? 'opacity-60' : ''}`}>
          <div className="flex min-w-max gap-4">
            {BOARD_COLUMNS.map((col) => {
              const list = orders.filter((o) => col.statuses.includes(o.status))
              const total = list.reduce((s, o) => s + (Number(o.totalAmount) || 0), 0)
              return (
                <div key={col.id} className="flex w-72 flex-shrink-0 flex-col rounded-2xl border border-gray-100 bg-gray-100/60">
                  <div className="flex items-center gap-2 px-4 pb-2 pt-3">
                    <span className={`h-2.5 w-2.5 rounded-full ${TONE_DOT[col.tone]}`} />
                    <h3 className="flex-1 text-sm font-bold text-gray-800">{col.label}</h3>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-gray-600 shadow-sm">{list.length}</span>
                  </div>
                  <p className="px-4 pb-2 text-[11px] font-medium text-gray-400">{moneyShort(total)}</p>
                  <div className="flex-1 space-y-2.5 px-2.5 pb-3">
                    {list.length === 0 && <p className="rounded-xl border border-dashed border-gray-200 px-3 py-6 text-center text-xs text-gray-400">No orders</p>}
                    {list.map((o) => {
                      const st = statusOf(o.status)
                      return (
                        <button key={o._id} type="button" onClick={() => setViewOrder(o)}
                          className={`group w-full rounded-xl border-l-4 bg-white p-3.5 text-left shadow-sm ring-1 ring-gray-100 transition hover:-translate-y-0.5 hover:shadow-md ${TONE_BORDER[st.tone]}`}>
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-bold text-gray-900 group-hover:text-[#F41703]">{o.orderNumber}</p>
                            <p className="text-sm font-bold tabular-nums text-gray-900">{moneyShort(o.totalAmount)}</p>
                          </div>
                          <p className="mt-1 truncate text-xs text-gray-600">{o.items?.[0]?.productName}{o.items?.length > 1 ? ` +${o.items.length - 1}` : ''}</p>
                          <div className="mt-3 flex items-center gap-2">
                            <span className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${avatarTone(o)}`}>{initials(o)}</span>
                            <span className="min-w-0 flex-1 truncate text-xs text-gray-500">{customerName(o)}</span>
                            {!o.supplier && <span title="No supplier yet" className="text-amber-500"><Icon name="factory" className="h-3.5 w-3.5" /></span>}
                            {o.issueReported && <span title="Issue reported" className="text-red-500"><Icon name="alert" className="h-3.5 w-3.5" /></span>}
                          </div>
                          {col.statuses.length > 1 && <p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-gray-400">{st.short || st.label}</p>}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        /* ----- List ----- */
        <div className={`space-y-3 ${loading ? 'opacity-60' : ''}`}>
          <div className="hidden grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,1.1fr)_minmax(0,1fr)_auto] gap-4 px-5 text-[11px] font-semibold uppercase tracking-wider text-gray-400 xl:grid">
            <span>Order</span><span>Customer</span><span>Products</span><span className="text-right">Amount</span><span>Supplier</span><span>Status</span><span className="w-[7.5rem] text-right">Actions</span>
          </div>
          {orders.map((order) => {
            const st = statusOf(order.status)
            const items = order.items || []
            return (
              <article key={order._id} onClick={() => setViewOrder(order)}
                className={`group relative cursor-pointer overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-[0_12px_28px_-14px_rgba(249,115,22,0.35)]`}>
                <span className={`absolute inset-y-0 left-0 w-1 ${TONE_DOT[st.tone]}`} aria-hidden="true" />
                <div className="grid grid-cols-2 items-center gap-4 p-4 pl-5 sm:grid-cols-3 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,1.1fr)_minmax(0,1fr)_auto]">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-gray-900 group-hover:text-[#F41703]">{order.orderNumber}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-400"><Icon name="calendar" className="h-3 w-3" />{formatDate(order.createdAt)}</p>
                    {order.issueReported && <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-600"><Icon name="alert" className="h-3 w-3" />Issue reported</span>}
                  </div>
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold ring-2 ring-white ${avatarTone(order)}`}>{initials(order)}</span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-gray-800">{customerName(order)}</p>
                      <p className="truncate text-xs text-gray-400">{order.userId?.email}</p>
                    </div>
                  </div>
                  <div className="col-span-2 flex min-w-0 items-center gap-3 sm:col-span-1">
                    <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[#F41703]"><Icon name="box" className="h-5 w-5" /></span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-gray-800" title={items.map((i) => i.productName).join(', ')}>{items[0]?.productName || '—'}</p>
                      <p className="text-xs text-gray-400">{items.length > 1 && <span className="mr-1 rounded bg-gray-100 px-1.5 py-px font-semibold text-gray-500">+{items.length - 1} more</span>}{Number(order.totalQuantity || 0).toLocaleString()} units</p>
                    </div>
                  </div>
                  <div className="text-left xl:text-right">
                    <p className="text-base font-bold tabular-nums text-gray-900">{money(order.totalAmount)}</p>
                    <p className="text-[11px] text-gray-400 xl:hidden">Amount</p>
                  </div>
                  <div className="min-w-0" onClick={(e) => e.stopPropagation()}>
                    {order.supplier ? (
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-500"><Icon name="factory" className="h-3.5 w-3.5" /></span>
                        <div className="min-w-0">
                          {perm('suppliers') ? (
                            <Link to={`/suppliers/${order.supplier._id}?tab=orders`} className="block truncate text-sm font-medium text-gray-800 hover:text-[#F41703] hover:underline">{order.supplier.companyName}</Link>
                          ) : (
                            <span className="block truncate text-sm font-medium text-gray-800">{order.supplier.companyName}</span>
                          )}
                          <p className="truncate text-[11px] text-gray-400">{[order.supplier.supplierCode, order.supplierDetails?.poNumber && `PO ${order.supplierDetails.poNumber}`].filter(Boolean).join(' · ')}</p>
                        </div>
                      </div>
                    ) : canEdit ? (
                      <button type="button" onClick={() => setSupplierModalOrder(order)} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-dashed border-amber-300 bg-amber-50/70 px-3 py-1.5 text-xs font-semibold text-amber-700 transition hover:border-[#F41703] hover:bg-orange-50 hover:text-[#F41703]">
                        <Icon name="plus" className="h-3 w-3" /> Assign supplier
                      </button>
                    ) : (
                      <span className="text-sm text-gray-300">No supplier</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <StatusPill label={st.label} short={st.short} tone={st.tone} />
                    <div className="mt-2 flex gap-0.5" title={`Step ${st.index + 1} of ${ORDER_STATUSES.length}`}>
                      {ORDER_STATUSES.map((s, i) => (
                        <span key={s.value} className={`h-1 flex-1 rounded-full ${i < st.index ? 'bg-emerald-400' : i === st.index ? (order.status === 'Delivered' ? 'bg-emerald-500' : 'bg-[#F41703]') : 'bg-gray-200'}`} />
                      ))}
                    </div>
                  </div>
                  <div className="col-span-2 sm:col-span-3 xl:col-span-1 xl:w-[7.5rem]"><RowActions order={order} /></div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* ---------- Order details drawer ---------- */}
      {viewOrder && (() => {
        const o = viewOrder
        const st = statusOf(o.status)
        const si = o.shipperInfo || {}
        const buyerName = si.name || [si.firstName, si.middleName, si.lastName].filter(Boolean).join(' ')
        const buyerPlace = [si.city || si.district, si.state || si.province, si.country, si.pinCode].filter(Boolean).join(', ')
        return (
          <Drawer
            title={o.orderNumber}
            subtitle={<div className="flex flex-wrap items-center gap-2 text-xs text-gray-500"><StatusPill label={st.label} short={st.short} tone={st.tone} /><span>Created {formatDate(o.createdAt)}</span></div>}
            onClose={() => setViewOrder(null)}
            actions={<>
              {canDelete && <Button variant="ghost" icon="trash" className="mr-auto text-red-600 hover:bg-red-50" onClick={() => setOrderToDelete(o)}>Delete</Button>}
              {canEdit && <Button variant="secondary" icon="factory" onClick={() => setSupplierModalOrder(o)}>{o.supplier ? 'Supplier details' : 'Assign supplier'}</Button>}
              {canEdit && o.status !== 'Delivered' && <Button icon="refresh" onClick={() => openStatus(o)}>Update status</Button>}
            </>}
          >
            <div className="space-y-5">
              {/* progress */}
              <Card>
                <div className="flex items-center justify-between text-xs font-semibold text-gray-500">
                  <span>Order progress</span><span>Step {st.index + 1} of {ORDER_STATUSES.length}</span>
                </div>
                <div className="mt-3 flex gap-1">
                  {ORDER_STATUSES.map((s, i) => (
                    <span key={s.value} title={s.label} className={`h-2 flex-1 rounded-full ${i < st.index ? 'bg-emerald-400' : i === st.index ? (o.status === 'Delivered' ? 'bg-emerald-500' : BRAND) : 'bg-gray-200'}`} />
                  ))}
                </div>
                <p className="mt-2 text-sm text-gray-600"><b className="text-gray-900">{st.label}</b>{st.hint && ` – ${st.hint}`}</p>
              </Card>

              <div className="grid grid-cols-3 gap-3">
                {[
                  ['Amount', money(o.totalAmount)],
                  ['Units', Number(o.totalQuantity || 0).toLocaleString()],
                  ['Products', (o.items || []).length]
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl border border-gray-100 bg-white p-3 text-center shadow-sm">
                    <p className="text-lg font-bold tabular-nums text-gray-900">{v}</p>
                    <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">{k}</p>
                  </div>
                ))}
              </div>

              <Card title="Products" icon="box">
                <div className="-mx-5 -my-5 divide-y divide-gray-100">
                  {(o.items || []).map((it, i) => (
                    <div key={i} className="flex items-center gap-3 px-5 py-3 text-sm">
                      <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-orange-50 text-xs font-bold text-[#F41703]">{i + 1}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-gray-800">{it.productName}</p>
                        <p className="text-xs text-gray-400">{Number(it.quantity || 0).toLocaleString()} × {money(it.price)}</p>
                      </div>
                      <p className="font-semibold tabular-nums text-gray-900">{money((it.quantity || 0) * (it.price || 0))}</p>
                    </div>
                  ))}
                  <div className="flex justify-between bg-gray-50/80 px-5 py-3 text-sm font-bold text-gray-900"><span>Total</span><span className="tabular-nums">{money(o.totalAmount)}</span></div>
                </div>
              </Card>

              <Card title="Customer" icon="user">
                <InfoRow label="Name">{customerName(o)}</InfoRow>
                <InfoRow label="Email">{o.userId?.email}</InfoRow>
                {o.userId?.phone && <InfoRow label="Phone">{o.userId.phone}</InfoRow>}
              </Card>

              <Card title="Buyer & addresses" icon="pin">
                <InfoRow label="Buyer">{buyerName}</InfoRow>
                <InfoRow label="Contact">{[si.contactPerson, si.contactNo].filter(Boolean).join(' · ')}</InfoRow>
                <InfoRow label="Address">{[si.address, buyerPlace].filter(Boolean).join(', ')}</InfoRow>
                {si.latitude != null && si.longitude != null && (
                  <InfoRow label="Map"><a href={`https://www.google.com/maps/search/?api=1&query=${si.latitude},${si.longitude}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#F41703] hover:underline">Open in Google Maps</a></InfoRow>
                )}
                <div className="my-2 border-t border-gray-100" />
                <InfoRow label="Shipping to">{o.shippingAddress}</InfoRow>
                <InfoRow label="Billing to">{o.billingAddress}</InfoRow>
              </Card>

              <Card title="Supplier" icon="factory" action={canEdit && <button type="button" onClick={() => setSupplierModalOrder(o)} className="text-xs font-semibold text-[#F41703] hover:underline">{o.supplier ? 'Edit' : 'Assign'}</button>}>
                {o.supplier ? (
                  <>
                    <InfoRow label="Company">{perm('suppliers') ? <Link to={`/suppliers/${o.supplier._id}?tab=orders`} className="text-[#F41703] hover:underline">{o.supplier.companyName}</Link> : o.supplier.companyName}</InfoRow>
                    <InfoRow label="Code">{o.supplier.supplierCode}</InfoRow>
                    <InfoRow label="PO number">{o.supplierDetails?.poNumber}</InfoRow>
                    {o.supplierDetails?.purchaseAmount != null && <InfoRow label="Purchase amount">{`${o.supplierDetails.currency || ''} ${Number(o.supplierDetails.purchaseAmount).toLocaleString()}`.trim()}</InfoRow>}
                    <InfoRow label="Expected ready">{o.supplierDetails?.expectedDeliveryDate && formatDate(o.supplierDetails.expectedDeliveryDate)}</InfoRow>
                    {o.supplierDetails?.actualDeliveryDate && <InfoRow label="Actually ready">{formatDate(o.supplierDetails.actualDeliveryDate)}</InfoRow>}
                  </>
                ) : (
                  <p className="text-sm text-gray-500">No supplier linked yet. Linking one adds this order to the supplier's profile; customers never see it.</p>
                )}
              </Card>

              {o.registrationDocuments?.length > 0 && (
                <Card title="Registration documents" icon="doc">
                  <ul className="space-y-2">
                    {o.registrationDocuments.map((d, i) => (
                      <li key={i}>
                        <a href={d.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-lg border border-gray-100 px-3 py-2 text-sm text-gray-700 transition hover:border-[#F41703]/40 hover:text-[#F41703]">
                          <Icon name="doc" className="h-4 w-4 flex-shrink-0" /><span className="truncate">{d.name || `Document ${i + 1}`}</span><Icon name="link" className="ml-auto h-3.5 w-3.5 flex-shrink-0" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}

              {o.notes && <Card title="Notes" icon="note"><p className="whitespace-pre-line text-sm text-gray-700">{o.notes}</p></Card>}
            </div>
          </Drawer>
        )
      })()}

      {/* ---------- Create order ---------- */}
      {showCreateModal && (
        <Modal title="Create new order" subtitle="Add the customer, buyer details and products" icon="bag" size="max-w-3xl" onClose={closeCreateModal} closeOnBackdrop={false}
          footer={<>
            <span className="mr-auto self-center text-sm text-gray-500">Order total <b className="ml-1 text-base tabular-nums text-gray-900">{money(orderTotal)}</b></span>
            <Button variant="secondary" onClick={closeCreateModal}>Cancel</Button>
            <Button icon="check" onClick={handleCreateOrder} disabled={creating}>{uploadingDocs ? 'Uploading documents…' : creating ? 'Creating…' : 'Create order'}</Button>
          </>}>
          <div className="space-y-4 bg-gray-50/70 p-5">
            <FormSection step={1} title="Customer" hint="The registered customer who placed this order">
              {loadingUsers ? (
                <div className="h-10 animate-pulse rounded-lg bg-gray-100" />
              ) : (
                <select value={newOrder.userId} onChange={(e) => setNewOrder({ ...newOrder, userId: e.target.value })} className={CONTROL} aria-label="Customer">
                  <option value="">Select a customer</option>
                  {users.map((u) => <option key={u._id} value={u._id}>{u.firstName} {u.lastName} ({u.email})</option>)}
                </select>
              )}
            </FormSection>

            <FormSection step={2} title="Buyer information" hint="Who receives the goods">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {[['firstName', 'First name'], ['middleName', 'Middle name'], ['lastName', 'Last name']].map(([f, l]) => (
                  <div key={f}><label className={LABEL}>{l}</label><input type="text" value={newOrder.shipperInfo[f]} onChange={(e) => setShipper(f, e.target.value)} className={CONTROL} placeholder={l} /></div>
                ))}
                <div>
                  <label className={LABEL}>PIN code</label>
                  <div className="relative">
                    <input type="text" value={newOrder.shipperInfo.pinCode}
                      onChange={(e) => {
                        const value = e.target.value.replace(/\D/g, '').slice(0, 6)
                        setShipper('pinCode', value)
                        setShowPinDropdown(true)
                        if (/^\d{6}$/.test(value)) handlePinCodeLookup(value)
                      }}
                      onFocus={() => { fetchPincodes(); setShowPinDropdown(true) }}
                      onBlur={() => setTimeout(() => setShowPinDropdown(false), 150)}
                      maxLength={6} inputMode="numeric" autoComplete="off" className={CONTROL} placeholder="6-digit PIN" />
                    {showPinDropdown && (
                      <div className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
                        {(() => {
                          const query = newOrder.shipperInfo.pinCode
                          const matches = pincodes.filter((pin) => pin.includes(query)).slice(0, 50)
                          if (matches.length === 0) return <div className="p-3 text-sm text-gray-500">{pincodes.length ? 'No PIN codes found' : 'Loading PIN codes…'}</div>
                          return matches.map((pin) => (
                            <div key={pin} onMouseDown={() => handlePinSelect(pin)}
                              className={`cursor-pointer border-b border-gray-100 px-4 py-2 text-sm last:border-0 hover:bg-gray-50 ${pin === newOrder.shipperInfo.pinCode ? 'bg-orange-50 font-medium' : ''}`}>{pin}</div>
                          ))
                        })()}
                      </div>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-gray-400">City and state fill in automatically</p>
                </div>
                {[['city', 'City'], ['state', 'State'], ['country', 'Country'], ['contactPerson', 'Contact person']].map(([f, l]) => (
                  <div key={f}><label className={LABEL}>{l}</label><input type="text" value={newOrder.shipperInfo[f]} onChange={(e) => setShipper(f, e.target.value)} className={CONTROL} placeholder={l} /></div>
                ))}
                <div className="md:col-span-2">
                  <label className={LABEL}>Contact number</label>
                  <PhoneInput value={newOrder.shipperInfo.contactNo} onChange={(v) => setShipper('contactNo', v)} placeholder="Phone number" ariaLabel="Buyer contact number" defaultCountry="in" />
                </div>
                <div className="md:col-span-3">
                  <label className={LABEL}>Address</label>
                  <input type="text" value={newOrder.shipperInfo.address}
                    onChange={(e) => setNewOrder({
                      ...newOrder,
                      shipperInfo: { ...newOrder.shipperInfo, address: e.target.value },
                      ...(newOrder.shippingSameAsBuyer ? { shippingAddress: e.target.value } : {}),
                      ...(newOrder.billingSameAsBuyer ? { billingAddress: e.target.value } : {})
                    })}
                    className={CONTROL} placeholder="Street, building, area" />
                  <div className="mt-2">
                    <div>
                      <GoogleAddressPicker latitude={newOrder.shipperInfo.latitude} longitude={newOrder.shipperInfo.longitude} country={newOrder.shipperInfo.country}
                        onPick={pickBuyerAddress} onClear={() => setNewOrder((prev) => ({ ...prev, shipperInfo: { ...prev.shipperInfo, latitude: null, longitude: null } }))} />
                    </div>
                    {newOrder.shipperInfo.latitude != null && newOrder.shipperInfo.longitude != null && (
                      <a href={`https://www.google.com/maps/search/?api=1&query=${newOrder.shipperInfo.latitude},${newOrder.shipperInfo.longitude}`} target="_blank" rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:border-[#F41703]/40 hover:text-[#F41703]">
                        <Icon name="link" className="h-3.5 w-3.5" />Open in Google Maps
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </FormSection>

            <FormSection step={3} title="Shipping & billing">
              <div className="grid gap-4 md:grid-cols-2">
                {[['shippingAddress', 'shippingSameAsBuyer', 'Shipping address'], ['billingAddress', 'billingSameAsBuyer', 'Billing address']].map(([field, same, label]) => (
                  <div key={field}>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-gray-600">{label}</label>
                      <label className="flex cursor-pointer items-center gap-1.5 text-xs text-gray-500">
                        <input type="checkbox" checked={newOrder[same]}
                          onChange={(e) => {
                            const checked = e.target.checked
                            setNewOrder({ ...newOrder, [same]: checked, ...(checked ? { [field]: newOrder.shipperInfo.address } : {}) })
                          }}
                          className="h-3.5 w-3.5 rounded border-gray-300 text-[#F41703] focus:ring-[#F41703]" />
                        Same as buyer
                      </label>
                    </div>
                    <textarea value={newOrder[field]} onChange={(e) => setNewOrder({ ...newOrder, [field]: e.target.value })} disabled={newOrder[same]} rows={3} className={CONTROL} placeholder={`Enter ${label.toLowerCase()}`} />
                  </div>
                ))}
              </div>
            </FormSection>

            <FormSection step={4} title="Products" hint="Search and add each product with its quantity and unit price">
              <div className="space-y-3">
                {newOrder.items.map((item, index) => (
                  <div key={index} className="rounded-xl border border-gray-200 bg-gray-50/60 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wide text-gray-400">Item {index + 1}</span>
                      {newOrder.items.length > 1 && (
                        <button type="button" onClick={() => removeItem(index)} className="inline-flex items-center gap-1 text-xs font-semibold text-gray-400 hover:text-red-600"><Icon name="trash" className="h-3.5 w-3.5" /> Remove</button>
                      )}
                    </div>
                    <div className="grid gap-3 md:grid-cols-[1fr_120px_140px_110px]">
                      <div className="relative">
                        <label className={LABEL}>Product</label>
                        <div className="relative">
                          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-gray-400"><Icon name={item.productName ? 'checkCircle' : 'search'} className={`h-4 w-4 ${item.productName ? 'text-emerald-500' : ''}`} /></span>
                          <input type="text" value={item.productName || (selectedProductIndex === index ? productSearch : '')}
                            readOnly={!!item.productName}
                            onChange={(e) => { setProductSearch(e.target.value); setShowProductDropdown(true); setSelectedProductIndex(index) }}
                            onFocus={() => { if (!item.productName) { setShowProductDropdown(true); setSelectedProductIndex(index) } }}
                            onBlur={() => setTimeout(() => setShowProductDropdown(false), 150)}
                            className={`${CONTROL} pl-9 pr-9 ${item.productName ? 'border-emerald-300 bg-emerald-50/40 font-medium' : ''}`}
                            placeholder="Search products by name…" />
                          {item.productName && (
                            <button type="button" onClick={() => handleProductClear(index)} aria-label="Change product" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:text-gray-600"><Icon name="close" className="h-4 w-4" /></button>
                          )}
                        </div>
                        {showProductDropdown && selectedProductIndex === index && !item.productName && (
                          <div className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
                            {loadingProducts ? (
                              <div className="p-3 text-sm text-gray-500">Loading products…</div>
                            ) : products.length === 0 ? (
                              <div className="p-3 text-sm text-gray-500">No products found</div>
                            ) : (
                              products.map((product) => (
                                <div key={product._id} onMouseDown={() => handleProductSelect(product, index)} className="cursor-pointer border-b border-gray-100 px-4 py-2.5 last:border-0 hover:bg-orange-50/60">
                                  <div className="text-sm font-medium text-gray-800">{product.productName}</div>
                                  <div className="text-xs text-gray-500">{product.category}{product.price != null && ` · $${Number(product.price).toFixed(2)}`}</div>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </div>
                      <div>
                        <label className={LABEL}>Quantity</label>
                        <input type="number" min="1" value={item.quantity} onChange={(e) => updateItem(index, 'quantity', parseInt(e.target.value) || 1)} className={CONTROL} />
                      </div>
                      <div>
                        <label className={LABEL}>Unit price ($)</label>
                        <input type="number" step="0.01" min="0" value={item.price}
                          onChange={(e) => { const value = parseFloat(e.target.value); updateItem(index, 'price', value >= 0 ? value : 0) }} className={CONTROL} />
                      </div>
                      <div>
                        <label className={LABEL}>Line total</label>
                        <p className="flex h-[38px] items-center justify-end font-semibold tabular-nums text-gray-900">{money((item.quantity || 0) * (item.price || 0))}</p>
                      </div>
                    </div>
                  </div>
                ))}
                <button type="button" onClick={addItem} className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-200 py-2.5 text-sm font-semibold text-gray-500 transition hover:border-[#F41703] hover:text-[#F41703]">
                  <Icon name="plus" /> Add another product
                </button>
              </div>
            </FormSection>

            <FormSection step={5} title="Registration documents" optional hint="Business registration documents – PDF or image, up to 10 MB each">
              <label className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border-2 border-dashed border-gray-200 bg-gray-50/60 px-4 py-5 text-center text-sm text-gray-500 transition hover:border-[#F41703] hover:text-[#F41703]">
                <Icon name="upload" className="h-6 w-6" />
                <span className="font-semibold">Click to add documents</span>
                <span className="text-xs text-gray-400">PDF, JPG or PNG</span>
                <input type="file" accept=".pdf,image/*" multiple className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files || [])
                    const valid = files.filter((f) => {
                      const okType = f.type === 'application/pdf' || f.type.startsWith('image/')
                      const okSize = f.size <= 10 * 1024 * 1024
                      if (!okType || !okSize) { notify(`${f.name}: only PDF or image files up to 10 MB are allowed`, 'error'); return false }
                      return true
                    })
                    setRegistrationDocs((prev) => [...prev, ...valid])
                    e.target.value = ''
                  }} />
              </label>
              {registrationDocs.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {registrationDocs.map((file, index) => (
                    <li key={`${file.name}-${index}`} className="flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2">
                      <Icon name="doc" className="h-4 w-4 flex-shrink-0 text-gray-400" />
                      <span className="truncate text-sm text-gray-700">{file.name}</span>
                      <span className="flex-shrink-0 text-xs text-gray-400">{(file.size / 1024).toFixed(0)} KB</span>
                      <button type="button" onClick={() => setRegistrationDocs((prev) => prev.filter((_, i) => i !== index))} aria-label={`Remove ${file.name}`} className="ml-auto flex-shrink-0 text-gray-400 hover:text-red-500"><Icon name="close" className="h-4 w-4" /></button>
                    </li>
                  ))}
                </ul>
              )}
            </FormSection>

            <FormSection step={6} title="Supplier" optional hint="The order will also appear in this supplier's profile. Customers never see it.">
              <SupplierPicker value={orderSupplier} onChange={setOrderSupplier} />
              {orderSupplier && (
                <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50/60 p-4">
                  <SupplierDetailsFields value={supplierDetails} onChange={setSupplierDetails} showActual={false} />
                </div>
              )}
            </FormSection>

            <FormSection step={7} title="Notes" optional>
              <textarea value={newOrder.notes} onChange={(e) => setNewOrder({ ...newOrder, notes: e.target.value })} className={CONTROL} placeholder="Anything the team should know about this order" rows={3} />
            </FormSection>
          </div>
        </Modal>
      )}

      {supplierModalOrder && (
        <OrderSupplierModal
          order={supplierModalOrder}
          onClose={() => setSupplierModalOrder(null)}
          onSaved={() => { setSupplierModalOrder(null); notify('Supplier details saved'); refresh() }}
        />
      )}

      {/* ---------- Update status ---------- */}
      {showStatusModal && selectedOrder && (
        <Modal title="Update order status" subtitle={`${selectedOrder.orderNumber} · ${customerName(selectedOrder)}`} icon="refresh" size="max-w-lg" onClose={closeStatus}
          footer={<>
            <Button variant="secondary" onClick={closeStatus}>Cancel</Button>
            {newStatus === TRANSPORT && (
              <Button variant="secondary" icon="arrowRight" disabled={savingStatus} onClick={() => saveStatus(true)}>Save & go to containers</Button>
            )}
            <Button icon="check" disabled={savingStatus || newStatus === selectedOrder.status} onClick={() => saveStatus(false)}>{savingStatus ? 'Saving…' : 'Update status'}</Button>
          </>}>
          <div className="p-5">
            <StatusStepper steps={ORDER_STATUSES} current={selectedOrder.status} value={newStatus} onChange={setNewStatus} disabled={savingStatus} />
            {newStatus === TRANSPORT && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-violet-200 bg-violet-50 p-3 text-sm text-violet-800">
                <Icon name="ship" className="mt-0.5 h-4 w-4 flex-shrink-0" />
                This order can then be loaded into a container on the Containers page.
              </div>
            )}
          </div>
        </Modal>
      )}

      {orderToDelete && (
        <ConfirmDialog
          title="Delete order?"
          message={<><b className="text-gray-900">{orderToDelete.orderNumber}</b> for {customerName(orderToDelete)} ({money(orderToDelete.totalAmount)}) will be permanently deleted.</>}
          hint="This cannot be undone."
          confirmLabel="Delete order"
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => setOrderToDelete(null)}
        />
      )}

      {noticeNode}
    </div>
  )
}

export default AdminOrders
