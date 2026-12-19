import React, { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useSupplierAuth } from '../../context/SupplierAuthProvider'
import { apiError, supplierResetPassword } from '../../services/supplierPortalApi'
import { EyeToggle } from '../../components/auth/authShared'
import { PASSWORD_RULE, passwordError } from '../../utils/supplierOptions'
import { tx, msg } from '../../utils/portalText'

const INPUT = 'w-full rounded-md border border-gray-200 px-3 py-2.5 pr-9 text-sm placeholder-gray-400 outline-none focus:ring-2 focus:ring-[#F41703]'

const SupplierResetPassword = () => {
  useTranslation() // draws the page again when the language changes
  const { token } = useParams()
  const { openSupplierAuth } = useSupplierAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [shown, setShown] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    const rule = passwordError(password)
    if (rule) return setError(rule)
    if (password !== confirm) return setError('The passwords do not match')
    setLoading(true)
    try {
      await supplierResetPassword(token, password)
      setDone(true)
    } catch (err) {
      setError(apiError(err, 'Could not reset your password'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-gray-50 px-4 pb-16 pt-32">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl">
        {done ? (
          <div className="text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
              <svg className="h-6 w-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
            </div>
            <h1 className="text-2xl font-semibold text-gray-800">{tx('Password updated')}</h1>
            <p className="mt-2 text-sm text-gray-500">{tx('You can now sign in to the supplier portal with your new password.')}</p>
            <button onClick={() => openSupplierAuth('login')} className="mt-6 w-full rounded-md bg-[#F41703] py-3 font-semibold text-white hover:bg-[#d31402]">
              {tx('Supplier sign in')}
            </button>
          </div>
        ) : (
          <>
            <div className="mb-6 text-center">
              <h1 className="text-2xl font-semibold text-gray-800">{tx('Set a new password')}</h1>
              <p className="mt-2 text-sm text-gray-500">{tx('For your IndoChinaBridge supplier account.')}</p>
            </div>
            <form onSubmit={submit} className="space-y-4" noValidate>
              <div>
                <div className="relative">
                  <input type={shown ? 'text' : 'password'} value={password} onChange={(e) => { setPassword(e.target.value); setError('') }} placeholder={tx('New password')} aria-label={tx('New password')} autoComplete="new-password" className={INPUT} />
                  <EyeToggle shown={shown} onToggle={() => setShown((s) => !s)} showLabel={tx('Show password')} hideLabel={tx('Hide password')} />
                </div>
                <p className="mt-1 text-xs text-gray-400">{tx(PASSWORD_RULE)}</p>
              </div>
              <input type={shown ? 'text' : 'password'} value={confirm} onChange={(e) => { setConfirm(e.target.value); setError('') }} placeholder={tx('Confirm new password')} aria-label={tx('Confirm new password')} autoComplete="new-password" className={INPUT} />
              {error && <p role="alert" className="text-sm text-red-600">{msg(error)}</p>}
              <button type="submit" disabled={loading} className="w-full rounded-md bg-[#F41703] py-3 font-semibold text-white hover:bg-[#d31402] disabled:opacity-60">
                {loading ? tx('Saving...') : tx('Update password')}
              </button>
            </form>
            <p className="mt-6 text-center text-sm text-gray-500">
              {tx('Link expired?')} <button onClick={() => openSupplierAuth('login')} className="font-semibold text-[#F41703]">{tx('Request a new one')}</button> {tx('from the sign-in screen.')}
            </p>
          </>
        )}
        <Link to="/supplier" className="mt-6 block text-center text-xs text-gray-400 hover:text-gray-600">{tx('← Back to supplier page')}</Link>
      </div>
    </div>
  )
}

export default SupplierResetPassword
