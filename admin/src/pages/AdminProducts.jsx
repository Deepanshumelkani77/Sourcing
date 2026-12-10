import React, { useEffect, useState } from 'react'
import { getAllProducts, deleteProduct, createProduct, updateProduct } from '../services/productApi'
import ProductForm from '../components/ProductForm'
import { useAuth } from '../context/AuthProvider'
import { can } from '../utils/permissions'

const AdminProducts = () => {
  const { user } = useAuth()
  const perm = (m, a = 'view') => can(user, m, a)
  const [products, setProducts] = useState([])
  const [allProducts, setAllProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedMainCategory, setSelectedMainCategory] = useState('Main Category')
  const [selectedCategory, setSelectedCategory] = useState('Category')
  const [statusFilter, setStatusFilter] = useState('all')
  const [showModal, setShowModal] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [productToDelete, setProductToDelete] = useState(null)

  useEffect(() => {
    fetchProducts()
  }, [searchTerm, selectedCategory, selectedMainCategory, statusFilter])

  const fetchProducts = async () => {
    try {
      setLoading(true)
      const result = await getAllProducts({ search: searchTerm })
      if (result.success) {
        const allProductsData = result.products || result
        setAllProducts(allProductsData)

        // Filter products based on selected category, main category, and status
        let filtered = allProductsData
        if (selectedMainCategory && selectedMainCategory !== 'Main Category') {
          filtered = filtered.filter(p => p.mainCategory === selectedMainCategory)
        }
        if (selectedCategory && selectedCategory !== 'Category') {
          filtered = filtered.filter(p => p.category === selectedCategory)
        }
        if (statusFilter !== 'all') {
          filtered = filtered.filter(p => p.status === statusFilter)
        }
        setProducts(filtered)
      }
    } catch (error) {
      console.error('Error fetching products:', error)
    } finally {
      setLoading(false)
    }
  }

  // Reset category when main category changes
  useEffect(() => {
    setSelectedCategory('Category')
  }, [selectedMainCategory])

  const handleEdit = (product) => {
    setEditingProduct(product)
    setShowModal(true)
  }

  const handleDelete = (product) => {
    setProductToDelete(product)
    setShowDeleteModal(true)
  }

  const confirmDelete = async () => {
    try {
      const result = await deleteProduct(productToDelete.slug)
      if (result.success) {
        setProducts(products.filter(p => p.slug !== productToDelete.slug))
        setAllProducts(allProducts.filter(p => p.slug !== productToDelete.slug))
        setShowDeleteModal(false)
        setProductToDelete(null)
      }
    } catch (error) {
      console.error('Error deleting product:', error)
    }
  }

  const handleToggleStatus = async (product) => {
    try {
      const newStatus = product.status === 'active' ? 'inactive' : 'active'
      const result = await updateProduct(product.slug, { ...product, status: newStatus })
      if (result.success) {
        setProducts(products.map(p => p.slug === product.slug ? { ...p, status: newStatus } : p))
        setAllProducts(allProducts.map(p => p.slug === product.slug ? { ...p, status: newStatus } : p))
      }
    } catch (error) {
      console.error('Error toggling product status:', error)
    }
  }

  const handleAddNew = () => {
    setEditingProduct(null)
    setShowModal(true)
  }

  const handleFormSubmit = async (productData) => {
    try {
      if (editingProduct) {
        const result = await updateProduct(editingProduct.slug, productData)
        if (result.success) {
          setProducts(products.map(p => p.slug === editingProduct.slug ? result.product : p))
          setAllProducts(allProducts.map(p => p.slug === editingProduct.slug ? result.product : p))
          setShowModal(false)
          setEditingProduct(null)
        }
      } else {
        const result = await createProduct(productData)
        if (result.success) {
          setProducts([...products, result.product])
          setAllProducts([...allProducts, result.product])
          setShowModal(false)
        }
      }
    } catch (error) {
      console.error('Error saving product:', error)
    }
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-700'
      case 'inactive':
        return 'bg-red-100 text-red-700'
      case 'draft':
      default:
        return 'bg-yellow-100 text-yellow-700'
    }
  }

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString('en-US', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    })
  }

  // Get unique main categories and their categories from all products
  const mainCategories = ['Main Category', ...new Set(allProducts.map(p => p.mainCategory).filter(Boolean))]

  // Get categories for selected main category
  const categoriesForMainCategory = selectedMainCategory && selectedMainCategory !== 'Main Category'
    ? ['Category', ...new Set(allProducts
        .filter(p => p.mainCategory === selectedMainCategory)
        .map(p => p.category)
        .filter(Boolean)
      )]
    : ['Category', ...new Set(allProducts.map(p => p.category).filter(Boolean))]

  // Count products by status
  const statusCounts = {
    all: allProducts.length,
    active: allProducts.filter(p => p.status === 'active').length,
    inactive: allProducts.filter(p => p.status === 'inactive').length,
    draft: allProducts.filter(p => p.status === 'draft').length
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Products</h1>
        {perm('products','create') && (
        <button
          onClick={handleAddNew}
          className="px-4 py-2 bg-gradient-to-r from-[#F41703] to-[#F97316] text-white rounded-lg hover:opacity-90 transition-opacity font-medium"
        >
          Add New Product
        </button>
        )}
      </div>

      {/* Search and Filter */}
      <div className="bg-white rounded-xl shadow-sm p-4 mb-6 border border-gray-100">
        <div className="flex gap-4">
          <input
            type="text"
            placeholder="Search products..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="flex-1 px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none"
          />
          <select
            value={selectedMainCategory || 'Main Category'}
            onChange={(e) => setSelectedMainCategory(e.target.value === 'Main Category' ? '' : e.target.value)}
            className="w-48 px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none bg-white"
          >
            {mainCategories.map(mainCat => (
              <option key={mainCat} value={mainCat}>
                {mainCat}
              </option>
            ))}
          </select>
          <select
            value={selectedCategory || 'Category'}
            onChange={(e) => setSelectedCategory(e.target.value === 'Category' ? '' : e.target.value)}
            className="w-48 px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none bg-white"
          >
            {categoriesForMainCategory.map(category => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-40 px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none bg-white"
          >
            <option value="all">All ({statusCounts.all})</option>
            <option value="active">Active ({statusCounts.active})</option>
            <option value="inactive">Inactive ({statusCounts.inactive})</option>
            <option value="draft">Draft ({statusCounts.draft})</option>
          </select>
        </div>
      </div>

      {/* Products Grid */}
      {loading ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center text-gray-600">
          Loading...
        </div>
      ) : products.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center text-gray-500">
          No products found
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {products.map((product) => (
            <div
              key={product._id}
              className={`bg-white rounded-xl shadow-sm border overflow-hidden hover:shadow-md transition-shadow ${
                product.status === 'inactive'
                  ? 'border-gray-200 opacity-75'
                  : 'border-gray-100'
              }`}
            >
              {/* Product Image */}
              <div className="h-48 bg-gray-100 relative">
                {product.images && product.images.length > 0 ? (
                  <img
                    src={product.images[0]}
                    alt={product.productName}
                    className={`w-full h-full object-cover ${
                      product.status === 'inactive' ? 'grayscale' : ''
                    }`}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-400">
                    No Image
                  </div>
                )}
                <div className="absolute top-3 right-3">
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(product.status)}`}>
                    {product.status || 'draft'}
                  </span>
                </div>
                {product.status === 'inactive' && (
                  <div className="absolute inset-0 bg-black/5 flex items-center justify-center">
                    <span className="bg-gray-800/80 text-white px-3 py-1 rounded-full text-xs font-medium">
                      Inactive
                    </span>
                  </div>
                )}
              </div>

              {/* Product Info */}
              <div className="p-4">
                {product.origin === 'supplier_portal' && (
                  <span className="mb-2 inline-block rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-700" title="Published from a verified supplier product">
                    From supplier
                  </span>
                )}
                {product.bis?.status && (
                  <span
                    className={`mb-2 ml-1 inline-block rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                      product.bis.status === 'applicable' ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {product.bis.status === 'applicable' ? 'BIS applicable' : 'BIS not applicable'}
                  </span>
                )}
                <div className="mb-2">
                  {product.mainCategory && (
                    <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider mr-2">
                      {product.mainCategory}
                    </span>
                  )}
                  <span className={`text-xs font-medium uppercase tracking-wider ${
                    product.status === 'inactive' ? 'text-gray-400' : 'text-[#F41703]'
                  }`}>
                    {product.category}
                  </span>
                  {product.subCategory && (
                    <span className={`text-xs ml-2 ${
                      product.status === 'inactive' ? 'text-gray-400' : 'text-gray-500'
                    }`}>
                      {product.subCategory}
                    </span>
                  )}
                </div>

                <h3 className={`font-semibold mb-2 line-clamp-2 ${
                  product.status === 'inactive' ? 'text-gray-500' : 'text-gray-800'
                }`}>
                  {product.productName}
                </h3>

                <p className={`text-sm mb-3 line-clamp-2 ${
                  product.status === 'inactive' ? 'text-gray-400' : 'text-gray-600'
                }`}>
                  {product.shortDescription}
                </p>

                <div className={`flex items-center justify-between text-xs mb-4 ${
                  product.status === 'inactive' ? 'text-gray-400' : 'text-gray-500'
                }`}>
                  <span>{formatDate(product.createdAt)}</span>
                  <span>{product.features?.length || 0} features</span>
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                  {perm('products','edit') && (
<button
                    onClick={() => handleEdit(product)}
                    className="flex-1 px-3 py-2 text-sm font-medium text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
                  >
                    Edit
                  </button>
)}
                  {perm('products','edit') && (
<button
                    onClick={() => handleToggleStatus(product)}
                    className={`flex-1 px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                      product.status === 'active'
                        ? 'text-yellow-600 bg-yellow-50 hover:bg-yellow-100'
                        : 'text-green-600 bg-green-50 hover:bg-green-100'
                    }`}
                  >
                    {product.status === 'active' ? 'Deactivate' : 'Activate'}
                  </button>
)}
                  {perm('products','delete') && (
<button
                    onClick={() => handleDelete(product)}
                    className="flex-1 px-3 py-2 text-sm font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                  >
                    Delete
                  </button>
)}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-100">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-gray-800">
                  {editingProduct ? 'Edit Product' : 'Add New Product'}
                </h2>
                <button
                  onClick={() => {
                    setShowModal(false)
                    setEditingProduct(null)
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
              <ProductForm 
                product={editingProduct} 
                onSubmit={handleFormSubmit}
                onCancel={() => {
                  setShowModal(false)
                  setEditingProduct(null)
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && productToDelete && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full">
            <div className="p-6">
              <h2 className="text-xl font-bold text-gray-800 mb-2">Delete Product</h2>
              <p className="text-gray-600 mb-4">
                Are you sure you want to delete "{productToDelete.productName}"? This action cannot be undone.
              </p>
            </div>
            <div className="p-6 border-t border-gray-100 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowDeleteModal(false)
                  setProductToDelete(null)
                }}
                className="px-4 py-2 text-gray-600 hover:text-gray-800 font-medium"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AdminProducts
