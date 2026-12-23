import React from 'react'
import { Bell, Sparkles } from 'lucide-react'

export const CHRISTMAS_EDITION_ENABLED = true
export const CHRISTMAS_FLYBY_DURATION_SECONDS = 15.650249

export function ChristmasNavLights() {
  return (
    <div className="christmas-nav-lights" aria-hidden="true">
      {Array.from({ length: 20 }, (_, index) => (
        <span key={index} className={`christmas-nav-bulb christmas-nav-bulb-${index % 5}`} />
      ))}
    </div>
  )
}

export function ChristmasSnowfall() {
  return (
    <div className="christmas-snowfall" aria-hidden="true">
      {Array.from({ length: 24 }, (_, index) => (
        <span
          key={index}
          style={{
            '--snow-left': `${(index * 41) % 100}%`,
            '--snow-delay': `${-(index * 0.73) % 12}s`,
            '--snow-duration': `${10 + (index % 7)}s`,
            '--snow-size': `${3 + (index % 4)}px`,
          }}
        />
      ))}
    </div>
  )
}

export function ChristmasGreetingBanner() {
  if (!CHRISTMAS_EDITION_ENABLED) return null

  return (
    <section className="christmas-greeting-wrap" aria-label="Christmas 2026 greeting">
      <div className="christmas-greeting-banner">
        <div className="christmas-banner-snow" aria-hidden="true" />
        <div className="christmas-greeting-copy">
          <p className="christmas-greeting-eyebrow">SEASON'S GREETINGS</p>
          <h1>Merry Christmas</h1>
          <p className="christmas-greeting-subtitle">May This Christmas Bring Joy, Peace &amp; New Possibilities.</p>
          <p className="christmas-greeting-footer">Warm Wishes from Tech in Air</p>
        </div>
      </div>
    </section>
  )
}

export function ChristmasFlyby({
  durationSeconds = CHRISTMAS_FLYBY_DURATION_SECONDS,
  onComplete,
}) {
  if (!CHRISTMAS_EDITION_ENABLED) return null

  return (
    <div className="christmas-sleigh-flyby" aria-hidden="true">
      <div
        className="christmas-sleigh-flight"
        style={{ '--christmas-flyby-duration': `${durationSeconds}s` }}
        onAnimationEnd={(event) => {
          if (
            event.target === event.currentTarget &&
            event.animationName === 'christmas-sleigh-flight'
          ) {
            onComplete?.()
          }
        }}
      >
        <div className="christmas-sleigh-trail">
          {Array.from({ length: 24 }, (_, index) => (
            <span
              key={index}
              className={
                index % 4 === 0
                  ? 'christmas-sleigh-particle christmas-sleigh-particle-star'
                  : 'christmas-sleigh-particle'
              }
              style={{
                '--particle-left': `${(index * 47 + 13) % 100}%`,
                '--particle-top': `${(index * 31 + 17) % 100}%`,
                '--particle-delay': `${-(index % 7) * 0.21}s`,
              }}
            />
          ))}
        </div>
        <img
          src="/Images/Animated%20Santa%20Sleigh%20Gallop.gif"
          alt=""
          className="christmas-sleigh-art"
          draggable="false"
        />
      </div>
    </div>
  )
}

export function ChristmasStoreAccent() {
  if (!CHRISTMAS_EDITION_ENABLED) return null

  return (
    <div className="christmas-store-accent" aria-label="Season's greetings">
      <span className="christmas-store-sparkle" aria-hidden="true"><Sparkles size={14} /></span>
      <span>Season's Greetings</span>
      <span className="christmas-store-bell" aria-hidden="true"><Bell size={13} /></span>
    </div>
  )
}

export default function ChristmasEdition({ suppressParticles = false }) {
  if (!CHRISTMAS_EDITION_ENABLED) return null

  return (
    <>
      <ChristmasNavLights />
      {!suppressParticles && <ChristmasSnowfall />}
      {!suppressParticles && <ChristmasGlobalSparkles />}
    </>
  )
}

function ChristmasGlobalSparkles() {
  return (
    <div className="christmas-global-sparkles" aria-hidden="true">
      {Array.from({ length: 11 }, (_, index) => (
        <span
          key={index}
          style={{
            '--sparkle-left': `${(index * 37 + 13) % 100}%`,
            '--sparkle-top': `${12 + (index * 29) % 78}%`,
            '--sparkle-delay': `${index * -1.7}s`,
          }}
        />
      ))}
    </div>
  )
}
