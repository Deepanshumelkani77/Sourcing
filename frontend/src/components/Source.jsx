import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Reveal } from './effects/Effects'
import {
  IconBag,
  IconCnc,
  IconDesign,
  IconFactory,
  IconMachinery,
  IconNut,
  IconPlug,
  IconPot,
  IconProduct,
  IconWrench,
} from './effects/LineIcons'

// Drop real photos into /public/images/... using these paths.
// Recommended: 1200x900px (4:3), .jpg or .webp, under 300kb.
const machineryItems = [
  {
    image: 'https://images.unsplash.com/photo-1513828583688-c52646db42da?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80',
    Art: IconMachinery,
    titleKey: 'source.machinery.industrialMachinery.title',
    descKey: 'source.machinery.industrialMachinery.desc',
  },
  {
    image: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80',
    Art: IconFactory,
    titleKey: 'source.machinery.manufacturingEquipment.title',
    descKey: 'source.machinery.manufacturingEquipment.desc',
  },
  {
    image: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80',
    Art: IconProduct,
    titleKey: 'source.machinery.packagingMachinery.title',
    descKey: 'source.machinery.packagingMachinery.desc',
  },
  {
    image: 'https://images.unsplash.com/photo-1567789884554-0b844b597180?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80',
    Art: IconCnc,
    titleKey: 'source.machinery.cncAutomation.title',
    descKey: 'source.machinery.cncAutomation.desc',
  },
  {
    image: 'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80',
    Art: IconWrench,
    titleKey: 'source.machinery.specializedMachinery.title',
    descKey: 'source.machinery.specializedMachinery.desc',
  },
]

const productItems = [
  {
    image: 'https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80',
    Art: IconPot,
    titleKey: 'source.products.homeKitchen.title',
    descKey: 'source.products.homeKitchen.desc',
  },
  {
    image: 'https://images.unsplash.com/photo-1537462715879-360eeb61a0ad?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80',
    Art: IconNut,
    titleKey: 'source.products.industrialProducts.title',
    descKey: 'source.products.industrialProducts.desc',
  },
  {
    image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80',
    Art: IconBag,
    titleKey: 'source.products.consumerProducts.title',
    descKey: 'source.products.consumerProducts.desc',
  },
  {
    image: 'https://images.unsplash.com/photo-1550009158-9ebf69173e03?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80',
    Art: IconPlug,
    titleKey: 'source.products.electricalElectronics.title',
    descKey: 'source.products.electricalElectronics.desc',
  },
  {
    image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?ixlib=rb-4.0.3&auto=format&fit=crop&w=1000&q=80',
    Art: IconDesign,
    titleKey: 'source.products.customProducts.title',
    descKey: 'source.products.customProducts.desc',
  },
]

/**
 * One photo panel. On computers the five panels of a row share the width and the
 * open one grows to show its description; on phones and tablets all are shown open.
 */
const Panel = ({ image, Art, title, desc, open, onOpen, delay, className = '' }) => {
  const [imgFailed, setImgFailed] = useState(false)

  return (
    <Reveal
      as="li"
      delay={delay}
      className={`min-w-0 lg:basis-0 lg:transition-[flex-grow] lg:duration-500 lg:ease-out motion-reduce:transition-none ${
        open ? 'lg:grow-[2.4]' : 'lg:grow'
      } ${className}`}
    >
      <button
        type="button"
        onMouseEnter={onOpen}
        onFocus={onOpen}
        onClick={onOpen}
        className="fx-act group relative block w-full h-60 sm:h-72 lg:h-[440px] rounded-2xl overflow-hidden bg-gray-800 text-left cursor-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F41703]"
      >
        {!imgFailed && (
          <img
            src={image}
            alt=""
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 motion-reduce:transition-none"
          />
        )}
        <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />

        <span className="fx-tile absolute top-4 left-4 w-12 h-12 rounded-xl bg-white flex items-center justify-center">
          <Art />
        </span>

        <span className="absolute inset-x-0 bottom-0 p-4 xl:p-5">
          <span className="block text-white font-semibold text-xl lg:text-base xl:text-lg leading-tight">{title}</span>
          <span
            className={`grid transition-[grid-template-rows,opacity] duration-500 ease-out motion-reduce:transition-none ${
              open ? '' : 'lg:grid-rows-[0fr] lg:opacity-0'
            }`}
          >
            <span className="overflow-hidden">
              {/* fixed width: the lines do not jump while the panel grows */}
              <span className="block pt-2 text-white/85 leading-relaxed lg:w-[290px] xl:w-[360px]">{desc}</span>
            </span>
          </span>
        </span>
      </button>
    </Reveal>
  )
}

const CategoryBlock = ({ labelKey, headlineKey, descriptionKey, items, t }) => {
  const [open, setOpen] = useState(0)

  return (
    <div>
      <Reveal className="flex flex-col md:flex-row md:items-end md:justify-between gap-3 mb-8">
        <div>
          <span className="text-xs font-semibold text-[#F41703] tracking-wide">{t(labelKey)}</span>
          <h3 className="text-2xl md:text-3xl font-bold text-gray-900 mt-1">{t(headlineKey)}</h3>
        </div>
        <p className="text-gray-600 max-w-sm">{t(descriptionKey)}</p>
      </Reveal>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:flex lg:gap-3">
        {items.map(({ titleKey, descKey, ...item }, i) => (
          <Panel
            key={titleKey}
            {...item}
            title={t(titleKey)}
            desc={t(descKey)}
            open={i === open}
            onOpen={() => setOpen(i)}
            delay={i * 80}
            className={i === items.length - 1 ? 'sm:col-span-2' : ''}
          />
        ))}
      </ul>
    </div>
  )
}

const Source = () => {
  const { t } = useTranslation()

  return (
    <section className="py-20 md:py-24 px-4 bg-white overflow-hidden">
      <div className="max-w-7xl mx-auto">
        <Reveal className="text-center mb-14 md:mb-16">
          <h2 className="text-3xl md:text-5xl font-bold tracking-tight text-gray-900 mb-4">{t('source.title')}</h2>
          <p className="text-lg text-gray-600 max-w-xl mx-auto">{t('source.subtitle')}</p>
        </Reveal>

        <div className="space-y-16 md:space-y-20">
          <CategoryBlock
            labelKey="source.machinery.label"
            headlineKey="source.machinery.headline"
            descriptionKey="source.machinery.description"
            items={machineryItems}
            t={t}
          />
          <CategoryBlock
            labelKey="source.products.label"
            headlineKey="source.products.headline"
            descriptionKey="source.products.description"
            items={productItems}
            t={t}
          />
        </div>
      </div>
    </section>
  )
}

export default Source
