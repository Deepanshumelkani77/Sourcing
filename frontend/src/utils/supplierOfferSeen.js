// Remembers which offer popups this browser has already shown.
//   visitor → once ever, on the public supplier page
//   portal  → once per sign-in; signing in again clears it

const VISITOR_KEY = 'supplier_offer_seen'
const PORTAL_KEY = 'supplier_offer_portal_seen'

// Storage can be blocked by the browser; the popup then simply isn't remembered
const attempt = (fn) => { try { return fn() } catch { return null } }

export const visitorOffer = {
  seen: () => Boolean(attempt(() => localStorage.getItem(VISITOR_KEY))),
  markSeen: () => attempt(() => localStorage.setItem(VISITOR_KEY, '1'))
}

export const portalOffer = {
  seen: () => Boolean(attempt(() => sessionStorage.getItem(PORTAL_KEY))),
  markSeen: () => attempt(() => sessionStorage.setItem(PORTAL_KEY, '1')),
  reset: () => attempt(() => sessionStorage.removeItem(PORTAL_KEY))
}
