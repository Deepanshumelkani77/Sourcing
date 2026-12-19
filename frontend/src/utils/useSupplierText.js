import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'

// Text for the supplier page, its sign-in forms and the offer box.
//   t('hero.title')      → a key under "supplierPage" in the locale files
//   server('Basic Plan') → text that comes from the backend in English (plan details and
//                          error messages), translated through "serverText" in zh.json.
//                          Anything without a translation is shown as the backend sent it.
export const useSupplierText = () => {
  const { t: translate, i18n } = useTranslation()
  const isZh = i18n.resolvedLanguage === 'zh'

  const t = useCallback((key, options) => translate(`supplierPage.${key}`, options), [translate])
  const server = useCallback(
    (text) => (isZh && i18n.getResource('zh', 'translation', 'supplierPage')?.serverText?.[text]) || text,
    [isZh, i18n]
  )
  const date = (d) =>
    new Date(d).toLocaleDateString(isZh ? 'zh-CN' : 'en-GB', isZh ? { year: 'numeric', month: 'long', day: 'numeric' } : { day: '2-digit', month: 'short', year: 'numeric' })

  return { t, server, date, isZh }
}
