import React, { useEffect, useState } from 'react'
import { useSupplierAuth } from '../../../context/SupplierAuthProvider'
import { apiError, changeSupplierPassword, saveSupplierToken, updateSupplierAccount } from '../../../services/supplierPortalApi'
import { PASSWORD_RULE, fmtDate, passwordError } from '../../../utils/supplierOptions'
import { EyeToggle } from '../../../components/auth/authShared'
import { Button, Card, Field, ICONS, Icon, Input, SaveBar, toast, useForm } from './ui'
import { tx, msg } from '../../../utils/portalText'

const fromAccount = (a) => ({
  firstName: a.firstName || '',
  lastName: a.lastName || '',
  designation: a.designation || '',
  phone: a.phone || ''
})

const PasswordInput = ({ value, onChange, autoComplete, ...rest }) => {
  const [shown, setShown] = useState(false)
  return (
    <div className="relative">
      <Input type={shown ? 'text' : 'password'} value={value} onChange={onChange} autoComplete={autoComplete} className="pr-10" {...rest} />
      <EyeToggle shown={shown} onToggle={() => setShown((s) => !s)} showLabel={tx('Show password')} hideLabel={tx('Hide password')} />
    </div>
  )
}

const AccountSection = ({ profile, onProfileChange, onDirtyChange }) => {
  const { setSupplierAccount } = useSupplierAuth()
  const account = profile.account
  const form = useForm(fromAccount(account))
  const { values: v, set } = form
  const [saving, setSaving] = useState(false)

  const [pw, setPw] = useState({ current: '', next: '', confirm: '' })
  const [pwError, setPwError] = useState('')
  const [pwSaving, setPwSaving] = useState(false)

  useEffect(() => onDirtyChange(form.dirty), [form.dirty, onDirtyChange])

  const save = async () => {
    if (!v.firstName.trim()) return toast('First name is required', 'error')
    setSaving(true)
    try {
      const res = await updateSupplierAccount(v)
      setSupplierAccount(res.account)
      onProfileChange({ account: { ...account, ...res.account } })
      form.commit(fromAccount(res.account))
      toast('Account details saved')
    } catch (err) {
      toast(apiError(err, 'Could not save your details'), 'error')
    } finally {
      setSaving(false)
    }
  }

  const changePassword = async (e) => {
    e.preventDefault()
    setPwError('')
    if (!pw.current) return setPwError('Enter your current password')
    const rule = passwordError(pw.next)
    if (rule) return setPwError(rule)
    if (pw.next !== pw.confirm) return setPwError('The new passwords do not match')
    setPwSaving(true)
    try {
      const res = await changeSupplierPassword(pw.current, pw.next)
      saveSupplierToken(res.token)
      setPw({ current: '', next: '', confirm: '' })
      toast('Password changed. Other devices have been signed out.')
    } catch (err) {
      setPwError(apiError(err, 'Could not change your password'))
    } finally {
      setPwSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <Card title={tx('Your details')} subtitle={tx('The person who manages this supplier account.')}>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={tx('First name')} required><Input value={v.firstName} onChange={(e) => set('firstName', e.target.value)} autoComplete="given-name" /></Field>
          <Field label={tx('Last name')}><Input value={v.lastName} onChange={(e) => set('lastName', e.target.value)} autoComplete="family-name" /></Field>
          <Field label={tx('Job title')}><Input value={v.designation} onChange={(e) => set('designation', e.target.value)} placeholder={tx('e.g. Export Manager')} /></Field>
          <Field label={tx('Phone')}><Input type="tel" value={v.phone} onChange={(e) => set('phone', e.target.value)} autoComplete="tel" /></Field>
          <Field label={tx('Sign-in email')} hint={tx('Contact our team to change the email linked to this account.')} className="sm:col-span-2">
            <Input value={account.email} disabled />
          </Field>
        </div>
        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-1 border-t border-gray-100 pt-4 text-xs text-gray-500">
          <span>{tx('Member since {{date}}', { date: fmtDate(account.createdAt) })}</span>
          {account.lastLoginAt && <span>{tx('Last sign-in {{date}}', { date: fmtDate(account.lastLoginAt) })}</span>}
          <span className="flex items-center gap-1 text-emerald-600"><Icon d={ICONS.check} className="h-3.5 w-3.5" strokeWidth={2.5} /> {' '}{tx('Email verified')}</span>
        </div>
        <SaveBar dirty={form.dirty} saving={saving} onSave={save} onReset={form.reset} />
      </Card>

      <Card title={tx('Change password')} subtitle={tx('Changing your password signs you out on other devices.')}>
        <form onSubmit={changePassword} className="max-w-md space-y-4" noValidate>
          <Field label={tx('Current password')}><PasswordInput value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} autoComplete="current-password" /></Field>
          <Field label={tx('New password')} hint={tx(PASSWORD_RULE)}><PasswordInput value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} autoComplete="new-password" /></Field>
          <Field label={tx('Confirm new password')}><PasswordInput value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" /></Field>
          {pwError && <p role="alert" className="text-sm text-red-600">{msg(pwError)}</p>}
          <Button type="submit" icon="lock" loading={pwSaving}>{tx('Update password')}</Button>
        </form>
      </Card>
    </div>
  )
}

export default AccountSection
