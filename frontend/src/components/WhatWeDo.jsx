import React from 'react'
import { useTranslation } from 'react-i18next'
import { LightCard, LightGrid, Reveal } from './effects/Effects'
import {
  IconEndToEnd,
  IconMachinery,
  IconProduct,
  IconQuality,
  IconShipping,
  IconSupplier,
} from './effects/LineIcons'

const SERVICES = [
  { key: 'machinerySourcing', Art: IconMachinery },
  { key: 'productSourcing', Art: IconProduct },
  { key: 'supplierIdentification', Art: IconSupplier },
  { key: 'qualityInspection', Art: IconQuality },
  { key: 'logisticsShipping', Art: IconShipping },
  { key: 'endToEndSourcing', Art: IconEndToEnd },
]

const WhatWeDo = () => {
  const { t } = useTranslation()
  const title = t('whatWeDo.title')
  const subtitle = t('whatWeDo.subtitle')

  return (
    <section className="py-20 md:py-24 px-4 bg-white overflow-hidden">
      <div className="max-w-7xl mx-auto">
        <Reveal className="text-center mb-12 md:mb-16">
          {/* In Chinese both lines are the same words, so show them once */}
          {subtitle !== title && (
            <span className="inline-block text-sm font-semibold text-[#F41703] mb-3">{subtitle}</span>
          )}
          <h2 className="text-3xl md:text-5xl font-bold tracking-tight text-gray-900">{title}</h2>
        </Reveal>

        <LightGrid className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 lg:gap-6">
          {SERVICES.map(({ key, Art }, i) => (
            <LightCard
              key={key}
              row
              Art={Art}
              title={t(`whatWeDo.${key}.title`)}
              body={t(`whatWeDo.${key}.body`)}
              delay={(i % 3) * 110}
            />
          ))}
        </LightGrid>
      </div>
    </section>
  )
}

export default WhatWeDo
