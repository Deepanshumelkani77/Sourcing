import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../config/axios'
import { MODULES, ACTION_LABELS, buildPermissions, permissionsToMatrix } from '../utils/permissions'
import { useAuth } from '../context/AuthProvider'

const Employees = () => {
  const { user } = useAuth()
  const isMainAdmin = user?.role === 'main_admin'
  const [employees, setEmployees] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [editingEmployee, setEditingEmployee] = useState(null)
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    phone: '',
    department: 'Management',
    permissions: [],
    isActive: true
  })
  const [stats, setStats] = useState(null)
  const [permMatrix, setPermMatrix] = useState({})

  const togglePerm = (mod, action) => {
    setPermMatrix((prev) => {
      const cur = new Set(prev[mod] || [])
      if (cur.has(action)) cur.delete(action)
      else cur.add(action)
      const next = { ...prev }
      if (cur.size) next[mod] = [...cur]
      else delete next[mod]
      return next
    })
  }

  const setAllPerms = (mode) => {
    if (mode === 'full') {
      const m = {}
      MODULES.forEach((mod) => { m[mod.key] = [...mod.actions] })
      setPermMatrix(m)
    } else if (mode === 'view') {
      const m = {}
      MODULES.forEach((mod) => { m[mod.key] = ['view'] })
      setPermMatrix(m)
    } else {
      setPermMatrix({})
    }
  }

  useEffect(() => {
    if (!isMainAdmin) return
    fetchEmployees()
    fetchStats()
  }, [isMainAdmin])

  const fetchEmployees = async () => {
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token')
      const response = await api.get('/api/admin/employees', {
        headers: { Authorization: `Bearer ${token}` },
      })
      setEmployees(response.data.data || [])
      setLoading(false)
    } catch (err) {
      console.error('Failed to fetch employees:', err)
      setEmployees([])
      setLoading(false)
    }
  }

  const fetchStats = async () => {
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token')
      const response = await api.get('/api/admin/employees/stats', {
        headers: { Authorization: `Bearer ${token}` },
      })
      setStats(response.data.data)
    } catch (err) {
      console.error('Failed to fetch stats:', err)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token')
      const payload = { ...formData, permissions: buildPermissions(permMatrix) }
      if (editingEmployee) {
        // Don't send password if not changed
        const dataToSend = { ...payload }
        if (!dataToSend.password) delete dataToSend.password
        await api.put(`/api/admin/employees/${editingEmployee._id}`, dataToSend, {
          headers: { Authorization: `Bearer ${token}` },
        })
      } else {
        await api.post('/api/admin/employees', payload, {
          headers: { Authorization: `Bearer ${token}` },
        })
      }
      setShowModal(false)
      setEditingEmployee(null)
      resetForm()
      fetchEmployees()
      fetchStats()
    } catch (err) {
      console.error('Failed to save employee:', err)
      alert('Failed to save employee: ' + (err.response?.data?.message || err.message))
    }
  }

  const handleEdit = (employee) => {
    setEditingEmployee(employee)
    setFormData({
      firstName: employee.firstName,
      lastName: employee.lastName,
      email: employee.email,
      password: '',
      phone: employee.phone || '',
      department: employee.department,
      permissions: employee.permissions || [],
      isActive: employee.isActive
    })
    setPermMatrix(permissionsToMatrix(employee.permissions || []))
    setShowModal(true)
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this employee?')) return
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token')
      await api.delete(`/api/admin/employees/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      fetchEmployees()
      fetchStats()
    } catch (err) {
      console.error('Failed to delete employee:', err)
      alert('Failed to delete employee')
    }
  }

  const handleToggleStatus = async (id) => {
    try {
      const token = localStorage.getItem('auth_token') || localStorage.getItem('token')
      await api.patch(`/api/admin/employees/${id}/toggle-status`, {}, {
        headers: { Authorization: `Bearer ${token}` },
      })
      fetchEmployees()
      fetchStats()
    } catch (err) {
      console.error('Failed to toggle status:', err)
      alert('Failed to toggle status')
    }
  }

  const resetForm = () => {
    setFormData({
      firstName: '',
      lastName: '',
      email: '',
      password: '',
      phone: '',
      department: 'Management',
      permissions: [],
      isActive: true
    })
    setPermMatrix({})
  }

  const getRoleBadge = (role) => {
    if (role === 'main_admin') {
      return <span className="px-2 py-1 text-xs font-medium rounded-full bg-purple-100 text-purple-700">Main Admin</span>
    }
    return <span className="px-2 py-1 text-xs font-medium rounded-full bg-blue-100 text-blue-700">Employee</span>
  }

  const getStatusBadge = (isActive) => {
    return (
      <span className={`px-2 py-1 text-xs font-medium rounded-full ${
        isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
      }`}>
        {isActive ? 'Active' : 'Inactive'}
      </span>
    )
  }

  if (!isMainAdmin) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-center">
        <div className="w-14 h-14 rounded-full bg-gray-100 flex items-center justify-center mb-4">
          <svg className="w-7 h-7 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
        </div>
        <h2 className="text-lg font-bold text-gray-900">Main admin only</h2>
        <p className="text-sm text-gray-500 mt-1">Employee management is restricted to the main administrator.</p>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-red-600"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Employees</h2>
          <p className="text-gray-600 mt-1">Manage your team members and their access</p>
        </div>
        <button
          onClick={() => {
            resetForm()
            setEditingEmployee(null)
            setShowModal(true)
          }}
          className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium"
        >
          + Add Employee
        </button>
      </div>

      {/* Stats Cards */}
      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <div className="text-sm text-gray-600 mb-1">Total Employees</div>
            <div className="text-3xl font-bold text-gray-900">{stats.totalEmployees}</div>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <div className="text-sm text-gray-600 mb-1">Active</div>
            <div className="text-3xl font-bold text-green-600">{stats.activeEmployees}</div>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <div className="text-sm text-gray-600 mb-1">Inactive</div>
            <div className="text-3xl font-bold text-red-600">{stats.inactiveEmployees}</div>
          </div>
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
            <div className="text-sm text-gray-600 mb-1">Departments</div>
            <div className="text-3xl font-bold text-purple-600">{stats.byDepartment?.length || 0}</div>
          </div>
        </div>
      )}

      {/* Employees Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Email
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Department
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Role
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Access
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Created
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {employees.map((employee) => (
                <tr key={employee._id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">
                      {employee.firstName} {employee.lastName}
                    </div>
                    {employee.phone && (
                      <div className="text-sm text-gray-500">{employee.phone}</div>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {employee.email}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                    {employee.department}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {getRoleBadge(employee.role)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    {getStatusBadge(employee.isActive)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                    {employee.role === 'main_admin' ? (
                      <span className="text-purple-600 font-medium">Full access</span>
                    ) : (employee.permissions || []).length ? (
                      <span>{Object.keys(permissionsToMatrix(employee.permissions || [])).length} modules</span>
                    ) : (
                      <span className="text-gray-400">No access</span>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {new Date(employee.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                    <button
                      onClick={() => handleEdit(employee)}
                      className="text-blue-600 hover:text-blue-900"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleToggleStatus(employee._id)}
                      className="text-green-600 hover:text-green-900"
                    >
                      {employee.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                    <button
                      onClick={() => handleDelete(employee._id)}
                      className="text-red-600 hover:text-red-900"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {employees.length === 0 && (
          <div className="text-center py-12 text-gray-500">No employees found</div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h3 className="text-2xl font-bold text-gray-900">
                  {editingEmployee ? 'Edit Employee' : 'Add New Employee'}
                </h3>
                <button
                  onClick={() => {
                    setShowModal(false)
                    setEditingEmployee(null)
                    resetForm()
                  }}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.firstName}
                    onChange={(e) => setFormData({...formData, firstName: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Last Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.lastName}
                    onChange={(e) => setFormData({...formData, lastName: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({...formData, email: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Password {editingEmployee ? '(leave blank to keep current)' : '*'}
                </label>
                <input
                  type="password"
                  required={!editingEmployee}
                  value={formData.password}
                  onChange={(e) => setFormData({...formData, password: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                <input
                  type="text"
                  value={formData.phone}
                  onChange={(e) => setFormData({...formData, phone: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Department *</label>
                <select
                  required
                  value={formData.department}
                  onChange={(e) => setFormData({...formData, department: e.target.value})}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent"
                >
                  <option value="Management">Management</option>
                  <option value="Operations">Operations</option>
                  <option value="Sales">Sales</option>
                  <option value="Support">Support</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              {/* Permissions matrix */}
              <div className="rounded-xl border border-gray-200">
                <div className="flex items-center justify-between border-b border-gray-200 bg-gray-50 px-4 py-2.5">
                  <label className="text-sm font-semibold text-gray-800">Panel access &amp; permissions</label>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setAllPerms('full')} className="rounded-md bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-100">Full access</button>
                    <button type="button" onClick={() => setAllPerms('view')} className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-100">View only</button>
                    <button type="button" onClick={() => setAllPerms('clear')} className="rounded-md bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-200">Unrestricted</button>
                  </div>
                </div>
                <p className="border-b border-gray-100 bg-amber-50/60 px-4 py-1.5 text-[11px] text-amber-700">Nothing selected = unrestricted full access. Select specific permissions to limit what this employee can do.</p>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-gray-100 text-left text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                        <th className="px-4 py-2">Module</th>
                        {['view', 'create', 'edit', 'delete'].map((a) => (
                          <th key={a} className="px-3 py-2 text-center">{ACTION_LABELS[a]}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {MODULES.map((mod) => (
                        <tr key={mod.key} className="border-b border-gray-50 last:border-0">
                          <td className="px-4 py-1.5 text-sm font-medium text-gray-700">{mod.label}</td>
                          {['view', 'create', 'edit', 'delete'].map((a) => {
                            const supported = mod.actions.includes(a)
                            const checked = supported && (permMatrix[mod.key] || []).includes(a)
                            return (
                              <td key={a} className="px-3 py-1.5 text-center">
                                <input
                                  type="checkbox"
                                  disabled={!supported}
                                  checked={!!checked}
                                  onChange={() => togglePerm(mod.key, a)}
                                  className="h-4 w-4 rounded border-gray-300 text-red-600 focus:ring-red-500 disabled:opacity-30"
                                />
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="isActive"
                  checked={formData.isActive}
                  onChange={(e) => setFormData({...formData, isActive: e.target.checked})}
                  className="w-4 h-4 text-red-600 border-gray-300 rounded focus:ring-red-500"
                />
                <label htmlFor="isActive" className="text-sm font-medium text-gray-700">
                  Active
                </label>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false)
                    setEditingEmployee(null)
                    resetForm()
                  }}
                  className="flex-1 px-4 py-3 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-bold"
                >
                  {editingEmployee ? 'Update Employee' : 'Add Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default Employees
