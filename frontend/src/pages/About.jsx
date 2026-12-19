import React from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CountUp, LightCard, LightGrid, Reveal } from '../components/effects/Effects'
import {
  IconChecklist,
  IconClock,
  IconCostSheet,
  IconEndToEnd,
  IconFactory,
  IconGlobe,
  IconQuality,
  IconRisk,
  IconSavings,
} from '../components/effects/LineIcons'

/**
 * Images: replace the URLs below with your own photos.
 * If you keep images in /public/images, use src="/images/hero.jpg" instead.
 */
const HERO_IMAGE =
  'https://images.unsplash.com/photo-1605902711622-cfb43c4437b5?w=1600&h=800&fit=crop'
const STORY_IMAGE =
  'https://images.unsplash.com/photo-1494412574643-ff11b0a5c1c3?auto=format&fit=crop&w=1200&q=80'
const CTA_IMAGE =
  'https://images.unsplash.com/photo-1578575437130-527eed3abbec?auto=format&fit=crop&w=1200&q=80'

const ChevronDivider = () => (
  <svg
    className="w-4 h-4 text-white/50"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M7.5 4.5L13 10l-5.5 5.5" />
  </svg>
)

const MISSION = [
  { key: 'qualityFirst', Art: IconQuality },
  { key: 'trustTransparency', Art: IconCostSheet },
  { key: 'globalReach', Art: IconGlobe },
]

const REASONS = [
  { key: 'expertKnowledge', Art: IconFactory },
  { key: 'qualityAssurance', Art: IconChecklist },
  { key: 'costEfficiency', Art: IconSavings },
  { key: 'endToEndService', Art: IconEndToEnd },
  { key: 'riskManagement', Art: IconRisk },
  { key: 'support', Art: IconClock },
]

const About = () => {
  const { t } = useTranslation()

  const stats = [
    ['500+', 'about.stats.clients'],
    ['1000+', 'about.stats.products'],
    ['50+', 'about.stats.countries'],
    ['98%', 'about.stats.delivery'],
  ]

  return (
    <div className="min-h-screen bg-white">
      {/* ---------------- Hero ---------------- */}
      <div className="relative w-full h-[340px] sm:h-[420px] overflow-hidden">
        <img
          src={HERO_IMAGE}
          alt="Container port and cargo shipping operations"
          className="fx-hero-image absolute inset-0 w-full h-full object-cover"
        />
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(120deg, rgba(120,12,3,0.22), rgba(120,12,3,0.25))`,
          }}
        />

        <div className="fx-hero-text relative z-10 h-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col justify-center">
          <div className="flex items-center gap-2 text-sm text-white/70 mb-4">
            <span>{t('nav.home')}</span>
            <ChevronDivider />
            <span className="text-white font-medium">{t('nav.about')}</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold text-white max-w-xl leading-tight">
            {t('about.hero.title')}
          </h1>
          <p className="text-white/85 text-base sm:text-lg mt-4 max-w-xl leading-relaxed">
            {t('about.hero.subtitle')}
          </p>
        </div>
      </div>

      {/* ---------------- Stats bar ---------------- */}
      <section className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 text-center">
            {stats.map(([value, labelKey], i) => (
              <Reveal key={labelKey} delay={i * 90}>
                <div className="text-4xl md:text-5xl font-bold tracking-tight text-gray-900 mb-2">
                  <CountUp value={value} />
                </div>
                <div className="text-gray-600">{t(labelKey)}</div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Our Story (image on right) ---------------- */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-white">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
            {/* Text */}
            <div>
              <Reveal>
                <span className="inline-block text-sm font-semibold text-[#F41703] mb-3">
                  {t('about.story.label')}
                </span>
                <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-6">
                  {t('about.story.title')}
                </h2>
                <p className="text-gray-600 leading-relaxed mb-4">
                  {t('about.story.paragraph1')}
                </p>
                <p className="text-gray-600 leading-relaxed mb-8">
                  {t('about.story.paragraph2')}
                </p>
              </Reveal>

              <ul className="space-y-3">
                {[
                  'about.story.point1',
                  'about.story.point2',
                  'about.story.point3',
                ].map((pointKey, i) => (
                  <Reveal as="li" key={pointKey} delay={i * 120} className="flex items-start gap-3">
                    <svg
                      className="fx-tick w-5 h-5 text-[#F41703] mt-0.5 flex-shrink-0"
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path pathLength="1" d="M4 10.5l4 4 8.5-9" />
                    </svg>
                    <span className="text-gray-700">{t(pointKey)}</span>
                  </Reveal>
                ))}
              </ul>
            </div>

            {/* Image */}
            <Reveal className="fx-photo relative rounded-2xl overflow-hidden">
              <img
                src={STORY_IMAGE}
                alt="Warehouse and logistics operations"
                className="w-full h-[380px] md:h-[500px] object-cover"
              />
              <div className="absolute inset-0 rounded-2xl ring-1 ring-inset ring-black/5" />
            </Reveal>
          </div>
        </div>
      </section>

      {/* ---------------- Mission ---------------- */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-gray-50 border-y border-gray-200">
        <div className="max-w-7xl mx-auto">
          <Reveal className="max-w-2xl mb-12">
            <span className="inline-block text-sm font-semibold text-[#F41703] mb-3">
              {t('about.mission.label')}
            </span>
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
              {t('about.mission.title')}
            </h2>
            <p className="text-lg text-gray-600 leading-relaxed">
              {t('about.mission.subtitle')}
            </p>
          </Reveal>

          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-gray-200">
            {MISSION.map(({ key, Art }, i) => (
              <div key={key} className="py-8 md:py-2 md:px-8 lg:px-10 first:pt-0 md:first:pt-2 md:first:pl-0 md:last:pr-0">
                <Reveal delay={i * 130} className="fx-act">
                  <Art />
                  <h3 className="mt-6 mb-2 text-xl lg:text-2xl font-semibold text-gray-900">
                    {t(`about.mission.${key}.title`)}
                  </h3>
                  <p className="text-gray-600 leading-relaxed">{t(`about.mission.${key}.body`)}</p>
                </Reveal>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------- Why Choose Us ---------------- */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-white">
        <div className="max-w-7xl mx-auto">
          <Reveal className="max-w-2xl mb-12">
            <span className="inline-block text-sm font-semibold text-[#F41703] mb-3">
              {t('about.whyChooseUs.label')}
            </span>
            <h2 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">
              {t('about.whyChooseUs.title')}
            </h2>
            <p className="text-lg text-gray-600 leading-relaxed">
              {t('about.whyChooseUs.subtitle')}
            </p>
          </Reveal>

          <LightGrid className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 lg:gap-6">
            {REASONS.map(({ key, Art }, i) => (
              <LightCard
                key={key}
                Art={Art}
                title={t(`about.whyChooseUs.${key}.title`)}
                body={t(`about.whyChooseUs.${key}.body`)}
                delay={(i % 3) * 110}
              />
            ))}
          </LightGrid>
        </div>
      </section>

      {/* ---------------- CTA ---------------- */}
      <section className="px-4 sm:px-6 lg:px-8 pb-20 bg-white">
        <div className="max-w-7xl mx-auto">
          <Reveal className="relative rounded-2xl overflow-hidden">
            <img
              src={CTA_IMAGE}
              alt="Cargo ship loaded with containers"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gray-900/75" />
            <div className="relative px-6 py-16 md:py-20 text-center">
              <h2 className="text-3xl md:text-4xl font-bold text-white mb-4">
                {t('about.cta.title')}
              </h2>
              <p className="text-lg text-gray-200 max-w-2xl mx-auto mb-8">
                {t('about.cta.subtitle')}
              </p>
              <Link to="/contact" className="bg-[#F41703] text-white px-8 py-3.5 rounded-lg font-medium hover:bg-[#d31402] transition-colors shadow-lg inline-block">
                {t('about.cta.button')}
              </Link>
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  )
}

export default About
