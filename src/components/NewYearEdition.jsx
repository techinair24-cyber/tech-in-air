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
    let nextBurst = performance.now() + 450
    let nextFountain = 0
    let nextConfetti = 0
    let lastTime = performance.now()
    let particles = []

    const resize = () => {
      const bounds = canvas.getBoundingClientRect()
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5)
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
      const count = width < 620 ? 32 : 48
      for (let index = 0; index < count; index += 1) {
        const angle = (Math.PI * 2 * index) / count + randomBetween(-0.04, 0.04)
        const speed = randomBetween(1.1, 3)
        particles.push({
          kind: 'spark',
          x: rocket.targetX,
          y: rocket.targetY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          drag: 0.986,
          gravity: 0.035,
          life: 0,
          maxLife: randomBetween(900, 1400),
          color: palette[index % palette.length],
          size: randomBetween(1, 1.8),
        })
      }
    }

    const addFountains = () => {
      for (const side of [0, 1]) {
        const x = width * (side === 0 ? randomBetween(0.055, 0.12) : randomBetween(0.88, 0.945))
        for (let index = 0; index < 3; index += 1) {
          particles.push({
            kind: 'spark',
            x,
            y: height * 0.97,
            vx: randomBetween(-0.9, 0.9),
            vy: -randomBetween(1.8, 3.8),
            drag: 0.978,
            gravity: 0.055,
            life: 0,
            maxLife: randomBetween(420, 760),
            color: index === 1 ? '#fff0bf' : '#d9ad55',
            size: randomBetween(1, 1.6),
          })
        }
      }
    }

    const addConfetti = () => {
      const leftSide = Math.random() < 0.5
      particles.push({
        kind: 'confetti',
        x: width * (leftSide ? randomBetween(0.04, 0.18) : randomBetween(0.82, 0.96)),
        y: randomBetween(-10, 0),
        vx: randomBetween(-0.3, 0.3),
        vy: randomBetween(0.25, 0.7),
        rotation: randomBetween(0, Math.PI),
        rotationSpeed: randomBetween(-0.025, 0.025),
        life: 0,
        maxLife: randomBetween(2200, 3400),
        color: Math.random() < 0.75 ? '#d6b15f' : '#96aecb',
        size: randomBetween(1.5, 2.5),
      })
    }

    const scheduleEffects = (now) => {
      if (now >= nextBurst) {
        const leftX = width * randomBetween(0.17, 0.25)
        const rightX = width * randomBetween(0.75, 0.83)
        const leftY = height * randomBetween(0.17, 0.43)
        const rightY = height * randomBetween(0.18, 0.4)
        addRocket(leftX, leftY, Math.floor(Math.random() * palettes.length))
        if (Math.random() > 0.18) addRocket(rightX, rightY, Math.floor(Math.random() * palettes.length))
        nextBurst = now + randomBetween(1900, 2800)
      }

      if (now >= nextFountain) {
        addFountains()
        nextFountain = now + 250
      }

      if (now >= nextConfetti) {
        addConfetti()
        nextConfetti = now + randomBetween(550, 950)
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
          context.moveTo(particle.x, particle.y + 13)
          context.lineTo(particle.x - particle.vx * 9, particle.y - 2)
          context.strokeStyle = palettes[particle.palette][1]
          context.globalAlpha = 0.58
          context.lineWidth = 1.1
          context.stroke()
          context.globalAlpha = 1

          if (particle.y <= particle.targetY || particle.vy > 0) {
            addBurst(particle)
          } else {
            remaining.push(particle)
          }
          continue
        }

        particle.life += delta * 16.67
        particle.x += particle.vx * delta
        particle.y += particle.vy * delta
        particle.vx *= particle.drag ?? 0.99
        particle.vy = particle.vy * (particle.drag ?? 0.99) + (particle.gravity ?? 0.01) * delta
        const opacity = Math.max(0, 1 - particle.life / particle.maxLife)

        context.globalAlpha = opacity * (particle.kind === 'confetti' ? 0.58 : 1)
        context.fillStyle = particle.color
        if (particle.kind === 'confetti') {
          particle.rotation += particle.rotationSpeed * delta
          context.save()
          context.translate(particle.x, particle.y)
          context.rotate(particle.rotation)
          context.fillRect(-particle.size, -particle.size / 2, particle.size * 2, particle.size)
          context.restore()
        } else {
          context.beginPath()
          context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2)
          context.fill()
        }
        context.globalAlpha = 1
        if (particle.life < particle.maxLife) remaining.push(particle)
      }

      particles = remaining.length > 260 ? remaining.slice(-260) : remaining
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
      <div className="new-year-banner-artwork" aria-hidden="true" />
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
