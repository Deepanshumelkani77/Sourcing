import React, { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { clearSupplierToken, getSupplierSession, saveSupplierToken, supplierLogout } from '../services/supplierPortalApi'
import { portalOffer } from '../utils/supplierOfferSeen'

// Supplier portal session. Independent of the customer session in AuthProvider,
// so the same browser can be signed in as a customer and as a supplier.
export const SupplierAuthContext = createContext(null)
export const useSupplierAuth = () => useContext(SupplierAuthContext)

export const SupplierAuthProvider = ({ children }) => {
  const [supplierAccount, setSupplierAccount] = useState(null)
  const [loading, setLoading] = useState(true)

  // Sign-in / sign-up modal: mode is 'login' | 'signup'
  const [authModal, setAuthModal] = useState({ open: false, mode: 'login', redirectTo: '/supplier/portal' })

  const loadSupplier = useCallback(async () => {
    try {
      const res = await getSupplierSession()
      setSupplierAccount(res.success ? res.account : null)
    } catch (err) {
      setSupplierAccount(null)
      if (err?.response?.status === 401 || err?.response?.status === 403) clearSupplierToken()
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSupplier()
  }, [loadSupplier])

  const signIn = (account, token) => {
    saveSupplierToken(token)
    portalOffer.reset()
    setSupplierAccount(account)
  }

  const signOut = async () => {
    try {
      await supplierLogout()
    } catch {
      // the local session is cleared either way
    } finally {
      clearSupplierToken()
      setSupplierAccount(null)
    }
  }

  const openSupplierAuth = (mode = 'login', redirectTo = '/supplier/portal') => setAuthModal({ open: true, mode, redirectTo })
  const closeSupplierAuth = () => setAuthModal((m) => ({ ...m, open: false }))
  const setSupplierAuthMode = (mode) => setAuthModal((m) => ({ ...m, mode }))

  return (
    <SupplierAuthContext.Provider
      value={{
        supplierAccount,
        setSupplierAccount,
        supplierLoading: loading,
        loadSupplier,
        signIn,
        signOut,
        authModal,
        openSupplierAuth,
        closeSupplierAuth,
        setSupplierAuthMode
      }}
    >
      {children}
    </SupplierAuthContext.Provider>
  )
}
