import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { LightGrid, Reveal } from './effects/Effects'

const photo = (id) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=800&q=80`

const COUNTRIES = [
  { key: 'africa', slug: 'africa', image: photo('1547471080-7cc2caa01a7e') },
  { key: 'india', slug: 'india', image: photo('1524492412937-b28074a5d7da') },
  { key: 'middleEast', slug: 'middle-east', image: photo('1512453979798-5ea266f8880c') }, // Dubai
  { key: 'southeastAsia', slug: 'southeast-asia', image: photo('1525625293386-3f8f99389edd') }, // Singapore
  { key: 'europe', slug: 'europe', image: photo('1502602898657-3e91760cbb34') }, // Paris
]

// Middle of each of the five cards, in the units of the drawing below
const CARD_CENTRES = [115, 370, 624, 878, 1133]

/** Shipping routes from China down to each card (computers only). `active` is the card under the mouse. */
const Routes = ({ active }) => (
  <svg viewBox="0 0 1248 120" className="fx-routes hidden lg:block w-full overflow-visible" fill="none" stroke="#F41703" strokeLinecap="round" aria-hidden="true">
    {CARD_CENTRES.map((x, i) => {
      const line = `M624 0C624 70 ${x} 30 ${x} 110`
      return (
        <g key={x} className={i === active ? 'is-active' : ''} style={{ '--ship-delay': `${i * -0.7}s` }}>
          <path className="fx-route" pathLength="1" d={line} strokeWidth="2" />
          <path className="fx-ship" pathLength="1" d={line} strokeWidth="4" />
          <circle className="fx-port" cx={x} cy="112" r="5" fill="#fff" strokeWidth="2.5" />
        </g>
      )
    })}
  </svg>
)

const CountryCard = ({ name, description, image, slug, more, delay, onActive, className }) => (
  <Reveal as="li" delay={delay} className={className}>
    <Link
      to={`/countries/${slug}`}
      onMouseEnter={() => onActive(true)}
      onMouseLeave={() => onActive(false)}
      onFocus={() => onActive(true)}
      onBlur={() => onActive(false)}
      className="fx-card group block focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F41703]"
    >
      <div className="fx-body overflow-hidden flex sm:flex-col">
        <div className="relative w-32 shrink-0 sm:w-full sm:h-56 overflow-hidden bg-gray-200">
          <img
            src={image}
            alt=""
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-110 motion-reduce:transition-none"
          />
        </div>
        <div className="flex flex-col flex-1 p-5">
          <h3 className="text-xl font-semibold text-gray-900 mb-2">{name}</h3>
          <p className="text-gray-600 leading-relaxed mb-4">{description}</p>
          <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-semibold text-[#F41703]">
            {more}
            <svg
              viewBox="0 0 20 20"
              className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1.5 motion-reduce:transition-none"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 10h13M11 5l5 5-5 5" />
            </svg>
          </span>
        </div>
      </div>
    </Link>
  </Reveal>
)

const Countries = () => {
  const { t } = useTranslation()
  const [active, setActive] = useState(null)

  return (
    <section className="py-20 md:py-24 px-4 bg-gradient-to-r from-red-50 to-orange-100 overflow-hidden">
      <div className="max-w-7xl mx-auto">
        <Reveal className="text-center mb-10">
          <h2 className="text-3xl md:text-5xl font-bold tracking-tight text-gray-900 mb-4">{t('countries.title')}</h2>
          <p className="text-lg md:text-xl text-gray-700 max-w-2xl mx-auto">{t('countries.subtitle')}</p>
        </Reveal>

        <Reveal className="hidden lg:block mb-2">
          <div className="text-center">
            <span className="inline-block rounded-full bg-[#F41703] px-6 py-2 font-semibold text-white">
              {t('countryPageContent.route.china')}
            </span>
          </div>
          <Routes active={active} />
        </Reveal>

        <LightGrid>
          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 sm:gap-6">
            {COUNTRIES.map(({ key, slug, image }, i) => (
              <CountryCard
                key={key}
                name={t(`countries.${key}.name`)}
                description={t(`countries.${key}.description`)}
                image={image}
                slug={slug}
                more={t('countries.learnMore')}
                delay={i * 90}
                onActive={(on) => setActive(on ? i : null)}
                className={i === COUNTRIES.length - 1 ? 'sm:col-span-2 lg:col-span-1' : ''}
              />
            ))}
          </ul>
        </LightGrid>

        <Reveal className="mt-14 text-center">
          <p className="text-2xl md:text-3xl font-semibold text-gray-900">{t('countries.tagline')}</p>
        </Reveal>
      </div>
    </section>
  )
}

export default Countries
