import React, { useEffect, useState } from 'react'
import { useSupplierAuth } from '../../context/SupplierAuthProvider'
import { portalOffer, visitorOffer } from '../../utils/supplierOfferSeen'
import { useSupplierText } from '../../utils/useSupplierText'
import OfferDialog from './OfferDialog'

// When the first-purchase offer box opens by itself.

const SHOW_AFTER_MS = 800
const PLANS_PAGE = '/supplier/portal?section=subscription'

// Opens the box once, shortly after `ready` becomes true
const useOpenOnce = (ready, memory) => {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!ready || memory.seen()) return undefined
    const timer = setTimeout(() => { memory.markSeen(); setOpen(true) }, SHOW_AFTER_MS)
    return () => clearTimeout(timer)
  }, [ready, memory])
  return [open, () => setOpen(false)]
}

// Public supplier page: a visitor's first visit
export const VisitorOfferPopup = ({ offer }) => {
  const { t } = useSupplierText()
  const { supplierAccount, supplierLoading, authModal, openSupplierAuth } = useSupplierAuth()
  const [open, close] = useOpenOnce(Boolean(offer) && !supplierLoading && !supplierAccount && !authModal.open, visitorOffer)
  if (!open || !offer) return null
  return (
    <OfferDialog
      offer={offer}
      onClose={close}
      actions={[
        { label: t('offer.signIn'), onClick: () => openSupplierAuth('login', PLANS_PAGE) },
        { label: t('offer.claim'), onClick: () => openSupplierAuth('signup', PLANS_PAGE), primary: true }
      ]}
    />
  )
}

// Supplier portal: once per sign-in, while this supplier can still use the offer
export const PortalOfferPopup = ({ offer, onViewPlans }) => {
  const { t } = useSupplierText()
  const [open, close] = useOpenOnce(Boolean(offer), portalOffer)
  if (!open || !offer) return null
  return <OfferDialog offer={offer} onClose={close} actions={[{ label: t('offer.viewPlans'), onClick: onViewPlans, primary: true }]} />
}
