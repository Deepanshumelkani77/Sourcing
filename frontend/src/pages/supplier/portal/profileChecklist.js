// Profile checklist that follows the portal menu: one row per page, in menu order.
// Built from the server's completion sections plus a few details the portal pages ask for.
// Used by the Overview page and the profile completion bar in the portal header.

// Fields that are no longer in the portal forms are never asked for
const RETIRED = ['Monthly capacity', 'Year established', 'Number of employees', 'Registered capital', 'Key specifications & materials', 'Registration number or USCC']

const ROWS = [
  // Company information also holds the registration & export details and the business licence
  { key: 'company', label: 'Company information', section: 'company', from: ['company', 'business', 'documents'] },
  {
    key: 'certificates',
    label: 'Company certificates',
    section: 'certificates',
    from: [],
    extra: (s) => [['At least one certification listed', (s.business?.certifications || []).length > 0]]
  },
  {
    key: 'contact',
    label: 'Contact / authorized person',
    section: 'contacts',
    from: ['contact'],
    extra: (s) => {
      const primary = (s.contacts || []).find((c) => c.isPrimary) || (s.contacts || [])[0]
      return [['Authorization letter uploaded', !!primary?.authorizationLetter?.url]]
    }
  },
  { key: 'capabilities', label: 'Capabilities', section: 'capabilities', from: ['capabilities'] },
  { key: 'terms', label: 'Agreement terms', section: 'terms', from: ['commercial'] },
  { key: 'products', label: 'Product catalogue', section: 'products', from: ['products'] }
]

export const buildChecklist = (profile) => {
  const supplier = profile?.supplier || {}
  const byKey = Object.fromEntries((profile?.completion?.sections || []).map((s) => [s.key, s]))
  let done = 0
  let total = 0

  const rows = ROWS.map((row) => {
    let rowTotal = 0
    const requiredMissing = []
    const optionalMissing = []
    row.from.forEach((key) => {
      const s = byKey[key]
      if (!s) return
      const missing = (s.missing || []).filter((m) => !RETIRED.includes(m))
      const retired = (s.missing || []).length - missing.length
      rowTotal += Math.max(s.total - retired, 0)
      ;(s.required ? requiredMissing : optionalMissing).push(...missing)
    })
    ;(row.extra ? row.extra(supplier) : []).forEach(([label, ok]) => {
      rowTotal += 1
      if (!ok) optionalMissing.push(label)
    })
    const missing = [...requiredMissing, ...optionalMissing]
    const rowDone = Math.max(rowTotal - missing.length, 0)
    done += rowDone
    total += rowTotal
    return {
      key: row.key,
      label: row.label,
      section: row.section,
      requiredMissing,
      optionalMissing,
      missing,
      total: rowTotal,
      done: rowDone,
      complete: missing.length === 0,
      // A row is "required" while anything it must have is still missing
      required: requiredMissing.length > 0
    }
  }).filter((r) => r.total > 0)

  return {
    rows,
    percent: total ? Math.round((done / total) * 100) : 0,
    readyForReview: rows.every((r) => r.requiredMissing.length === 0)
  }
}
