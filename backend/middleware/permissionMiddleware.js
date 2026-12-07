// Permission middleware for admin panel role-based access control.
// Admin model stores permissions as strings like "products:view", "products:create",
// "products:*" or "*". main_admin/admin roles bypass all checks.

const FULL_ACCESS_ROLES = ['main_admin', 'admin'];

const hasPermission = (user, perm) => {
  if (!user) return false;
  if (FULL_ACCESS_ROLES.includes(user.role)) return true;
  // Only admin-panel employee accounts can hold granular permissions
  if (user.role !== 'employee') return false;
  const perms = user.permissions || [];
  // Employees with no permissions configured keep full access (legacy default).
  // Once the admin selects any permission, only those are granted.
  if (perms.length === 0) return true;
  if (perms.includes('*')) return true;
  const [mod] = perm.split(':');
  return perms.includes(perm) || perms.includes(`${mod}:*`);
};

// requirePermission('products', 'create') -> checks "products:create"
const requirePermission = (module, action = 'view') => (req, res, next) => {
  const user = req.user || req.admin;
  if (hasPermission(user, `${module}:${action}`)) return next();
  return res.status(403).json({
    success: false,
    message: `You don't have permission to ${action} ${module.replace(/_/g, ' ')}`
  });
};

module.exports = { requirePermission, hasPermission, FULL_ACCESS_ROLES };
