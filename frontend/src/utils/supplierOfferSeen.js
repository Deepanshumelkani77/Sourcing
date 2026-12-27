// Remembers which offer popups this browser has already shown.
//   visitor → once ever, on the public supplier page

const VISITOR_KEY = 'supplier_offer_seen'

// Storage can be blocked by the browser; the popup then simply isn't remembered
const attempt = (fn) => { try { return fn() } catch { return null } }

export const visitorOffer = {
  seen: () => Boolean(attempt(() => localStorage.getItem(VISITOR_KEY))),
  markSeen: () => attempt(() => localStorage.setItem(VISITOR_KEY, '1'))
}
