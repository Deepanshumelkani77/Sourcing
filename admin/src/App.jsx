import React from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthProvider'
import AdminLayout from './components/AdminLayout'
import AdminDashboard from './pages/AdminDashboard'
import AdminProducts from './pages/AdminProducts'
import AdminServices from './pages/AdminServices'
import AdminContainers from './pages/AdminContainers'
import AdminOrders from './pages/AdminOrders'
import AdminCustomers from './pages/AdminCustomers'
import AdminTracking from './pages/AdminTracking'
import AdminIssues from './pages/AdminIssues'
import AdminJobs from './pages/AdminJobs'
import AdminContactSubmissions from './pages/AdminContactSubmissions'
import AdminQuotations from './pages/AdminQuotations'
import AdminAgreements from './pages/AdminAgreements'
import AdminReviews from './pages/AdminReviews'
import AdminBlogs from './pages/AdminBlogs'
import Login from './pages/Login'
import CRMDashboard from './pages/crm/CRMDashboard'
import CRMLeads from './pages/crm/Leads'
import CRMFollowUps from './pages/crm/FollowUps'
import EmployeeDashboard from './pages/EmployeeDashboard'

import SourcingRequests from './pages/SourcingRequests'
import Employees from './pages/Employees'

// Protected Route Component
const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-gray-500">Loading...</div>
      </div>
    )
  }

  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />
  }

  return <AdminLayout>{children}</AdminLayout>
}

// Dashboard route - shows different dashboard based on user role
const DashboardRoute = () => {
  const { user } = useAuth()
  return user?.role === 'employee' ? <EmployeeDashboard /> : <AdminDashboard />
}

// Admin-only route - redirects employees to their dashboard
const AdminOnlyRoute = ({ children }) => {
  const { user } = useAuth()
  if (user?.role === 'employee') {
    return <Navigate to="/" replace />
  }
  return children
}

const App = () => {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/*"
          element={
            <ProtectedRoute>
              <Routes>
                <Route path="/" element={<DashboardRoute />} />
                <Route path="/products" element={<AdminOnlyRoute><AdminProducts /></AdminOnlyRoute>} />
                <Route path="/services" element={<AdminOnlyRoute><AdminServices /></AdminOnlyRoute>} />
                <Route path="/containers" element={<AdminOnlyRoute><AdminContainers /></AdminOnlyRoute>} />
                <Route path="/orders" element={<AdminOnlyRoute><AdminOrders /></AdminOnlyRoute>} />
                <Route path="/crm/customers" element={<AdminCustomers />} />
                <Route path="/customers" element={<Navigate to="/crm/customers" replace />} />
                <Route path="/jobs" element={<AdminOnlyRoute><AdminJobs /></AdminOnlyRoute>} />
                <Route path="/tracking" element={<AdminOnlyRoute><AdminTracking /></AdminOnlyRoute>} />
                <Route path="/contact-submissions" element={<AdminOnlyRoute><AdminContactSubmissions /></AdminOnlyRoute>} />
                <Route path="/product-requests" element={<AdminOnlyRoute><AdminQuotations /></AdminOnlyRoute>} />
                <Route path="/quotations" element={<Navigate to="/product-requests" replace />} />
                <Route path="/agreements" element={<AdminOnlyRoute><AdminAgreements /></AdminOnlyRoute>} />
                <Route path="/blogs" element={<AdminOnlyRoute><AdminBlogs /></AdminOnlyRoute>} />
                {/* CRM Routes */}
                <Route path="/crm" element={<CRMDashboard />} />
                <Route path="/crm/leads" element={<CRMLeads />} />
                <Route path="/crm/followups" element={<CRMFollowUps />} />
                <Route path="/crm/complaints" element={<AdminIssues />} />
                <Route path="/crm/reviews" element={<AdminReviews />} />
                <Route path="/service-requests" element={<AdminOnlyRoute><SourcingRequests /></AdminOnlyRoute>} />
                <Route path="/sourcing-requests" element={<Navigate to="/service-requests" replace />} />
                <Route path="/employees" element={<AdminOnlyRoute><Employees /></AdminOnlyRoute>} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </ProtectedRoute>
          }
        />
      </Routes>
    </AuthProvider>
  )
}

export default App
