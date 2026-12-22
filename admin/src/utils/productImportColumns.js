import { CURRENCIES } from './supplierConstants'
import { MOQ_UNITS } from './supplierProductForm'
import { ALL_PORTS } from './portsOfLoading'
import { makeColumns } from './productImport'

// Bulk upload columns for the admin panel (same fields as the supplier product form)
export const adminProductColumns = (taxonomy = {}) =>
  makeColumns({
    admin: true,
    moqUnits: MOQ_UNITS,
    currencies: CURRENCIES,
    ports: ALL_PORTS.map((p) => p.name),
    categories: taxonomy.categories || [],
    subCategories: taxonomy.subCategories || []
  })
