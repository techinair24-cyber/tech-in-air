import { useEffect, useState } from 'react'
import { Heart } from 'lucide-react'

export default function WishlistHeartBurst() {
  const [burst, setBurst] = useState(null)

  useEffect(() => {
    function handleWishlistBurst(event) {
      if (!event.detail) return
      setBurst({ id: Date.now(), label: event.detail.label || 'Added to Wishlist' })
      window.clearTimeout(handleWishlistBurst.timeoutId)
      handleWishlistBurst.timeoutId = window.setTimeout(() => setBurst(null), 1200)
    }

    window.addEventListener('tech-in-air:wishlist-heart', handleWishlistBurst)
    return () => {
      window.removeEventListener('tech-in-air:wishlist-heart', handleWishlistBurst)
      window.clearTimeout(handleWishlistBurst.timeoutId)
    }
  }, [])

  if (!burst) return null

  return (
    <div className="wishlist-heart-burst" aria-live="polite" role="status">
      <Heart className="wishlist-heart-main" size={112} fill="currentColor" aria-hidden="true" />
      {Array.from({ length: 10 }, (_, index) => (
        <Heart
          key={index}
          className="wishlist-heart-particle"
          style={{ '--particle-index': index }}
          size={18 + (index % 3) * 6}
          fill="currentColor"
          aria-hidden="true"
        />
      ))}
      <span className="wishlist-heart-confirmation">{burst.label}</span>
    </div>
  )
}
