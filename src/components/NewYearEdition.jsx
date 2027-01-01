import React, { useEffect, useRef } from 'react'
import { seasonalConfig } from '../data/seasonalConfig'

const palettes = [
  ['#f6c96b', '#fff2c9', '#d99b38'],
  ['#7ab9ff', '#e0f0ff', '#4389dd'],
  ['#d1d8e5', '#ffffff', '#9aaac0'],
  ['#b99aff', '#efe4ff', '#8465d1'],
]

const randomBetween = (min, max) => min + Math.random() * (max - min)

function FireworksCanvas() {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context || !seasonalConfig.fireworksEnabled) return undefined

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0
    let height = 0
    let visible = true
    let frameId = 0
    let nextBurst = performance.now() + 650
    let nextFountain = 0
    let nextSparkle = 0
    let lastTime = performance.now()
    let particles = []

    const resize = () => {
      const bounds = canvas.getBoundingClientRect()
      const pixelRatio = Math.min(window.devicePixelRatio || 1, width < 620 ? 1.2 : 1.5)
      width = bounds.width
      height = bounds.height
      canvas.width = Math.round(width * pixelRatio)
      canvas.height = Math.round(height * pixelRatio)
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    }

    const addRocket = (targetX, targetY, palette) => {
      particles.push({
        kind: 'rocket',
        x: targetX + randomBetween(-7, 7),
        y: height + 5,
        vx: randomBetween(-0.045, 0.045),
        vy: -Math.max(4.5, height / 54),
        targetX,
        targetY,
        palette,
      })
    }

    const addBurst = (rocket) => {
      const palette = palettes[rocket.palette]
      const count = width < 620 ? 18 : 30
      for (let index = 0; index < count; index += 1) {
        const angle = (Math.PI * 2 * index) / count + randomBetween(-0.04, 0.04)
        const speed = randomBetween(0.9, 2.6)
        particles.push({
          kind: 'spark',
          x: rocket.targetX,
          y: rocket.targetY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          drag: 0.986,
          gravity: 0.035,
          life: 0,
          maxLife: randomBetween(1000, 1550),
          color: palette[index % palette.length],
          size: randomBetween(1, 1.8),
        })
      }

      for (let index = 0; index < 4; index += 1) {
        particles.push({
          kind: 'reflection',
          x: rocket.targetX + randomBetween(-24, 24),
          y: height * randomBetween(0.88, 0.96),
          vx: randomBetween(-0.25, 0.25),
          life: 0,
          maxLife: randomBetween(650, 1000),
          color: palette[index % palette.length],
          size: randomBetween(7, 20),
        })
      }
    }

    const addFountains = () => {
      for (const side of [0, 1]) {
        const x = width * (side === 0 ? randomBetween(0.07, 0.14) : randomBetween(0.86, 0.93))
        for (let index = 0; index < 2; index += 1) {
          particles.push({
            kind: 'spark',
            x,
            y: height * 0.97,
            vx: randomBetween(-0.65, 0.65),
            vy: -randomBetween(1.7, 3.1),
            drag: 0.978,
            gravity: 0.055,
            life: 0,
            maxLife: randomBetween(420, 700),
            color: index === 1 ? '#fff0bf' : '#d9ad55',
            size: randomBetween(0.9, 1.4),
          })
        }
      }
    }

    const addTwinkle = () => {
      const leftSide = Math.random() < 0.5
      particles.push({
        kind: 'twinkle',
        x: width * (leftSide ? randomBetween(0.04, 0.27) : randomBetween(0.73, 0.96)),
        y: height * randomBetween(0.14, 0.78),
        vx: randomBetween(-0.08, 0.08),
        vy: randomBetween(-0.12, 0.12),
        life: 0,
        maxLife: randomBetween(850, 1350),
        color: Math.random() < 0.72 ? '#f1d18b' : '#b9d8ff',
        size: randomBetween(0.8, 1.4),
      })
    }

    const choosePalette = () => {
      const choice = Math.random()
      if (choice < 0.56) return 0
      if (choice < 0.86) return 1
      if (choice < 0.95) return 2
      return 3
    }

    const scheduleEffects = (now) => {
      if (now >= nextBurst) {
        const firstSide = Math.random() < 0.5 ? 0 : 1
        const firstX = width * (firstSide === 0 ? randomBetween(0.12, 0.24) : randomBetween(0.76, 0.88))
        addRocket(firstX, height * randomBetween(0.16, 0.43), choosePalette())

        if (Math.random() < 0.18) {
          const otherX = width * (firstSide === 0 ? randomBetween(0.76, 0.88) : randomBetween(0.12, 0.24))
          addRocket(otherX, height * randomBetween(0.2, 0.42), choosePalette())
        }
        nextBurst = now + randomBetween(2800, 3900)
      }

      if (now >= nextFountain) {
        addFountains()
        nextFountain = now + 430
      }

      if (now >= nextSparkle) {
        addTwinkle()
        nextSparkle = now + randomBetween(700, 1250)
      }
    }

    const animate = (now) => {
      if (!visible || document.hidden) {
        lastTime = now
        frameId = requestAnimationFrame(animate)
        return
      }

      const delta = Math.min((now - lastTime) / 16.67, 2)
      lastTime = now
      context.clearRect(0, 0, width, height)
      scheduleEffects(now)

      const remaining = []
      for (const particle of particles) {
        if (particle.kind === 'rocket') {
          particle.x += particle.vx * delta
          particle.y += particle.vy * delta
          particle.vy += 0.045 * delta

          context.beginPath()
          context.moveTo(particle.x, particle.y + 16)
          context.lineTo(particle.x - particle.vx * 12, particle.y - 4)
          context.strokeStyle = palettes[particle.palette][1]
          context.globalAlpha = 0.48
          context.lineWidth = 1
          context.stroke()
          context.globalAlpha = 1

          if (particle.y <= particle.targetY || particle.vy > 0) {
            addBurst(particle)
          } else {
            remaining.push(particle)
          }
          continue
        }

        if (particle.kind === 'reflection') {
          particle.life += delta * 16.67
          particle.x += particle.vx * delta
          const shimmer = 0.08 + Math.abs(Math.sin(particle.life / 125)) * 0.12
          context.globalAlpha = Math.max(0, 1 - particle.life / particle.maxLife) * shimmer
          context.fillStyle = particle.color
          context.fillRect(particle.x, particle.y, particle.size, 1)
          context.globalAlpha = 1
          if (particle.life < particle.maxLife) remaining.push(particle)
          continue
        }

        particle.life += delta * 16.67
        particle.x += particle.vx * delta
        particle.y += particle.vy * delta
        particle.vx *= particle.drag ?? 0.99
        if (particle.kind === 'spark') {
          particle.vy = particle.vy * particle.drag + particle.gravity * delta
        }
        const opacity = Math.max(0, 1 - particle.life / particle.maxLife)

        context.globalAlpha = opacity * (
          particle.kind === 'twinkle'
            ? 0.2 + Math.abs(Math.sin(particle.life / 115)) * 0.55
            : 1
        )
        context.fillStyle = particle.color
        context.beginPath()
        context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2)
        context.fill()
        context.globalAlpha = 1
        if (particle.life < particle.maxLife) remaining.push(particle)
      }

      particles = remaining.length > 180 ? remaining.slice(-180) : remaining
      frameId = requestAnimationFrame(animate)
    }

    resize()
    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(canvas)
    const visibilityObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
    }, { threshold: 0.05 })
    visibilityObserver.observe(canvas)
    const handleVisibilityChange = () => {
      visible = !document.hidden
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    if (!reducedMotion) {
      frameId = requestAnimationFrame(animate)
    }

    return () => {
      cancelAnimationFrame(frameId)
      resizeObserver.disconnect()
      visibilityObserver.disconnect()
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  return <canvas ref={canvasRef} className="new-year-banner-fireworks" aria-hidden="true" />
}

export default function NewYearEdition() {
  if (!seasonalConfig.enabled) return null

  return (
    <section className="new-year-banner" aria-label="Happy New Year 2027 from Tech In Air">
      <img
        className="new-year-banner-artwork"
        src="/Images/new-year-2027-banner.webp"
        alt=""
        fetchPriority="high"
        decoding="async"
      />
      <FireworksCanvas />
      <div className="new-year-banner-copy">
        <h1>Happy New Year <span>2027</span></h1>
        <p className="new-year-banner-message">
          May this New Year bring happiness, success and countless new opportunities to you and your family.
        </p>
        <p className="new-year-banner-signature">Warm wishes from Tech In Air</p>
      </div>
    </section>
  )
}
