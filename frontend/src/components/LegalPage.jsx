import React from 'react'
import { useTranslation } from 'react-i18next'

/*
  Layout for the Privacy Policy and Data Deletion pages.
  The text is in src/locales under `legal.<id>`: a title and a list of sections, each made of
  blocks: p, h3, ul, ol, box (grey contact box) or warning (red box).
  Text may contain <strong>…</strong>, and <a>…</a> around an email address or a web address.
*/
const Rich = ({ text }) =>
  text.split(/(<strong>.*?<\/strong>|<a>.*?<\/a>)/).map((part, i) => {
    const [, tag, inner] = part.match(/^<(strong|a)>(.*)<\/\1>$/) || []
    if (tag === 'strong') return <strong key={i}>{inner}</strong>
    if (tag === 'a') {
      return (
        <a key={i} href={inner.includes('@') ? `mailto:${inner}` : inner} className="text-[#F41703] hover:underline">
          {inner}
        </a>
      )
    }
    return part
  })

const Items = ({ items }) =>
  items.map((item, i) => (
    <li key={i}>
      <Rich text={item.text || item} />
      {item.ul && (
        <ul className="list-disc pl-6 mt-2 space-y-1">
          <Items items={item.ul} />
        </ul>
      )}
    </li>
  ))

const Block = ({ block, afterList, last }) => {
  if (block.p) {
    return (
      <p className={`text-gray-600 leading-relaxed ${afterList ? 'mt-4' : last ? '' : 'mb-4'}`}>
        <Rich text={block.p} />
      </p>
    )
  }
  if (block.h3) return <h3 className={`text-lg font-medium text-gray-900 mb-2 ${afterList ? 'mt-4' : ''}`}>{block.h3}</h3>
  if (block.ul) {
    return (
      <ul className="list-disc pl-6 text-gray-600 space-y-2">
        <Items items={block.ul} />
      </ul>
    )
  }
  if (block.ol) {
    return (
      <ol className={`list-decimal pl-6 text-gray-600 ${block.ol.some((item) => item.ul) ? 'space-y-4' : 'space-y-2'}`}>
        <Items items={block.ol} />
      </ol>
    )
  }
  if (block.box) {
    return (
      <div className="bg-gray-50 rounded-lg p-6">
        <ul className="space-y-2 text-gray-600">
          <Items items={block.box} />
        </ul>
      </div>
    )
  }
  return (
    <div className="bg-red-50 border border-red-200 rounded-lg p-6">
      <p className="text-red-800 leading-relaxed">
        <Rich text={block.warning} />
      </p>
    </div>
  )
}

const LegalPage = ({ id }) => {
  const { t, i18n } = useTranslation()
  const isZh = i18n.resolvedLanguage === 'zh'
  const sections = t(`legal.${id}.sections`, { returnObjects: true })

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-2xl shadow-lg p-8 md:p-12">
          <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-8">{t(`legal.${id}.title`)}</h1>

          <p className="text-gray-600 mb-8">
            {t('legal.lastUpdated', { date: new Date().toLocaleDateString(isZh ? 'zh-CN' : undefined) })}
          </p>

          <div className="space-y-8">
            {sections.map((section) => (
              <section key={section.heading}>
                <h2 className="text-2xl font-semibold text-gray-900 mb-4">{section.heading}</h2>
                {section.blocks.map((block, i) => {
                  const previous = section.blocks[i - 1]
                  return <Block key={i} block={block} afterList={Boolean(previous?.ul || previous?.ol)} last={i === section.blocks.length - 1} />
                })}
              </section>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export default LegalPage
