// Permission helpers for admin panel RBAC.
// Permissions stored on admin user as strings: "module:action", "module:*", or "*".
// main_admin / admin roles have full access.

export const FULL_ACCESS_ROLES = ['main_admin', 'admin']

export const MODULES = [
  { key: 'dashboard', label: 'Dashboard', actions: ['view'] },
  { key: 'products', label: 'Products', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'services', label: 'Services', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'orders', label: 'Orders', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'containers', label: 'Containers', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'careers', label: 'Careers', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'agreements', label: 'Agreements', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'blogs', label: 'Blogs', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'customers', label: 'Customers', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'leads', label: 'Leads', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'followups', label: 'Follow-ups', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'service_requests', label: 'Service Requests', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'product_requests', label: 'Product Requests', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'sample_requests', label: 'Sample Requests', actions: ['view', 'edit', 'delete'] },
  { key: 'contact_submissions', label: 'Contact Submissions', actions: ['view', 'edit', 'delete'] },
  { key: 'complaints', label: 'Complaints', actions: ['view', 'edit', 'delete'] },
  { key: 'reviews', label: 'Reviews', actions: ['view', 'edit', 'delete'] },
  { key: 'employees', label: 'Employees', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'announcements', label: 'Announcements', actions: ['view', 'create', 'edit', 'delete'] },
  // approve = verify/reject suppliers, review documents, record evaluations; export = CSV download
  { key: 'suppliers', label: 'Suppliers', actions: ['view', 'create', 'edit', 'delete', 'approve', 'export'] }
]

export const ACTION_LABELS = { view: 'View', create: 'Add', edit: 'Edit', delete: 'Delete', approve: 'Approve', export: 'Export' }

// Every action column shown in the employee permission matrix
export const ALL_ACTIONS = ['view', 'create', 'edit', 'delete', 'approve', 'export']

export const hasPermission = (user, perm) => {
  if (!user) return false
  if (FULL_ACCESS_ROLES.includes(user.role)) return true
  if (user.role !== 'employee') return false
  const perms = user.permissions || []
  // Employees with no permissions configured keep full access (legacy default).
  if (perms.length === 0) return true
  if (perms.includes('*')) return true
  const [mod] = perm.split(':')
  return perms.includes(perm) || perms.includes(`${mod}:*`)
}

export const can = (user, module, action = 'view') => hasPermission(user, `${module}:${action}`)

// Build the permissions array from a module -> Set/array of actions map
export const buildPermissions = (matrix) => {
  const perms = []
  Object.entries(matrix || {}).forEach(([mod, actions]) => {
    const list = Array.isArray(actions) ? actions : [...(actions || [])]
    const modDef = MODULES.find((m) => m.key === mod)
    const allowed = modDef ? modDef.actions : ['view', 'create', 'edit', 'delete']
    const valid = list.filter((a) => allowed.includes(a))
    if (valid.length === allowed.length && allowed.length > 1) {
      perms.push(`${mod}:*`)
    } else {
      valid.forEach((a) => perms.push(`${mod}:${a}`))
    }
  })
  return perms
}

// Convert a stored permissions array back into a module -> actions[] map for the UI
export const permissionsToMatrix = (permissions = []) => {
  const matrix = {}
  permissions.forEach((p) => {
    if (p === '*') return
    const [mod, act] = p.split(':')
    if (!mod) return
    if (act === '*') {
      matrix[mod] = MODULES.find((m) => m.key === mod)?.actions || ['view', 'create', 'edit', 'delete']
    } else {
      matrix[mod] = [...new Set([...(matrix[mod] || []), act])]
    }
  })
  return matrix
}
