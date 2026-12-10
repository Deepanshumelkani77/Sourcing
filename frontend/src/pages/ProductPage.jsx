import React, { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { getProductBySlug } from '../services/productApi'
import QuoteModal from '../components/QuoteModal'
import SampleRequestModal from '../components/SampleRequestModal'
import { useAuth } from '../context/AuthProvider'
import { useTranslation } from 'react-i18next'
import { AppContext } from '../context/AppContext'

// Products saved before the rename still carry the old default label
const LEGACY_LABELS = ['Request a Quote', 'Request Quote', '请求报价']
const requestProductLabel = (text, lang) => {
  const fallback = lang === 'zh' ? '申请产品' : 'Request a Product'
  const t = (text || '').trim()
  return !t || LEGACY_LABELS.includes(t) ? fallback : t
}

// BIS (Bureau of Indian Standards) status set by admin; hidden when not specified
const BisNotice = ({ bis, lang }) => {
  if (!bis || !['applicable', 'not_applicable'].includes(bis.status)) return null
  const zh = lang === 'zh'
  const applicable = bis.status === 'applicable'
  return (
    <div
      className={`mb-6 flex items-start gap-4 rounded-xl border p-4 ${
        applicable ? 'border-green-200 bg-green-50' : 'border-gray-200 bg-gray-50'
      }`}
    >
      <div
        className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full ${
          applicable ? 'bg-green-600 text-white' : 'bg-gray-200 text-gray-600'
        }`}
      >
        <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          {applicable ? (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          ) : (
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          )}
        </svg>
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
          {zh ? 'BIS 认证（印度标准局）' : 'BIS Certification (Bureau of Indian Standards)'}
        </p>
        <p className={`text-lg font-bold ${applicable ? 'text-green-800' : 'text-gray-800'}`}>
          {applicable ? (zh ? '适用' : 'Applicable') : (zh ? '不适用' : 'Not Applicable')}
        </p>
        <p className="mt-0.5 text-sm text-gray-600">
          {bis.note ||
            (applicable
              ? (zh ? '该产品在印度销售或进口需要 BIS 认证。' : 'BIS certification is required for this product to be imported and sold in India.')
              : (zh ? '该产品在印度无需 BIS 认证。' : 'BIS certification is not required for this product in India.'))}
        </p>
        {applicable && (bis.standard || bis.licenseNumber) && (
          <div className="mt-2 flex flex-wrap gap-2">
            {bis.standard && (
              <span className="rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-green-800 ring-1 ring-green-200">
                {bis.standard}
              </span>
            )}
            {bis.licenseNumber && (
              <span className="rounded-md bg-white px-2.5 py-1 text-xs font-medium text-gray-700 ring-1 ring-gray-200">
                {zh ? '许可证号' : 'Licence'}: <span className="font-mono">{bis.licenseNumber}</span>
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

const ProductPage = () => {
  const { slug } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { i18n } = useTranslation()
  const { openSignup } = React.useContext(AppContext)
  const [product, setProduct] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedImage, setSelectedImage] = useState(0)
  const [showQuoteModal, setShowQuoteModal] = useState(false)
  const [showSampleModal, setShowSampleModal] = useState(false)
  const [activeSection, setActiveSection] = useState('overview')

  const scrollToSection = (sectionId) => {
    const element = document.getElementById(sectionId)
    if (element) {
      const offset = 80
      const elementPosition = element.getBoundingClientRect().top + window.pageYOffset
      window.scrollTo({
        top: elementPosition - offset,
        behavior: 'smooth'
      })
      setActiveSection(sectionId)
    }
  }

  useEffect(() => {
    const fetchProduct = async () => {
      try {
        setLoading(true)
        const lang = i18n.language === 'zh' ? 'zh' : 'en'
        const result = await getProductBySlug(slug, lang)
        if (result.success) {
          setProduct(result.product)
        } else {
          setError(result.message || 'Product not found')
        }
      } catch (err) {
        setError(err.message || 'Unable to fetch product')
      } finally {
        setLoading(false)
      }
    }
    fetchProduct()
  }, [slug, i18n.language])

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-600">Loading...</div>
      </div>
    )
  }

  if (error || !product) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-red-600">{error || 'Product not found'}</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen pt-15">
      {/* Hero Section */}
      <div className="bg-gradient-to-r from-[#F41703] to-[#F97316] text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="text-4xl md:text-5xl font-bold mb-4">{product.landingPage?.heroTitle || product.productName}</h1>
          <p className="text-xl text-red-100 max-w-3xl">{product.landingPage?.heroSubtitle || product.shortDescription}</p>
        </div>
      </div>

      {/* Sticky Navigation */}
      <div className="sticky top-0 bg-white/95 backdrop-blur-md border-b border-gray-200 shadow-lg z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav className="flex overflow-x-auto py-4 gap-3 scrollbar-hide">
            <button
              onClick={() => scrollToSection('overview')}
              className={`flex-shrink-0 px-5 py-2.5 rounded-full font-semibold text-sm transition-all duration-300 transform hover:scale-105 ${
                activeSection === 'overview'
                  ? 'bg-gradient-to-r from-[#F41703] to-[#F97316] text-white shadow-lg shadow-[#F41703]/30'
                  : 'text-gray-600 hover:text-[#F41703] hover:bg-[#F41703]/5'
              }`}
            >
              Overview
            </button>
            {product.features && product.features.length > 0 && (
              <button
                onClick={() => scrollToSection('features')}
                className={`flex-shrink-0 px-5 py-2.5 rounded-full font-semibold text-sm transition-all duration-300 transform hover:scale-105 ${
                  activeSection === 'features'
                    ? 'bg-gradient-to-r from-[#F41703] to-[#F97316] text-white shadow-lg shadow-[#F41703]/30'
                    : 'text-gray-600 hover:text-[#F41703] hover:bg-[#F41703]/5'
                }`}
              >
                Features
              </button>
            )}
            {product.specifications && product.specifications.length > 0 && (
              <button
                onClick={() => scrollToSection('specifications')}
                className={`flex-shrink-0 px-5 py-2.5 rounded-full font-semibold text-sm transition-all duration-300 transform hover:scale-105 ${
                  activeSection === 'specifications'
                    ? 'bg-gradient-to-r from-[#F41703] to-[#F97316] text-white shadow-lg shadow-[#F41703]/30'
                    : 'text-gray-600 hover:text-[#F41703] hover:bg-[#F41703]/5'
                }`}
              >
                Specifications
              </button>
            )}
            {product.applications && product.applications.length > 0 && (
              <button
                onClick={() => scrollToSection('applications')}
                className={`flex-shrink-0 px-5 py-2.5 rounded-full font-semibold text-sm transition-all duration-300 transform hover:scale-105 ${
                  activeSection === 'applications'
                    ? 'bg-gradient-to-r from-[#F41703] to-[#F97316] text-white shadow-lg shadow-[#F41703]/30'
                    : 'text-gray-600 hover:text-[#F41703] hover:bg-[#F41703]/5'
                }`}
              >
                Applications
              </button>
            )}
            {product.packageContents && product.packageContents.length > 0 && (
              <button
                onClick={() => scrollToSection('package')}
                className={`flex-shrink-0 px-5 py-2.5 rounded-full font-semibold text-sm transition-all duration-300 transform hover:scale-105 ${
                  activeSection === 'package'
                    ? 'bg-gradient-to-r from-[#F41703] to-[#F97316] text-white shadow-lg shadow-[#F41703]/30'
                    : 'text-gray-600 hover:text-[#F41703] hover:bg-[#F41703]/5'
                }`}
              >
                Package
              </button>
            )}
            {product.sourcing && (
              <button
                onClick={() => scrollToSection('sourcing')}
                className={`flex-shrink-0 px-5 py-2.5 rounded-full font-semibold text-sm transition-all duration-300 transform hover:scale-105 ${
                  activeSection === 'sourcing'
                    ? 'bg-gradient-to-r from-[#F41703] to-[#F97316] text-white shadow-lg shadow-[#F41703]/30'
                    : 'text-gray-600 hover:text-[#F41703] hover:bg-[#F41703]/5'
                }`}
              >
                Sourcing
              </button>
            )}
            {product.customization?.available && (
              <button
                onClick={() => scrollToSection('customization')}
                className={`flex-shrink-0 px-5 py-2.5 rounded-full font-semibold text-sm transition-all duration-300 transform hover:scale-105 ${
                  activeSection === 'customization'
                    ? 'bg-gradient-to-r from-[#F41703] to-[#F97316] text-white shadow-lg shadow-[#F41703]/30'
                    : 'text-gray-600 hover:text-[#F41703] hover:bg-[#F41703]/5'
                }`}
              >
                Customization
              </button>
            )}
          </nav>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Product Overview */}
        <div id="overview" className="grid grid-cols-1 lg:grid-cols-2 gap-12 mb-16">
          <div>
            {product.images && product.images.length > 0 ? (
              <div className="space-y-4">
                {/* Main Image */}
                <div className="relative overflow-hidden rounded-xl shadow-lg bg-gray-100">
                  <img
                    src={product.images[selectedImage]}
                    alt={`${product.productName} - Image ${selectedImage + 1}`}
                    className="w-full h-96 object-cover transition-transform duration-500 hover:scale-105"
                  />
                </div>
                {/* Thumbnail Gallery */}
                <div className="flex gap-3 overflow-x-auto pb-2">
                  {product.images.map((image, index) => (
                    <button
                      key={index}
                      onClick={() => setSelectedImage(index)}
                      className={`flex-shrink-0 w-20 h-20 rounded-lg overflow-hidden border-2 transition-all duration-200 ${
                        selectedImage === index
                          ? 'border-[#F41703] ring-2 ring-[#F41703]/20'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <img
                        src={image}
                        alt={`${product.productName} - Thumbnail ${index + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="w-full h-96 bg-gray-200 rounded-xl flex items-center justify-center">
                <span className="text-gray-500">No image available</span>
              </div>
            )}
          </div>
          <div>
            <h2 className="text-2xl font-bold text-gray-800 mb-4">Product Overview</h2>
            <p className="text-gray-600 mb-6 text-justify">{product.description}</p>
            
            {/* Key Benefits */}
            {product.landingPage?.keyBenefits && product.landingPage.keyBenefits.length > 0 && (
              <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-800 mb-3">Key Benefits</h3>
                <ul className="space-y-2">
                  {product.landingPage.keyBenefits.map((benefit, index) => (
                    <li key={index} className="flex items-start gap-2 text-gray-600">
                      <svg className="w-5 h-5 text-[#F41703] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      {benefit}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* BIS Certification */}
            <BisNotice bis={product.bis} lang={i18n.language} />

            {/* Enquiry Buttons */}
            {product.enquiry?.enabled && (
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={() => {
                    if (!user) {
                      openSignup()
                    } else {
                      setShowQuoteModal(true)
                    }
                  }}
                  className="inline-flex items-center gap-2 bg-[#F41703] text-white px-6 py-3 rounded-lg hover:bg-[#d10f02] transition-colors font-semibold shadow-sm"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                  {requestProductLabel(product.enquiry.buttonText, i18n.language)}
                </button>
                <button
                  onClick={() => {
                    if (!user) {
                      openSignup()
                    } else {
                      setShowSampleModal(true)
                    }
                  }}
                  className="inline-flex items-center gap-2 border-2 border-[#F41703] text-[#F41703] px-6 py-2.5 rounded-lg hover:bg-[#F41703] hover:text-white transition-colors font-semibold"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                  </svg>
                  {i18n.language === 'zh' ? '申请样品' : 'Request a Sample'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Features */}
        {product.features && product.features.length > 0 && (
          <div id="features" className="mb-16">
            <h2 className="text-3xl font-bold text-gray-800 mb-8">Features</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {product.features.map((feature, index) => (
                <div key={index} className="bg-gray-50 p-4 rounded-lg">
                  <div className="flex items-start gap-3">
                    <svg className="w-5 h-5 text-[#F41703] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span className="text-gray-700">{feature}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Specifications */}
        {product.specifications && product.specifications.length > 0 && (
          <div id="specifications" className="mb-16">
            <h2 className="text-3xl font-bold text-gray-800 mb-8">Technical Specifications</h2>
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
              <table className="w-full">
                <tbody>
                  {product.specifications.map((spec, index) => (
                    <tr key={index} className={index % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                      <td className="px-6 py-4 font-medium text-gray-800 w-1/3">{spec.label}</td>
                      <td className="px-6 py-4 text-gray-600">{spec.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}


        {/* Applications */}
        {product.applications && product.applications.length > 0 && (
          <div id="applications" className="mb-16">
            <h2 className="text-3xl font-bold text-gray-800 mb-8">Applications</h2>
            <div className="flex flex-wrap gap-3">
              {product.applications.map((application, index) => (
                <span key={index} className="bg-[#F41703]/10 text-[#F41703] px-4 py-2 rounded-full text-sm font-medium">
                  {application}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Package Contents */}
        {product.packageContents && product.packageContents.length > 0 && (
          <div id="package" className="mb-16">
            <h2 className="text-3xl font-bold text-gray-800 mb-8">Package Contents</h2>
            <ul className="space-y-2">
              {product.packageContents.map((item, index) => (
                <li key={index} className="flex items-start gap-2 text-gray-600">
                  <svg className="w-5 h-5 text-[#F41703] flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Sourcing Information */}
        {product.sourcing && (
          <div id="sourcing" className="mb-16">
            <h2 className="text-3xl font-bold text-gray-800 mb-8">Sourcing Information</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-gray-50 p-6 rounded-xl">
                <h3 className="font-semibold text-gray-800 mb-2">Source Country</h3>
                <p className="text-gray-600">{product.sourcing.country}</p>
              </div>
              <div className="bg-gray-50 p-6 rounded-xl">
                <h3 className="font-semibold text-gray-800 mb-2">Destination</h3>
                <p className="text-gray-600">{product.sourcing.destination}</p>
              </div>
              {product.sourcing.moq && (
                <div className="bg-gray-50 p-6 rounded-xl">
                  <h3 className="font-semibold text-gray-800 mb-2">MOQ</h3>
                  <p className="text-gray-600">{product.sourcing.moq}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Customization */}
        {product.customization?.available && (
          <div id="customization" className="mb-16">
            <h2 className="text-3xl font-bold text-gray-800 mb-8">Customization</h2>
            <div className="bg-[#F41703]/10 border border-[#F41703]/20 p-6 rounded-xl">
              <p className="text-gray-700">{product.customization.details}</p>
            </div>
          </div>
        )}
      </div>

      {/* Quote Modal */}
      <QuoteModal
        isOpen={showQuoteModal}
        onClose={() => setShowQuoteModal(false)}
        product={product}
      />
      <SampleRequestModal
        isOpen={showSampleModal}
        onClose={() => setShowSampleModal(false)}
        product={product}
      />
    </div>
  )
}

export default ProductPage
