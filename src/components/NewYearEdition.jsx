import React, { useEffect, useRef } from 'react'
import { seasonalConfig } from '../data/seasonalConfig'

const palette = ['#ffd98a', '#f3b83f', '#8ec9ff', '#d9dfe8', '#bca7ff', '#ffffff']

export function NewYearGreetingBanner() {
  const canvasRef = useRef(null)
  const frameRef = useRef(0)

  useEffect(() => {
    if (!seasonalConfig.enabled || !seasonalConfig.fireworksEnabled) return undefined
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const ctx = canvas.getContext('2d')
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0
    let height = 0
    let visible = true
    let lastTime = performance.now()
    let nextBurst = 900
    let particles = []

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      width = rect.width
      height = rect.height
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    const launch = (targetX, targetY, style = 'peony', delay = 0) => {
      const mobile = width < 700
      particles.push({
        kind: 'rocket',
        x: targetX + (targetX < width / 2 ? -width * 0.2 : width * 0.2),
        y: height + 8,
        vx: (targetX - (targetX < width / 2 ? -width * 0.2 : width * 0.2)) / 55,
        vy: -Math.max(7.2, height * 0.025),
        tx: targetX,
        ty: targetY,
        delay,
        life: 0,
        style,
      })
      if (mobile && particles.length > 90) particles = particles.slice(-90)
    }

    const explode = (rocket) => {
      const count = width < 700 ? 38 : rocket.style === 'willow' ? 70 : 58
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.09
        const speed = rocket.style === 'willow'
          ? 0.7 + Math.random() * 1.7
          : 1.2 + Math.random() * (rocket.style === 'chrysanthemum' ? 2.5 : 2)
        const color = rocket.style === 'blue'
          ? (i % 3 === 0 ? '#ffffff' : '#86baff')
          : palette[Math.floor(Math.random() * palette.length)]
        particles.push({
          kind: 'spark',
          x: rocket.tx,
          y: rocket.ty,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: rocket.style === 'willow' ? 1500 : 1100 + Math.random() * 500,
          color,
          size: rocket.style === 'willow' ? 1.2 : 1.5,
          willow: rocket.style === 'willow',
          drag: rocket.style === 'willow' ? 0.992 : 0.985,
        })
      }
    }

    const schedule = (now) => {
      if (now > nextBurst) {
        const left = width * (0.18 + Math.random() * 0.12)
        const right = width * (0.70 + Math.random() * 0.12)
        const y = height * (0.18 + Math.random() * 0.32)
        const styles = ['golden', 'peony', 'chrysanthemum', 'blue', 'willow']
        launch(left, y, styles[Math.floor(Math.random() * styles.length)])
        if (Math.random() > 0.48) launch(right, y * (0.78 + Math.random() * 0.35), styles[Math.floor(Math.random() * styles.length)])
        nextBurst = now + 1800 + Math.random() * 2600
      }
    }

    const animate = (now) => {
      if (!visible) {
        frameRef.current = requestAnimationFrame(animate)
        return
      }
      const dt = Math.min((now - lastTime) / 16.67, 2)
      lastTime = now
      ctx.clearRect(0, 0, width, height)
      schedule(now)

      const surviving = []
      for (const particle of particles) {
        if (particle.delay > 0) {
          particle.delay -= dt * 16.67
          surviving.push(particle)
          continue
        }
        particle.life += dt * 16.67
        if (particle.kind === 'rocket') {
          particle.x += particle.vx * dt
          particle.y += particle.vy * dt
          particle.vy += 0.035 * dt
          ctx.beginPath()
          ctx.moveTo(particle.x, particle.y + 8)
          ctx.lineTo(particle.x - particle.vx * 5, particle.y + 20)
          ctx.strokeStyle = 'rgba(255, 218, 137, .75)'
          ctx.lineWidth = 1.2
          ctx.stroke()
          ctx.fillStyle = '#fff3bd'
          ctx.beginPath()
          ctx.arc(particle.x, particle.y, 1.5, 0, Math.PI * 2)
          ctx.fill()
          if (particle.y <= particle.ty || particle.vy > 0.4) {
            explode(particle)
          } else {
            surviving.push(particle)
          }
        } else {
          particle.vx *= particle.drag
          particle.vy = particle.vy * particle.drag + 0.018 * dt
          particle.x += particle.vx * dt
          particle.y += particle.vy * dt
          const alpha = Math.max(0, 1 - particle.life / particle.maxLife)
          ctx.globalAlpha = alpha
          ctx.fillStyle = particle.color
          ctx.beginPath()
          ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2)
          ctx.fill()
          ctx.globalAlpha = 1
          if (particle.life < particle.maxLife) surviving.push(particle)
        }
      }
      particles = surviving
      frameRef.current = requestAnimationFrame(animate)
    }

    resize()
    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(canvas)
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting }, { threshold: 0.05 })
    observer.observe(canvas)
    const handleVisibility = () => { visible = !document.hidden }
    document.addEventListener('visibilitychange', handleVisibility)

    if (reducedMotion) {
      ctx.clearRect(0, 0, width, height)
    } else {
      launch(width * 0.22, height * 0.34, 'willow')
      launch(width * 0.78, height * 0.28, 'blue')
      frameRef.current = requestAnimationFrame(animate)
    }

    return () => {
      cancelAnimationFrame(frameRef.current)
      resizeObserver.disconnect()
      observer.disconnect()
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [])

  return (
    <section className="new-year-greeting-wrap" aria-label="Happy New Year 2027 from Tech in Air">
      <div className="new-year-greeting-banner">
        <canvas ref={canvasRef} className="new-year-fireworks" aria-hidden="true" />
        <div className="new-year-sky-glow" aria-hidden="true" />
        <div className="new-year-skyline" aria-hidden="true" />
        <div className="new-year-water" aria-hidden="true" />
        <div className="new-year-greeting-copy">
          <p className="new-year-greeting-eyebrow">WELCOME TO</p>
          <h1>Happy New Year</h1>
          <div className="new-year-centerpiece" aria-label="2027">2027</div>
          <p className="new-year-greeting-message">
            May this year bring you new opportunities, meaningful achievements and countless reasons to celebrate.
          </p>
          <p className="new-year-greeting-signature">WARM WISHES FROM TECH IN AIR</p>
        </div>
      </div>
    </section>
  )
}

export default function NewYearEdition({ suppressParticles = false }) {
  if (!seasonalConfig.enabled) return null
  return (
    <>
      {seasonalConfig.ambientParticlesEnabled && !suppressParticles && (
        <div className="new-year-global-particles" aria-hidden="true">
          {Array.from({ length: 10 }, (_, index) => (
            <span key={index} style={{ '--new-year-left': `${(index * 43 + 7) % 100}%`, '--new-year-delay': `${-index * 1.4}s` }} />
          ))}
        </div>
      )}
    </>
  )
}
