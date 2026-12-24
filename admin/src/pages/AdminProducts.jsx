import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { getAllProducts, deleteProduct, createProduct, updateProduct } from '../services/productApi'
import ProductForm from '../components/ProductForm'
import { useAuth } from '../context/AuthProvider'
import { can } from '../utils/permissions'

/* ---------------- small building blocks ---------------- */
const ICON = {
  search: 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z',
  plus: 'M12 4v16m8-8H4',
  box: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
  check: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
  pause: 'M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z',
  draft: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.4-9.4a2 2 0 112.8 2.8L11.8 15H9v-2.8l8.6-8.6z',
  tag: 'M7 7h.01M7 3h5c.5 0 1 .2 1.4.6l7 7a2 2 0 010 2.8l-7 7a2 2 0 01-2.8 0l-7-7A2 2 0 013 12V7a4 4 0 014-4z',
  grid: 'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zm10 0a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zm10 0a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z',
  list: 'M4 6h16M4 12h16M4 18h16',
  edit: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.4-9.4a2 2 0 112.8 2.8L11.8 15H9v-2.8l8.6-8.6z',
  trash: 'M19 7l-.9 12.1A2 2 0 0116.1 21H7.9a2 2 0 01-2-1.9L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16',
  image: 'M4 16l4.6-4.6a2 2 0 012.8 0L16 16m-2-2l1.6-1.6a2 2 0 012.8 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z',
  calendar: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  star: 'M11.5 3.5l2.3 4.7 5.2.8-3.8 3.6.9 5.1-4.6-2.4-4.6 2.4.9-5.1L4 9l5.2-.8 2.3-4.7z',
  close: 'M6 18L18 6M6 6l12 12',
  alert: 'M12 9v4m0 4h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
  shield: 'M9 12l2 2 4-4m5.6-4A12 12 0 0112 2.9 12 12 0 013.4 6 12 12 0 003 9c0 5.6 3.8 10.3 9 11.6 5.2-1.3 9-6 9-11.6 0-1-.1-2-.4-3z',
  supplier: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4'
}
const Icon = ({ name, className = 'h-4 w-4' }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
    <path d={ICON[name]} />
  </svg>
)

const STATUS = {
  active: { label: 'Active', dot: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  inactive: { label: 'Inactive', dot: 'bg-gray-400', pill: 'bg-gray-100 text-gray-600 ring-gray-200' },
  draft: { label: 'Draft', dot: 'bg-amber-500', pill: 'bg-amber-50 text-amber-700 ring-amber-200' }
}
const statusOf = (p) => STATUS[p.status] || STATUS.draft

const SORTS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name', label: 'Name A–Z' },
  { value: 'updated', label: 'Recently updated' }
]

const imageOf = (p) => {
  const img = Array.isArray(p.images) ? p.images[0] : null
  return typeof img === 'string' ? img : img?.url || ''
}
const formatDate = (date) => (date ? new Date(date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')

const CONTROL = 'w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none transition focus:border-[#F41703] focus:ring-2 focus:ring-[#F41703]/15'

const StatusPill = ({ product }) => {
  const s = statusOf(product)
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${s.pill}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  )
}

// On/off switch for active ↔ inactive
const StatusSwitch = ({ product, busy, onToggle }) => {
  const on = product.status === 'active'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={busy}
      onClick={() => onToggle(product)}
      title={on ? 'Live on the website – click to hide' : 'Not on the website – click to publish'}
      className="group inline-flex items-center gap-2 text-xs font-medium text-gray-600 disabled:opacity-60"
    >
      <span className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors ${on ? 'bg-emerald-500' : 'bg-gray-300 group-hover:bg-gray-400'}`}>
        <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${on ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </span>
      {busy ? 'Saving…' : on ? 'Live' : product.status === 'draft' || !product.status ? 'Draft' : 'Hidden'}
    </button>
  )
}

const Badges = ({ product }) => (
  <>
    {product.origin === 'supplier_portal' && (
      <span className="inline-flex items-center gap-1 rounded-md bg-white/95 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-700 shadow-sm ring-1 ring-indigo-100" title="Published from a verified supplier product">
        <Icon name="supplier" className="h-3 w-3" /> Supplier
      </span>
    )}
    {product.bis?.status && (
      <span className={`inline-flex items-center gap-1 rounded-md bg-white/95 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide shadow-sm ring-1 ${product.bis.status === 'applicable' ? 'text-emerald-700 ring-emerald-100' : 'text-gray-600 ring-gray-200'}`}>
        <Icon name="shield" className="h-3 w-3" /> {product.bis.status === 'applicable' ? 'BIS' : 'No BIS'}
      </span>
    )}
  </>
)

const Modal = ({ children, onClose, size = 'max-w-md' }) =>
  createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-gray-900/40 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ${size}`}>{children}</div>
    </div>,
    document.body
  )

/* ---------------- page ---------------- */
const AdminProducts = () => {
  const { user } = useAuth()
  const perm = (m, a = 'view') => can(user, m, a)
  const canCreate = perm('products', 'create')
  const canEdit = perm('products', 'edit')
  const canDelete = perm('products', 'delete')

  const [allProducts, setAllProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('')
  const [selectedSubCategory, setSelectedSubCategory] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sort, setSort] = useState('newest')
  const [view, setView] = useState(() => localStorage.getItem('admin_products_view') || 'grid')
  const [showModal, setShowModal] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [productToDelete, setProductToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [toggling, setToggling] = useState(null)
  const [notice, setNotice] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)

  // Search the server 300 ms after typing stops
  useEffect(() => {
    const t = setTimeout(() => setSearchTerm(searchInput.trim()), 300)
    return () => clearTimeout(t)
  }, [searchInput])

  useEffect(() => {
    let cancelled = false
    const run = async () => {
      setLoading(true)
      const result = await getAllProducts(searchTerm ? { search: searchTerm } : {})
      if (cancelled) return
      if (result.success) {
        setAllProducts(Array.isArray(result.products) ? result.products : Array.isArray(result.data) ? result.data : [])
        setError('')
      } else {
        setError(result.message || 'Could not load products')
      }
      setLoading(false)
    }
    run()
    return () => { cancelled = true }
  }, [searchTerm, reloadKey])

  useEffect(() => { localStorage.setItem('admin_products_view', view) }, [view])
  useEffect(() => { setSelectedSubCategory('') }, [selectedCategory])
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 3500)
    return () => clearTimeout(t)
  }, [notice])

  // Category -> sub category tree built from all products (filters + form suggestions)
  const categoryTree = useMemo(() => allProducts.reduce((tree, p) => {
    if (!p.category) return tree
    tree[p.category] = tree[p.category] || []
    if (p.subCategory && !tree[p.category].includes(p.subCategory)) tree[p.category].push(p.subCategory)
    return tree
  }, {}), [allProducts])
  const categoryOptions = Object.keys(categoryTree).sort()
  const subCategoryOptions = (selectedCategory ? categoryTree[selectedCategory] || [] : [...new Set(Object.values(categoryTree).flat())]).slice().sort()

  const statusCounts = useMemo(() => ({
    all: allProducts.length,
    active: allProducts.filter((p) => p.status === 'active').length,
    inactive: allProducts.filter((p) => p.status === 'inactive').length,
    draft: allProducts.filter((p) => !p.status || p.status === 'draft').length
  }), [allProducts])

  const products = useMemo(() => {
    let list = allProducts
    if (selectedCategory) list = list.filter((p) => p.category === selectedCategory)
    if (selectedSubCategory) list = list.filter((p) => p.subCategory === selectedSubCategory)
    if (statusFilter === 'draft') list = list.filter((p) => !p.status || p.status === 'draft')
    else if (statusFilter !== 'all') list = list.filter((p) => p.status === statusFilter)
    const by = {
      newest: (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
      oldest: (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0),
      updated: (a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0),
      name: (a, b) => String(a.productName || '').localeCompare(String(b.productName || ''))
    }
    return [...list].sort(by[sort])
  }, [allProducts, selectedCategory, selectedSubCategory, statusFilter, sort])

  const filtersOn = !!(searchInput || selectedCategory || selectedSubCategory || statusFilter !== 'all')
  const clearFilters = () => { setSearchInput(''); setSelectedCategory(''); setSelectedSubCategory(''); setStatusFilter('all') }

  const replace = (slug, product) => setAllProducts((list) => list.map((p) => (p.slug === slug ? product : p)))

  const handleToggleStatus = async (product) => {
    const newStatus = product.status === 'active' ? 'inactive' : 'active'
    setToggling(product.slug)
    const result = await updateProduct(product.slug, { ...product, status: newStatus })
    setToggling(null)
    if (result.success) {
      replace(product.slug, { ...product, status: newStatus })
      setNotice({ type: 'success', text: newStatus === 'active' ? `"${product.productName}" is now live on the website` : `"${product.productName}" is hidden from the website` })
    } else {
      setNotice({ type: 'error', text: result.message || 'Could not change the status' })
    }
  }

  const confirmDelete = async () => {
    setDeleting(true)
    const result = await deleteProduct(productToDelete.slug)
    setDeleting(false)
    if (result.success) {
      setAllProducts((list) => list.filter((p) => p.slug !== productToDelete.slug))
      setNotice({ type: 'success', text: `"${productToDelete.productName}" deleted` })
      setProductToDelete(null)
    } else {
      setNotice({ type: 'error', text: result.message || 'Could not delete the product' })
    }
  }

  const openForm = (product = null) => { setEditingProduct(product); setShowModal(true) }
  const closeForm = () => { setShowModal(false); setEditingProduct(null) }

  const handleFormSubmit = async (productData) => {
    try {
      if (editingProduct) {
        const result = await updateProduct(editingProduct.slug, productData)
        if (result.success) {
          replace(editingProduct.slug, result.product)
          setNotice({ type: 'success', text: 'Product updated' })
          closeForm()
        } else setNotice({ type: 'error', text: result.message || 'Could not save the product' })
      } else {
        const result = await createProduct(productData)
        if (result.success) {
          setAllProducts((list) => [result.product, ...list])
          setNotice({ type: 'success', text: 'Product added' })
          closeForm()
        } else setNotice({ type: 'error', text: result.message || 'Could not add the product' })
      }
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Could not save the product' })
    }
  }

  const STAT_CARDS = [
    { key: 'all', label: 'Total products', value: statusCounts.all, icon: 'box', tone: 'text-[#F41703] bg-red-50' },
    { key: 'active', label: 'Live on website', value: statusCounts.active, icon: 'check', tone: 'text-emerald-600 bg-emerald-50' },
    { key: 'inactive', label: 'Hidden', value: statusCounts.inactive, icon: 'pause', tone: 'text-gray-500 bg-gray-100' },
    { key: 'draft', label: 'Drafts', value: statusCounts.draft, icon: 'draft', tone: 'text-amber-600 bg-amber-50' }
  ]

  const ActionButtons = ({ product, compact }) => (
    <div className="flex items-center gap-1.5">
      {canEdit && (
        <button type="button" onClick={() => openForm(product)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 transition hover:border-[#F41703] hover:text-[#F41703] ${compact ? 'h-8 w-8' : 'px-3 py-1.5'}`}
          aria-label={`Edit ${product.productName}`} title="Edit">
          <Icon name="edit" />{!compact && 'Edit'}
        </button>
      )}
      {canDelete && (
        <button type="button" onClick={() => setProductToDelete(product)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
          aria-label={`Delete ${product.productName}`} title="Delete">
          <Icon name="trash" />
        </button>
      )}
    </div>
  )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Products</h1>
          <p className="mt-1 text-sm text-gray-500">Manage the catalogue shown on the website – {statusCounts.active} live, {categoryOptions.length} categories.</p>
        </div>
        {canCreate && (
          <button type="button" onClick={() => openForm()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#F41703] to-[#F97316] px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-orange-500/20 transition hover:shadow-lg hover:shadow-orange-500/30">
            <Icon name="plus" className="h-4 w-4" /> Add new product
          </button>
        )}
      </div>

      {/* Stats (click to filter) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {STAT_CARDS.map((c) => {
          const on = statusFilter === c.key
          return (
            <button key={c.key} type="button" onClick={() => setStatusFilter(c.key)} aria-pressed={on}
              className={`flex items-center gap-3 rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${on ? 'border-[#F41703]/40 ring-2 ring-[#F41703]/10' : 'border-gray-100'}`}>
              <span className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl ${c.tone}`}><Icon name={c.icon} className="h-5 w-5" /></span>
              <span className="min-w-0">
                <span className="block text-2xl font-bold leading-tight text-gray-900">{loading && !allProducts.length ? '–' : c.value}</span>
                <span className="block truncate text-xs font-medium text-gray-500">{c.label}</span>
              </span>
            </button>
          )
        })}
      </div>

      {/* Toolbar */}
      <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-gray-400"><Icon name="search" /></span>
            <input type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Search by name, category or description…" aria-label="Search products" className={`${CONTROL} pl-9`} />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:flex lg:w-auto">
            <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} aria-label="Filter by category" className={`${CONTROL} lg:w-44`}>
              <option value="">All categories</option>
              {categoryOptions.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={selectedSubCategory} onChange={(e) => setSelectedSubCategory(e.target.value)} aria-label="Filter by sub category" className={`${CONTROL} lg:w-44`}>
              <option value="">All sub categories</option>
              {subCategoryOptions.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort products" className={`${CONTROL} col-span-2 sm:col-span-1 lg:w-40`}>
              {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-1 self-start rounded-lg bg-gray-100 p-1 lg:self-auto" role="group" aria-label="View">
            {[['grid', 'Grid view'], ['list', 'List view']].map(([v, label]) => (
              <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} title={label}
                className={`flex h-8 w-8 items-center justify-center rounded-md transition ${view === v ? 'bg-white text-[#F41703] shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                <Icon name={v} />
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3">
          <div className="flex flex-wrap gap-1.5">
            {[['all', 'All'], ['active', 'Live'], ['inactive', 'Hidden'], ['draft', 'Draft']].map(([k, label]) => (
              <button key={k} type="button" onClick={() => setStatusFilter(k)} aria-pressed={statusFilter === k}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${statusFilter === k ? 'bg-[#F41703] text-white shadow-sm' : 'bg-gray-50 text-gray-600 ring-1 ring-gray-200 hover:bg-gray-100'}`}>
                {label} <span className={statusFilter === k ? 'text-white/80' : 'text-gray-400'}>{statusCounts[k]}</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-gray-500">
            Showing <b className="text-gray-800">{products.length}</b> of {allProducts.length} products
            {filtersOn && <button type="button" onClick={clearFilters} className="ml-2 font-semibold text-[#F41703] hover:underline">Clear filters</button>}
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <Icon name="alert" className="h-5 w-5 flex-shrink-0" />
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="font-semibold underline">Retry</button>
        </div>
      )}

      {/* Content */}
      {loading && !allProducts.length ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
              <div className="aspect-[4/3] animate-pulse bg-gray-100" />
              <div className="space-y-2 p-4">
                <div className="h-3 w-1/3 animate-pulse rounded bg-gray-100" />
                <div className="h-4 w-3/4 animate-pulse rounded bg-gray-100" />
                <div className="h-3 w-full animate-pulse rounded bg-gray-100" />
              </div>
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-[#F41703]"><Icon name="box" className="h-7 w-7" /></span>
          <h3 className="mt-4 text-base font-semibold text-gray-900">{filtersOn ? 'No products match these filters' : 'No products yet'}</h3>
          <p className="mt-1 max-w-sm text-sm text-gray-500">{filtersOn ? 'Try another search or clear the filters to see every product.' : 'Add your first product to start building the website catalogue.'}</p>
          <div className="mt-5 flex gap-2">
            {filtersOn && <button type="button" onClick={clearFilters} className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Clear filters</button>}
            {canCreate && <button type="button" onClick={() => openForm()} className="rounded-lg bg-gradient-to-r from-[#F41703] to-[#F97316] px-4 py-2 text-sm font-semibold text-white">Add product</button>}
          </div>
        </div>
      ) : view === 'grid' ? (
        <div className={`grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {products.map((product) => {
            const img = imageOf(product)
            const hidden = product.status === 'inactive'
            return (
              <article key={product._id || product.slug} className="group flex flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition duration-200 hover:-translate-y-1 hover:border-gray-200 hover:shadow-lg">
                <div className="relative aspect-[4/3] overflow-hidden bg-gradient-to-br from-gray-50 to-gray-100">
                  {img ? (
                    <img src={img} alt={product.productName} loading="lazy"
                      className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${hidden ? 'opacity-60 grayscale' : ''}`} />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-gray-300">
                      <Icon name="image" className="h-10 w-10" />
                      <span className="text-xs font-medium text-gray-400">No image</span>
                    </div>
                  )}
                  <div className="absolute left-3 top-3"><StatusPill product={product} /></div>
                  <div className="absolute right-3 top-3 flex flex-col items-end gap-1"><Badges product={product} /></div>
                  {product.images?.length > 1 && (
                    <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-md bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-gray-700 shadow-sm">
                      <Icon name="image" className="h-3 w-3" /> {product.images.length}
                    </span>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <p className="flex min-w-0 items-center gap-1 text-[11px] font-semibold uppercase tracking-wide">
                    <span className={`truncate ${hidden ? 'text-gray-400' : 'text-[#F41703]'}`}>{product.category || 'Uncategorised'}</span>
                    {product.subCategory && <><span className="text-gray-300">›</span><span className="truncate text-gray-500">{product.subCategory}</span></>}
                  </p>
                  <h3 className={`mt-1.5 line-clamp-2 font-semibold leading-snug ${hidden ? 'text-gray-500' : 'text-gray-900'}`} title={product.productName}>{product.productName}</h3>
                  <p className="mt-1 mb-4 line-clamp-2 text-sm text-gray-500">{product.shortDescription || 'No short description yet.'}</p>

                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                    <span className="inline-flex items-center gap-1"><Icon name="calendar" className="h-3.5 w-3.5" />{formatDate(product.createdAt)}</span>
                    <span className="inline-flex items-center gap-1"><Icon name="star" className="h-3.5 w-3.5" />{product.features?.length || 0} features</span>
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-gray-100 pt-3">
                    {canEdit ? <StatusSwitch product={product} busy={toggling === product.slug} onToggle={handleToggleStatus} /> : <StatusPill product={product} />}
                    <ActionButtons product={product} />
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className={`overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition-opacity ${loading ? 'opacity-60' : ''}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-100 bg-gray-50/70 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-3">Product</th>
                  <th className="hidden px-4 py-3 md:table-cell">Category</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="hidden px-4 py-3 lg:table-cell">Added</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {products.map((product) => {
                  const img = imageOf(product)
                  return (
                    <tr key={product._id || product.slug} className="transition hover:bg-orange-50/30">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-12 w-12 flex-shrink-0 overflow-hidden rounded-lg bg-gray-100">
                            {img ? <img src={img} alt="" loading="lazy" className="h-full w-full object-cover" /> : <div className="flex h-full w-full items-center justify-center text-gray-300"><Icon name="image" className="h-5 w-5" /></div>}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-gray-900">{product.productName}</p>
                            <p className="truncate text-xs text-gray-500">{product.shortDescription}</p>
                            <div className="mt-1 flex gap-1 md:hidden"><span className="text-[11px] text-[#F41703]">{product.category}</span></div>
                          </div>
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 md:table-cell">
                        <p className="font-medium text-gray-700">{product.category || '—'}</p>
                        {product.subCategory && <p className="text-xs text-gray-500">{product.subCategory}</p>}
                      </td>
                      <td className="px-4 py-3">
                        {canEdit ? <StatusSwitch product={product} busy={toggling === product.slug} onToggle={handleToggleStatus} /> : <StatusPill product={product} />}
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-xs text-gray-500 lg:table-cell">{formatDate(product.createdAt)}</td>
                      <td className="px-5 py-3"><div className="flex justify-end"><ActionButtons product={product} compact /></div></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / edit */}
      {showModal && (
        <Modal onClose={closeForm} size="max-w-4xl">
          <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-6 py-4">
            <div>
              <h2 className="text-lg font-bold text-gray-900">{editingProduct ? 'Edit product' : 'Add new product'}</h2>
              <p className="text-xs text-gray-500">{editingProduct ? editingProduct.productName : 'Fill in the details buyers will see on the website.'}</p>
            </div>
            <button type="button" onClick={closeForm} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600" aria-label="Close"><Icon name="close" className="h-5 w-5" /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-6">
            <ProductForm product={editingProduct} categoryTree={categoryTree} onSubmit={handleFormSubmit} onCancel={closeForm} />
          </div>
        </Modal>
      )}

      {/* Delete */}
      {productToDelete && (
        <Modal onClose={() => !deleting && setProductToDelete(null)}>
          <div className="p-6">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600"><Icon name="trash" className="h-6 w-6" /></span>
            <h2 className="mt-4 text-lg font-bold text-gray-900">Delete product?</h2>
            <p className="mt-1 text-sm text-gray-600"><b className="text-gray-900">{productToDelete.productName}</b> will be removed from the catalogue and the website. This cannot be undone.</p>
            <p className="mt-2 text-xs text-gray-500">To take it off the website temporarily, switch it to Hidden instead.</p>
          </div>
          <div className="flex justify-end gap-2 border-t border-gray-100 bg-gray-50 px-6 py-3">
            <button type="button" onClick={() => setProductToDelete(null)} disabled={deleting} className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="button" onClick={confirmDelete} disabled={deleting} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">{deleting ? 'Deleting…' : 'Delete product'}</button>
          </div>
        </Modal>
      )}

      {/* Notice */}
      {notice && createPortal(
        <div role="status" className={`fixed bottom-5 right-5 z-[1100] flex max-w-sm items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium shadow-lg ${notice.type === 'error' ? 'bg-red-600 text-white' : 'bg-white text-gray-800 ring-1 ring-gray-200'}`}>
          {notice.type === 'error' ? <Icon name="alert" className="h-4 w-4" /> : <span className="text-emerald-600"><Icon name="check" className="h-4 w-4" /></span>}
          {notice.text}
        </div>,
        document.body
      )}
    </div>
  )
}

export default AdminProducts
