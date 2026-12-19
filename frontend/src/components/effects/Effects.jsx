import React, { useEffect, useRef, useState } from 'react'
import './effects.css'

/** Shows its content with a small rise the first time it scrolls into view. */
export const Reveal = ({ as: Tag = 'div', className = '', delay = 0, children }) => {
  const ref = useRef(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setVisible(true)
        observer.disconnect()
      },
      { threshold: 0.2, rootMargin: '0px 0px -8% 0px' }
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])

  return (
    <Tag
      ref={ref}
      className={`fx-reveal ${visible ? 'is-in' : ''} ${className}`}
      style={{ '--delay': `${delay}ms` }}
    >
      {children}
    </Tag>
  )
}

/** Grid for <LightCard>s: a red light on their borders follows the mouse, across neighbouring cards too. */
export const LightGrid = ({ className = '', children }) => {
  const ref = useRef(null)
  const cards = () => ref.current.querySelectorAll('.fx-card')

  const moveLight = (e) => {
    if (e.pointerType !== 'mouse') return
    cards().forEach((card) => {
      const box = card.getBoundingClientRect()
      card.style.setProperty('--x', `${e.clientX - box.left}px`)
      card.style.setProperty('--y', `${e.clientY - box.top}px`)
    })
  }
  const clearLight = () => {
    cards().forEach((card) => {
      card.style.removeProperty('--x')
      card.style.removeProperty('--y')
    })
  }

  return (
    <div ref={ref} onPointerMove={moveLight} onPointerLeave={clearLight} className={className}>
      {children}
    </div>
  )
}

/** White card with an animated line icon: above the text, or beside it with `row`. */
export const LightCard = ({ Art, title, body, delay, row = false }) => (
  <Reveal delay={delay}>
    <div className="fx-card fx-act">
      <div className={`fx-body ${row ? 'flex items-start gap-5 p-6 lg:p-7' : 'p-7 lg:p-8'}`}>
        <div className="shrink-0">
          <Art />
        </div>
        <div className={row ? 'min-w-0' : 'mt-7'}>
          <h3 className={`mb-2 text-xl font-semibold text-gray-900 ${row ? '' : 'lg:text-2xl'}`}>{title}</h3>
          <p className="text-gray-600 leading-relaxed">{body}</p>
        </div>
      </div>
    </div>
  </Reveal>
)

/** Counts up to a value such as "500+" or "98%" when it scrolls into view. */
export const CountUp = ({ value, duration = 1600 }) => {
  const ref = useRef(null)
  const [text, setText] = useState(value)

  useEffect(() => {
    const target = parseInt(value, 10)
    if (!target || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      observer.disconnect()
      const start = performance.now()
      const step = (now) => {
        const progress = Math.min(Math.max((now - start) / duration, 0), 1)
        const eased = 1 - (1 - progress) ** 3
        setText(progress < 1 ? value.replace(/\d+/, Math.round(target * eased)) : value)
        if (progress < 1) frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    })
    observer.observe(ref.current)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [value, duration])

  return <span ref={ref} className="tabular-nums">{text}</span>
}
