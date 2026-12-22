import React, { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthProvider'
import { getAllOrders, createOrder, updateOrderStatus, deleteOrder } from '../services/orderApi'
import { getAllUsers } from '../services/userApi'
import { getAllProducts } from '../services/productApi'
import { uploadDocument } from '../services/uploadApi'
import { can } from '../utils/permissions'
import { getSupplier } from '../services/supplierApi'
import { SupplierPicker, SupplierDetailsFields, OrderSupplierModal, emptySupplierDetails, validateSupplierDetails } from '../components/suppliers/OrderSupplier'

const STAGES = [
  { id: 'all', label: 'All Orders', statuses: null },
  { id: 'agreement', label: 'Under Agreement Signing', statuses: ['Under Agreement Signing'] },
  { id: 'sample', label: 'Under Sample Approval', statuses: ['Under Sample Approval'] },
  { id: 'production', label: 'Under Production', statuses: ['Under Production', 'Under Manufacturing'] },
  { id: 'inspection', label: 'Under Inspection', statuses: ['Under Inspection'] },
  { id: 'packing', label: 'Under Packing', statuses: ['Under Packing'] }
]

const AdminOrders = () => {
  const { user } = useAuth()
  const perm = (m, a = 'view') => can(user, m, a)
  const navigate = useNavigate()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [yearFilter, setYearFilter] = useState('')
  const [stageFilter, setStageFilter] = useState('all')
  const [stageCounts, setStageCounts] = useState({})
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showStatusModal, setShowStatusModal] = useState(false)
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [users, setUsers] = useState([])
  const [loadingUsers, setLoadingUsers] = useState(false)
  const [products, setProducts] = useState([])
  const [loadingProducts, setLoadingProducts] = useState(false)
  const [productSearch, setProductSearch] = useState('')
  const [showProductDropdown, setShowProductDropdown] = useState(false)
  const [selectedProductIndex, setSelectedProductIndex] = useState(null)
  const [newOrder, setNewOrder] = useState({
    userId: '',
    items: [{ productId: '', quantity: 1, price: 0, productName: '' }],
    shipperInfo: {
      firstName: '',
      middleName: '',
      lastName: '',
      address: '',
      city: '',
      state: '',
      country: '',
      pinCode: '',
      contactPerson: '',
      contactNo: ''
    },
    shippingAddress: '',
    billingAddress: '',
    shippingSameAsBuyer: false,
    billingSameAsBuyer: false,
    notes: ''
  })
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

  useEffect(() => {
    fetchStageCounts()
  }, [])

  useEffect(() => {
    fetchOrders()
  }, [searchTerm, statusFilter, yearFilter, stageFilter])

  useEffect(() => {
    if (showCreateModal) {
      fetchUsers()
      fetchProducts()
      fetchPincodes()
    }
  }, [showCreateModal])

  useEffect(() => {
    if (productSearch && showProductDropdown) {
      fetchProducts()
    }
  }, [productSearch])

  const fetchUsers = async () => {
    try {
      setLoadingUsers(true)
      const result = await getAllUsers()
      if (result.success) {
        setUsers(result.users)
      }
    } catch (error) {
      console.error('Error fetching users:', error)
    } finally {
      setLoadingUsers(false)
    }
  }

  const fetchProducts = async () => {
    try {
      setLoadingProducts(true)
      const result = await getAllProducts({ search: productSearch })
      if (result.success) {
        setProducts(result.products)
      }
    } catch (error) {
      console.error('Error fetching products:', error)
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
    } catch (error) {
      console.error('Error fetching pincodes:', error)
    }
  }

  const handlePinCodeLookup = async (pinCode) => {
    if (!/^\d{6}$/.test(pinCode)) return
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${pinCode}`)
      const data = await res.json()
      const office = data?.[0]?.PostOffice?.[0]
      if (office) {
        setNewOrder(prev => ({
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
    setNewOrder({
      ...newOrder,
      shipperInfo: { ...newOrder.shipperInfo, pinCode }
    })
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
    if (selectedProductIndex === index) {
      setSelectedProductIndex(null)
    }
  }

  const fetchStageCounts = async () => {
    try {
      const result = await getAllOrders()
      if (result.success) {
        const counts = { all: result.orders.length }
        STAGES.forEach((stage) => {
          if (stage.statuses) {
            counts[stage.id] = result.orders.filter((o) =>
              stage.statuses.includes(o.status)
            ).length
          }
        })
        setStageCounts(counts)
      }
    } catch (error) {
      console.error('Error fetching stage counts:', error)
    }
  }

  const fetchOrders = async () => {
    try {
      setLoading(true)
      const result = await getAllOrders({ search: searchTerm, status: statusFilter, year: yearFilter })
      if (result.success) {
        let filteredOrders = result.orders
        const stage = STAGES.find((s) => s.id === stageFilter)
        if (stage?.statuses) {
          filteredOrders = filteredOrders.filter((o) => stage.statuses.includes(o.status))
        }
        setOrders(filteredOrders)
      }
    } catch (error) {
      console.error('Error fetching orders:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleCreateOrder = async () => {
    // Validation
    if (!newOrder.userId) {
      alert('Please select a user')
      return
    }

    if (!newOrder.items || newOrder.items.length === 0) {
      alert('Please add at least one item')
      return
    }

    if (orderSupplier) {
      const problem = validateSupplierDetails(supplierDetails)
      if (problem) {
        alert(problem)
        return
      }
    }

    for (const item of newOrder.items) {
      if (!item.productId) {
        alert('Please select a product for all items')
        return
      }
      if (!item.quantity || item.quantity < 1) {
        alert('Quantity must be at least 1')
        return
      }
      if (!item.price || item.price < 0) {
        alert('Price must be a positive number')
        return
      }
    }

    try {
      let uploadedDocs = []
      if (registrationDocs.length > 0) {
        setUploadingDocs(true)
        for (const file of registrationDocs) {
          const result = await uploadDocument(file)
          if (!result.success || !result.documentUrl) {
            setUploadingDocs(false)
            alert(`Failed to upload ${file.name}. Please try again.`)
            return
          }
          uploadedDocs.push({
            name: file.name,
            url: result.documentUrl,
            publicId: result.publicId
          })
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
        setNewOrder({
          userId: '',
          items: [{ productId: '', quantity: 1, price: 0, productName: '' }],
          shipperInfo: {
            firstName: '',
            middleName: '',
            lastName: '',
            address: '',
            city: '',
            state: '',
            country: '',
            pinCode: '',
            contactPerson: '',
            contactNo: ''
          },
          shippingAddress: '',
          billingAddress: '',
          shippingSameAsBuyer: false,
          billingSameAsBuyer: false,
          notes: ''
        })
        fetchOrders()
        fetchStageCounts()
        if (backTo) navigate(`/suppliers/${backTo}?tab=orders`)
      } else {
        alert(result.message || 'Failed to create order')
      }
    } catch (error) {
      console.error('Error creating order:', error)
      alert('Failed to create order')
    }
  }

  const handleUpdateStatus = async () => {
    try {
      const result = await updateOrderStatus(selectedOrder._id, newStatus)
      if (result.success) {
        setShowStatusModal(false)
        setSelectedOrder(null)
        setNewStatus('')
        fetchOrders()
        fetchStageCounts()
      } else {
        alert(result.message || 'Failed to update status')
      }
    } catch (error) {
      console.error('Error updating status:', error)
      alert('Failed to update status')
    }
  }

  const handleUpdateStatusAndNavigate = async () => {
    try {
      const result = await updateOrderStatus(selectedOrder._id, newStatus)
      if (result.success) {
        setShowStatusModal(false)
        setSelectedOrder(null)
        setNewStatus('')
        fetchOrders()
        fetchStageCounts()
        // Navigate to container page after successful status update
        navigate('/containers', { state: { fromOrder: true, orderId: selectedOrder._id } })
      } else {
        alert(result.message || 'Failed to update status')
      }
    } catch (error) {
      console.error('Error updating status:', error)
      alert('Failed to update status')
    }
  }

  const handleDeleteOrder = async (orderId) => {
    if (!window.confirm('Are you sure you want to delete this order?')) return

    try {
      const result = await deleteOrder(orderId)
      if (result.success) {
        fetchOrders()
        fetchStageCounts()
      } else {
        alert(result.message || 'Failed to delete order')
      }
    } catch (error) {
      console.error('Error deleting order:', error)
      alert('Failed to delete order')
    }
  }

  const addItem = () => {
    setNewOrder({
      ...newOrder,
      items: [...newOrder.items, { productId: '', quantity: 1, price: 0, productName: '' }]
    })
  }

  const removeItem = (index) => {
    const items = newOrder.items.filter((_, i) => i !== index)
    setNewOrder({ ...newOrder, items })
  }

  const updateItem = (index, field, value) => {
    const items = [...newOrder.items]
    items[index][field] = value
    setNewOrder({ ...newOrder, items })
  }

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString('en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Orders</h1>
        <div className="flex items-center gap-3">
          {perm('orders','create') && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="bg-[#F41703] text-white px-4 py-2 rounded-lg font-medium hover:bg-[#D41503] transition"
          >
            Create Order
          </button>
          )}
        </div>
      </div>

      {/* Stage Filter Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        {STAGES.map((stage) => {
          const isActive = stageFilter === stage.id
          return (
            <button
              key={stage.id}
              onClick={() => setStageFilter(stage.id)}
              className={`rounded-xl border p-3 text-left transition-all ${
                isActive
                  ? 'border-[#F41703] bg-gradient-to-br from-[#F41703] to-[#F97316] text-white shadow-md'
                  : 'border-gray-200 bg-white text-gray-700 hover:border-[#F41703]/50 hover:shadow-sm'
              }`}
            >
              <p className={`text-xs font-medium ${isActive ? 'text-red-100' : 'text-gray-500'}`}>
                {stage.label}
              </p>
              <p className="text-xl font-bold mt-1">
                {stageCounts[stage.id] ?? '–'}
              </p>
            </button>
          )
        })}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl shadow-sm p-4 mb-6 border border-gray-100">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="flex-1">
            <input
              type="text"
              placeholder="Search orders..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
          >
            <option value="">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Order Placed">Order Placed</option>
            <option value="Under Agreement Signing">Under Agreement Signing</option>
            <option value="Under Sample Approval">Under Sample Approval</option>
            <option value="Under Production">Under Production</option>
            <option value="Under Manufacturing">Under Manufacturing</option>
            <option value="Under Inspection">Under Inspection</option>
            <option value="Under Packing">Under Packing</option>
            <option value="Transportation to Shipping Port/Airport">Transportation to Shipping Port/Airport</option>
            <option value="Under Delivery">Under Delivery</option>
            <option value="Delivered">Delivered</option>
          </select>
          <select
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            className="px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
          >
            <option value="">All Years</option>
            {[...Array(10)].map((_, i) => {
              const year = new Date().getFullYear() - i
              return (
                <option key={year} value={year}>
                  {year}
                </option>
              )
            })}
          </select>
          <button
            onClick={() => {
              setSearchTerm('')
              setStatusFilter('')
              setYearFilter('')
              setStageFilter('all')
            }}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors font-medium"
          >
            Clear Filters
          </button>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-gray-600">Loading...</div>
        ) : orders.length === 0 ? (
          <div className="p-12 text-center text-gray-500">No orders found</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Order No.</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Customer</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Supplier</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Items</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Quantity</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Amount</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Date</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {orders.map((order) => (
                  <tr key={order._id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 text-sm font-medium text-gray-800">{order.orderNumber}</td>
                    <td className="px-6 py-4">
                      <div>
                        <p className="text-sm font-medium text-gray-800">
                          {order.userId?.firstName} {order.userId?.lastName}
                        </p>
                        <p className="text-xs text-gray-500">{order.userId?.email}</p>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm">
                      {order.supplier ? (
                        <div className="min-w-[9rem]">
                          {perm('suppliers') ? (
                            <Link to={`/suppliers/${order.supplier._id}?tab=orders`} className="font-medium text-gray-800 hover:text-[#F41703] hover:underline">{order.supplier.companyName}</Link>
                          ) : (
                            <span className="font-medium text-gray-800">{order.supplier.companyName}</span>
                          )}
                          <p className="text-xs text-gray-500">{[order.supplier.supplierCode, order.supplierDetails?.poNumber && `PO ${order.supplierDetails.poNumber}`].filter(Boolean).join(' · ')}</p>
                        </div>
                      ) : perm('orders', 'edit') ? (
                        <button onClick={() => setSupplierModalOrder(order)} className="whitespace-nowrap text-xs font-semibold text-gray-500 hover:text-[#F41703]">+ Assign supplier</button>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600">
                      {order.items.map((item, i) => (
                        <div key={i} className="text-xs">{item.productName}</div>
                      ))}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600">{order.totalQuantity}</td>
                    <td className="px-6 py-4 text-sm text-gray-600">${order.totalAmount.toLocaleString()}</td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                        order.status === 'Delivered'
                          ? 'bg-green-100 text-green-700'
                          : order.status === 'Under Delivery'
                          ? 'bg-teal-100 text-teal-700'
                          : order.status === 'Transportation to Shipping Port/Airport'
                          ? 'bg-purple-100 text-purple-700'
                          : order.status === 'Under Packing'
                          ? 'bg-orange-100 text-orange-700'
                          : order.status === 'Under Inspection'
                          ? 'bg-yellow-100 text-yellow-700'
                          : order.status === 'Under Production' || order.status === 'Under Manufacturing'
                          ? 'bg-blue-100 text-blue-700'
                          : order.status === 'Under Sample Approval'
                          ? 'bg-cyan-100 text-cyan-700'
                          : order.status === 'Under Agreement Signing'
                          ? 'bg-indigo-100 text-indigo-700'
                          : order.status === 'Order Placed'
                          ? 'bg-gray-100 text-gray-700'
                          : order.status === 'Pending'
                          ? 'bg-gray-100 text-gray-700'
                          : 'bg-gray-100 text-gray-700'
                      }`}>
                        {order.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600">{formatDate(order.createdAt)}</td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        {order.status !== 'Delivered' && perm('orders','edit') && (
                          <button
                            onClick={() => {
                              setSelectedOrder(order)
                              setShowStatusModal(true)
                              setNewStatus(order.status)
                            }}
                            className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                          >
                            Update Status
                          </button>
                        )}
                        {perm('orders','edit') && order.supplier && (
                          <button
                            onClick={() => setSupplierModalOrder(order)}
                            className="text-gray-600 hover:text-gray-900 text-sm font-medium"
                          >
                            Supplier
                          </button>
                        )}
                        {perm('orders','delete') && (
<button
                          onClick={() => handleDeleteOrder(order._id)}
                          className="text-red-600 hover:text-red-800 text-sm font-medium"
                        >
                          Delete
                        </button>
)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Order Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-gray-800">Create New Order</h2>
                <button
                  onClick={closeCreateModal}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Select User</label>
                {loadingUsers ? (
                  <div className="text-sm text-gray-500">Loading users...</div>
                ) : (
                  <select
                    value={newOrder.userId}
                    onChange={(e) => setNewOrder({ ...newOrder, userId: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
                  >
                    <option value="">Select a user</option>
                    {users.map((user) => (
                      <option key={user._id} value={user._id}>
                        {user.firstName} {user.lastName} ({user.email})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Corresponding Buyer */}
              <div className="border-t pt-4">
                <h3 className="text-lg font-semibold text-gray-800 mb-4">Buyer Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">First Name</label>
                    <input
                      type="text"
                      value={newOrder.shipperInfo.firstName}
                      onChange={(e) => setNewOrder({
                        ...newOrder,
                        shipperInfo: { ...newOrder.shipperInfo, firstName: e.target.value }
                      })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
                      placeholder="Enter first name"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Middle Name</label>
                    <input
                      type="text"
                      value={newOrder.shipperInfo.middleName}
                      onChange={(e) => setNewOrder({
                        ...newOrder,
                        shipperInfo: { ...newOrder.shipperInfo, middleName: e.target.value }
                      })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
                      placeholder="Enter middle name"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Last Name</label>
                    <input
                      type="text"
                      value={newOrder.shipperInfo.lastName}
                      onChange={(e) => setNewOrder({
                        ...newOrder,
                        shipperInfo: { ...newOrder.shipperInfo, lastName: e.target.value }
                      })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
                      placeholder="Enter last name"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">PIN Code</label>
                    <div className="relative">
                      <input
                        type="text"
                        value={newOrder.shipperInfo.pinCode}
                        onChange={(e) => {
                          const value = e.target.value.replace(/\D/g, '').slice(0, 6)
                          setNewOrder({
                            ...newOrder,
                            shipperInfo: { ...newOrder.shipperInfo, pinCode: value }
                          })
                          setShowPinDropdown(true)
                          if (/^\d{6}$/.test(value)) handlePinCodeLookup(value)
                        }}
                        onFocus={() => {
                          fetchPincodes()
                          setShowPinDropdown(true)
                        }}
                        onBlur={() => setTimeout(() => setShowPinDropdown(false), 150)}
                        maxLength={6}
                        autoComplete="off"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
                        placeholder="Search PIN code"
                      />
                      {showPinDropdown && (
                        <div className="absolute z-10 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                          {(() => {
                            const query = newOrder.shipperInfo.pinCode
                            const matches = pincodes.filter((pin) => pin.includes(query)).slice(0, 50)
                            if (matches.length === 0) {
                              return <div className="p-3 text-sm text-gray-500">{pincodes.length ? 'No PIN codes found' : 'Loading PIN codes...'}</div>
                            }
                            return matches.map((pin) => (
                              <div
                                key={pin}
                                onMouseDown={() => handlePinSelect(pin)}
                                className={`px-4 py-2.5 cursor-pointer text-sm border-b border-gray-100 last:border-0 hover:bg-gray-50 ${pin === newOrder.shipperInfo.pinCode ? 'bg-orange-50 font-medium' : ''}`}
                              >
                                {pin}
                              </div>
                            ))
                          })()}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">City</label>
                    <input
                      type="text"
                      value={newOrder.shipperInfo.city}
                      onChange={(e) => setNewOrder({
                        ...newOrder,
                        shipperInfo: { ...newOrder.shipperInfo, city: e.target.value }
                      })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
                      placeholder="Enter city"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">State</label>
                    <input
                      type="text"
                      value={newOrder.shipperInfo.state}
                      onChange={(e) => setNewOrder({
                        ...newOrder,
                        shipperInfo: { ...newOrder.shipperInfo, state: e.target.value }
                      })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
                      placeholder="Enter state"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Country</label>
                    <input
                      type="text"
                      value={newOrder.shipperInfo.country}
                      onChange={(e) => setNewOrder({
                        ...newOrder,
                        shipperInfo: { ...newOrder.shipperInfo, country: e.target.value }
                      })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
                      placeholder="Enter country"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Contact Person</label>
                    <input
                      type="text"
                      value={newOrder.shipperInfo.contactPerson}
                      onChange={(e) => setNewOrder({
                        ...newOrder,
                        shipperInfo: { ...newOrder.shipperInfo, contactPerson: e.target.value }
                      })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
                      placeholder="Enter contact person name"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Contact No.</label>
                    <input
                      type="tel" inputMode="tel" autoComplete="tel"
                      value={newOrder.shipperInfo.contactNo}
                      onChange={(e) => setNewOrder({
                        ...newOrder,
                        shipperInfo: { ...newOrder.shipperInfo, contactNo: e.target.value }
                      })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
                      placeholder="Enter contact number"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-sm font-medium text-gray-700 mb-2">Address</label>
                    <input
                      type="text"
                      value={newOrder.shipperInfo.address}
                      onChange={(e) => setNewOrder({
                        ...newOrder,
                        shipperInfo: { ...newOrder.shipperInfo, address: e.target.value },
                        ...(newOrder.shippingSameAsBuyer ? { shippingAddress: e.target.value } : {}),
                        ...(newOrder.billingSameAsBuyer ? { billingAddress: e.target.value } : {})
                      })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
                      placeholder="Enter full address"
                    />
                  </div>
                </div>
              </div>

              <div className="border border-gray-200 rounded-lg p-4">
                <h3 className="text-lg font-semibold text-gray-800 mb-3">Registration Documents</h3>
                <p className="text-xs text-gray-500 mb-3">Upload business registration documents (PDF or image, max 10MB each)</p>
                <label className="inline-flex items-center gap-2 px-4 py-2 border border-dashed border-gray-300 rounded-lg text-sm text-gray-600 hover:border-[#F41703] hover:text-[#F41703] cursor-pointer transition">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Add Document
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const files = Array.from(e.target.files || [])
                      const valid = files.filter((f) => {
                        const okType = f.type === 'application/pdf' || f.type.startsWith('image/')
                        const okSize = f.size <= 10 * 1024 * 1024
                        if (!okType || !okSize) {
                          alert(`${f.name}: only PDF/image files up to 10MB are allowed`)
                          return false
                        }
                        return true
                      })
                      setRegistrationDocs((prev) => [...prev, ...valid])
                      e.target.value = ''
                    }}
                  />
                </label>
                {registrationDocs.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {registrationDocs.map((file, index) => (
                      <div key={`${file.name}-${index}`} className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <svg className="w-4 h-4 text-gray-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                          <span className="text-sm text-gray-700 truncate">{file.name}</span>
                          <span className="text-xs text-gray-400 flex-shrink-0">({(file.size / 1024).toFixed(0)} KB)</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setRegistrationDocs((prev) => prev.filter((_, i) => i !== index))}
                          className="text-gray-400 hover:text-red-500 flex-shrink-0 ml-2"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Shipping Address</label>
                <textarea
                  value={newOrder.shippingAddress}
                  onChange={(e) => setNewOrder({ ...newOrder, shippingAddress: e.target.value })}
                  disabled={newOrder.shippingSameAsBuyer}
                  className={`w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none ${newOrder.shippingSameAsBuyer ? 'bg-gray-100 text-gray-500 cursor-not-allowed' : ''}`}
                  placeholder="Enter shipping address"
                  rows={2}
                />
                <label className="mt-2 flex items-center gap-2 text-sm text-gray-600">
                  <input
                    type="checkbox"
                    checked={newOrder.shippingSameAsBuyer}
                    onChange={(e) => {
                      const checked = e.target.checked
                      setNewOrder({
                        ...newOrder,
                        shippingSameAsBuyer: checked,
                        ...(checked ? { shippingAddress: newOrder.shipperInfo.address } : {})
                      })
                    }}
                    className="w-4 h-4 text-[#F41703] border-gray-300 rounded focus:ring-[#F41703]"
                  />
                  Same as buyer address
                </label>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Billing Address</label>
                <textarea
                  value={newOrder.billingAddress}
                  onChange={(e) => setNewOrder({ ...newOrder, billingAddress: e.target.value })}
                  disabled={newOrder.billingSameAsBuyer}
                  className={`w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none ${newOrder.billingSameAsBuyer ? 'bg-gray-100 text-gray-500 cursor-not-allowed' : ''}`}
                  placeholder="Enter billing address"
                  rows={2}
                />
                <label className="mt-2 flex items-center gap-2 text-sm text-gray-600">
                  <input
                    type="checkbox"
                    checked={newOrder.billingSameAsBuyer}
                    onChange={(e) => {
                      const checked = e.target.checked
                      setNewOrder({
                        ...newOrder,
                        billingSameAsBuyer: checked,
                        ...(checked ? { billingAddress: newOrder.shipperInfo.address } : {})
                      })
                    }}
                    className="w-4 h-4 text-[#F41703] border-gray-300 rounded focus:ring-[#F41703]"
                  />
                  Same as buyer address
                </label>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Notes</label>
                <textarea
                  value={newOrder.notes}
                  onChange={(e) => setNewOrder({ ...newOrder, notes: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
                  placeholder="Enter notes"
                  rows={2}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Items</label>
                {newOrder.items.map((item, index) => (
                  <div key={index} className="border border-gray-200 rounded-lg p-4 mb-3 bg-gray-50">
                    <div className="relative mb-3">
                      <label className="block text-xs font-medium text-gray-600 mb-1">Search Product</label>
                      <div className="relative">
                        <input
                          type="text"
                          value={item.productName || productSearch}
                          onChange={(e) => {
                            setProductSearch(e.target.value)
                            setShowProductDropdown(true)
                            setSelectedProductIndex(index)
                          }}
                          onFocus={() => {
                            setShowProductDropdown(true)
                            setSelectedProductIndex(index)
                          }}
                          className={`w-full px-4 py-2 pr-10 border rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none ${
                            item.productName ? 'bg-white border-green-300' : 'border-gray-300'
                          }`}
                          placeholder={item.productName ? '' : 'Search products by name...'}
                        />
                        {item.productName && (
                          <button
                            type="button"
                            onClick={() => handleProductClear(index)}
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                          >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        )}
                      </div>
                      {showProductDropdown && selectedProductIndex === index && (
                        <div className="absolute z-10 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                          {loadingProducts ? (
                            <div className="p-3 text-sm text-gray-500">Loading products...</div>
                          ) : products.length === 0 ? (
                            <div className="p-3 text-sm text-gray-500">No products found</div>
                          ) : (
                            products.map((product) => (
                              <div
                                key={product._id}
                                onClick={() => handleProductSelect(product, index)}
                                className="px-4 py-3 hover:bg-gray-50 cursor-pointer border-b border-gray-100 last:border-0"
                              >
                                <div className="font-medium text-gray-800">{product.productName}</div>
                                <div className="text-xs text-gray-500">
                                  {product.category} • ${product.price?.toFixed(2) || 'N/A'}
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                    <div className="flex gap-3">
                      <div className="flex-1">
                        <label className="block text-xs font-medium text-gray-600 mb-1">Quantity</label>
                        <input
                          type="number"
                          min="1"
                          value={item.quantity}
                          onChange={(e) => updateItem(index, 'quantity', parseInt(e.target.value) || 1)}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
                        />
                      </div>
                      <div className="flex-1">
                        <label className="block text-xs font-medium text-gray-600 mb-1">Price</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={item.price}
                          onChange={(e) => {
                            const value = parseFloat(e.target.value)
                            updateItem(index, 'price', value >= 0 ? value : 0)
                          }}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
                        />
                      </div>
                      {newOrder.items.length > 1 && (
                        <div className="flex items-end">
                          <button
                            onClick={() => removeItem(index)}
                            className="px-3 py-2 text-red-600 hover:text-red-800 hover:bg-red-50 rounded-lg transition"
                          >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                <button
                  onClick={addItem}
                  className="w-full py-2 border-2 border-dashed border-gray-300 rounded-lg text-gray-600 hover:border-[#F41703] hover:text-[#F41703] transition font-medium"
                >
                  + Add Another Item
                </button>
              </div>

              {/* Supplier fulfilling the order (admin only, never shown to the customer) */}
              <div className="border-t pt-4">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-semibold text-gray-800">Supplier <span className="text-sm font-normal text-gray-400">(optional)</span></h3>
                    <p className="text-xs text-gray-500">The order will also appear in the Orders section of this supplier's profile. Customers never see it.</p>
                  </div>
                </div>
                <SupplierPicker value={orderSupplier} onChange={setOrderSupplier} />
                {orderSupplier && (
                  <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50/60 p-4">
                    <SupplierDetailsFields value={supplierDetails} onChange={setSupplierDetails} showActual={false} />
                  </div>
                )}
              </div>


            </div>

            <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
              <button
                onClick={closeCreateModal}
                className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateOrder}
                disabled={uploadingDocs}
                className="px-4 py-2 bg-[#F41703] text-white rounded-lg hover:bg-[#D41503] transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {uploadingDocs ? 'Uploading...' : 'Create Order'}
              </button>
            </div>
          </div>
        </div>
      )}

      {supplierModalOrder && (
        <OrderSupplierModal
          order={supplierModalOrder}
          onClose={() => setSupplierModalOrder(null)}
          onSaved={() => { setSupplierModalOrder(null); fetchOrders() }}
        />
      )}

      {/* Update Status Modal */}
      {showStatusModal && selectedOrder && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-gray-800">Update Order Status</h2>
                <button
                  onClick={() => {
                    setShowStatusModal(false)
                    setSelectedOrder(null)
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>

            <div className="p-6">
              <p className="text-sm text-gray-600 mb-4">
                Order: <span className="font-medium">{selectedOrder.orderNumber}</span>
              </p>
              <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
              >
                <option value="Pending">Pending</option>
                <option value="Order Placed">Order Placed</option>
                <option value="Under Agreement Signing">Under Agreement Signing</option>
                <option value="Under Sample Approval">Under Sample Approval</option>
                <option value="Under Production">Under Production</option>
                <option value="Under Manufacturing">Under Manufacturing</option>
                <option value="Under Inspection">Under Inspection</option>
                <option value="Under Packing">Under Packing</option>
                <option value="Transportation to Shipping Port/Airport">Transportation to Shipping Port/Airport</option>
                <option value="Under Delivery">Under Delivery</option>
                <option value="Delivered">Delivered</option>
              </select>
              {newStatus === 'Transportation to Shipping Port/Airport' && (
                <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                  <p className="text-sm text-blue-800">
                    ✓ This status will allow you to manage the order in the container page after updating.
                  </p>
                </div>
              )}
            </div>

            <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowStatusModal(false)
                  setSelectedOrder(null)
                }}
                className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleUpdateStatus}
                className="px-4 py-2 bg-[#F41703] text-white rounded-lg hover:bg-[#D41503] transition"
              >
                Update Status
              </button>
              {newStatus === 'Transportation to Shipping Port/Airport' && (
                <button
                  onClick={handleUpdateStatusAndNavigate}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
                >
                  Update & Go to Container
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminOrders
