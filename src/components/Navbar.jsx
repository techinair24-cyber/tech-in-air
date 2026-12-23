import React, { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ChevronDown,
  Menu,
  X,
  ShoppingCart,
  Heart,
  Package,
  User,
  LogOut
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import ThemeToggle from './ThemeToggle'
import { businessServices } from '../data/businessSolutions'
import { getPublicMediaUrl, usePublishedPage, usePublishedServices } from '../lib/publicContent'
import { getSafeInternalPath, getSiteSettings } from '../lib/pageContent.mjs'
import { useStore } from '../context/StoreContext'
import { useAuth } from '../context/AuthContext'

const publicNavigationPaths = new Set([
  '/',
  '/about',
  '/services',
  '/business-solutions',
  '/projects',
  '/products',
  '/store',
  '/reviews',
  '/contact',
])

const shortServiceTitles = {
  'business-website': 'Business Websites',
  'portfolio-website': 'Portfolio Websites',
  ecommerce: 'E-commerce Solutions',
  'android-development': 'Android App Development',
  'business-automation': 'Business Automation',
  'website-maintenance': 'Website Maintenance',
}

function StoreActions({ onNavigate }) {
  const { cartCount, wishlistCount } = useStore()
  const location = useLocation()

  const actions = [
    {
      href: '/store/wishlist',
      label: 'Wishlist',
      count: wishlistCount,
      Icon: Heart,
      badgeClass: 'bg-red-500'
    },
    {
      href: '/store/cart',
      label: 'Shopping Cart',
      count: cartCount,
      Icon: ShoppingCart,
      badgeClass: 'bg-blue-600'
    },
    {
      href: '/store/orders',
      label: 'Track Orders',
      Icon: Package
    }
  ]

  return (
    <div className="flex shrink-0 items-center gap-1">

      {actions.map((action) => {
        const Icon = action.Icon
        const active = location.pathname === action.href

        return (
          <Link
            key={action.href}
            to={action.href}
            title={action.label}
            aria-label={typeof action.count === 'number'
              ? `${action.label}, ${action.count} items`
              : action.label}
            aria-current={active ? 'page' : undefined}
            onClick={onNavigate}
            className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-xl transition-colors sm:h-10 sm:w-10 ${
              active
                ? 'bg-blue-500/10 text-blue-500'
                : 'text-[var(--foreground)] hover:bg-blue-500/10 hover:text-blue-500'
            }`}
          >
            <Icon
              size={21}
              strokeWidth={1.8}
              fill={
                active && action.href === '/store/wishlist'
                  ? 'currentColor'
                  : 'none'
              }
            />

            {typeof action.count === 'number' && action.count > 0 && (
              <span
                className={`absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ${action.badgeClass}`}
              >
                {action.count > 99 ? '99+' : action.count}
              </span>
            )}

          </Link>
        )
      })}

    </div>
  )
}

export default function Navbar() {
  const { isCustomer, loading, signOut } = useAuth()
  const { content } = usePublishedPage('home')
  const { data: publishedServices } = usePublishedServices('business-solutions')
  const siteSettings = getSiteSettings(content)
  const brand = siteSettings.brand && typeof siteSettings.brand === 'object' ? siteSettings.brand : {}
  const serviceList = publishedServices === null ? businessServices : publishedServices
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [solutionsOpen, setSolutionsOpen] = useState(false)
  const [mobileSolutionsOpen, setMobileSolutionsOpen] = useState(false)
  const [logoutError, setLogoutError] = useState('')
  const location = useLocation()
  const navigate = useNavigate()

  async function handleSignOut() {
    setLogoutError('')
    try {
      const error = await signOut()
      if (error) {
        setLogoutError('Logout failed. Please try again.')
        return
      }
    } catch {
      setLogoutError('Logout failed. Please try again.')
      return
    }
    setOpen(false)
    navigate('/login', { replace: true })
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20)
    onScroll()
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const defaultLinks = [
    { label: 'Home', href: '/' },
    { label: 'About', href: '/about' },
    {
      label: 'Solutions',
      href: '/business-solutions',
      dropdown: true
    },
    { label: 'Projects', href: '/projects' },
    { label: 'Our Products', href: '/products' },
    { label: 'Store', href: '/store' },
    { label: 'Reviews', href: '/reviews' },
    { label: 'Contact', href: '/contact' },
  ]
  const configuredLinks = Array.isArray(siteSettings.navigation)
    ? siteSettings.navigation.map((item) => ({
      label: typeof item?.label === 'string' ? item.label.trim() : '',
      href: getSafeInternalPath(item?.href, publicNavigationPaths),
      dropdown: item?.href === '/business-solutions',
    })).filter((item) => item.label && item.href)
    : []
  const baseLinks = configuredLinks.length
    ? configuredLinks
    : defaultLinks

  const orderedHrefs = [
    '/',
    '/about',
    '/business-solutions',
    '/projects',
    '/products',
    '/store',
    '/reviews',
    '/contact',
  ]
  const orderedLabels = new Map(defaultLinks.map((link) => [link.href, link]))
  const extraLinks = baseLinks.filter((link) => !orderedHrefs.includes(link.href))
  const links = orderedHrefs
    .map((href) => baseLinks.find((link) => link.href === href) || orderedLabels.get(href))
    .filter(Boolean)
    .concat(extraLinks)

  if (!links.some((link) => link.href === '/store')) {
    const projectsIndex = links.findIndex(
      (link) => link.href === '/projects'
    )

    const storeLink = {
      label: 'Store',
      href: '/store',
      dropdown: false
    }

    if (!links.some((link) => link.href === '/products')) {
      const projectsIndex = links.findIndex((link) => link.href === '/projects')
      const storeIndex = links.findIndex((link) => link.href === '/store')
      const productsLink = { label: 'Our Products', href: '/products', dropdown: false }
      if (storeIndex !== -1) {
        links.splice(storeIndex, 0, productsLink)
      } else if (projectsIndex !== -1) {
        links.splice(projectsIndex + 1, 0, productsLink)
      } else {
        links.push(productsLink)
      }
    }

    if (projectsIndex !== -1) {
      links.splice(projectsIndex + 1, 0, storeLink)
    } else {
      links.push(storeLink)
    }
  }

  const brandName = typeof brand.name === 'string' && brand.name.trim() ? brand.name : 'Tech in Air'
  const logo = getPublicMediaUrl(brand.logoPath || brand.logo) || '/Logo/Tech in Air Logo.png'

  const isActive = (href) => {
    if (href === '/store') {
      return (
        location.pathname === '/store' ||
        location.pathname.startsWith('/store/')
      )
    }

    if (href === '/business-solutions') {
      return (
        location.pathname === '/services' ||
        location.pathname.startsWith('/business-solutions')
      )
    }

    if (href === '/products') {
      return location.pathname === '/products' || location.pathname.startsWith('/products/')
    }

    return location.pathname === href
  }

  return (
    <header className={`fixed top-0 z-50 h-[72px] w-full transition-all duration-300 ${scrolled ? 'border-b border-[var(--border)] bg-[var(--navbar-bg)] backdrop-blur-xl' : 'bg-[var(--bg)]'}`}>
      <div className="container navbar-shell">
        <Link to="/" className="navbar-brand" aria-label={`${brandName} home`}>
          <span className="christmas-logo-wrap">
            <img src={logo} alt="" className="h-11 w-11 object-contain" />
            <span className="christmas-logo-hat" aria-hidden="true"><i /></span>
          </span>
          <span className="hidden text-[15px] font-bold tracking-[-0.02em] text-[var(--foreground)] sm:inline min-[390px]:inline">
            {brandName}
          </span>
        </Link>

        <nav className="navbar-desktop" aria-label="Primary navigation">
          <div className="navbar-primary">
          {links.map((link) => (
            link.dropdown ? (
              <div
                key={link.label}
                className="relative"
                onMouseEnter={() => setSolutionsOpen(true)}
                onMouseLeave={() => setSolutionsOpen(false)}
              >
                <Link
                  to={link.href}
                  aria-haspopup="menu"
                  aria-expanded={solutionsOpen}
                  className={`relative inline-flex items-center gap-1 py-6 text-[14px] transition-colors ${isActive(link.href) ? 'text-[var(--accent)]' : 'text-[var(--foreground)]'}`}
                  onClick={() => setSolutionsOpen(false)}
                >
                  {link.label}
                  <ChevronDown size={14} className={`transition-transform duration-200 ${solutionsOpen ? 'rotate-180' : ''}`} />
                  {isActive(link.href) && <motion.span layoutId="nav-active" className="absolute bottom-3 left-0 h-px w-full bg-[var(--accent)]" />}
                </Link>
                <AnimatePresence>
                  {solutionsOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 6 }}
                      transition={{ duration: 0.18, ease: 'easeOut' }}
                      className="solutions-mega-wrapper"
                    >
                      <div className="solutions-mega-menu">
                        <div className="solutions-mega-academic">
                          <Link
                            to="/services"
                            onClick={() => setSolutionsOpen(false)}
                            className="solutions-mega-image"
                          >
                            <img
                              src="/Projects/homepage-academic-premium.webp"
                              alt="Academic engineering solutions"
                            />
                          </Link>

                          <p className="solutions-mega-label">FOR STUDENTS</p>

                          <Link
                            to="/services"
                            onClick={() => setSolutionsOpen(false)}
                            className="solutions-mega-title"
                          >
                            Academic Solutions
                          </Link>

                          <p className="solutions-mega-description">
                            Engineering, diploma and technology projects.
                          </p>

                          <div className="solutions-mega-domains">
                            <span>AI &amp; Machine Learning</span>
                            <span>Software &amp; Web Development</span>
                            <span>IoT &amp; Embedded Systems</span>
                            <span>Android Applications</span>
                            <span>Data Science &amp; Computer Vision</span>
                          </div>

                          <Link
                            to="/services"
                            onClick={() => setSolutionsOpen(false)}
                            className="solutions-mega-link"
                          >
                            Explore Academic Solutions ↗
                          </Link>
                        </div>

                        <div className="solutions-mega-business">
                          <Link
                            to="/business-solutions"
                            onClick={() => setSolutionsOpen(false)}
                            className="solutions-mega-image"
                          >
                            <img
                              src="/Projects/homepage-business-premium.webp"
                              alt="Digital business solutions"
                            />
                          </Link>

                          <p className="solutions-mega-label">FOR BUSINESSES</p>

                          <Link
                            to="/business-solutions"
                            onClick={() => setSolutionsOpen(false)}
                            className="solutions-mega-title"
                          >
                            Business Solutions
                          </Link>

                          <p className="solutions-mega-description">
                            Professional digital services for growing businesses.
                          </p>

                          <div className="solutions-mega-services">
                            {serviceList.map((service) => (
                              <Link
                                key={service.slug}
                                to={`/business-solutions/${service.slug}`}
                                onClick={() => setSolutionsOpen(false)}
                              >
                                {service.navigationLabel ||
                                  shortServiceTitles[service.slug] ||
                                  service.title}
                                <span>↗</span>
                              </Link>
                            ))}
                          </div>

                          <Link
                            to="/business-solutions"
                            onClick={() => setSolutionsOpen(false)}
                            className="solutions-mega-link"
                          >
                            Explore Business Solutions ↗
                          </Link>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <Link
                key={link.label}
                to={link.href}
                aria-current={isActive(link.href) ? 'page' : undefined}
                className={`relative inline-flex items-center gap-1.5 whitespace-nowrap py-6 text-[14px] transition-colors ${
                  isActive(link.href)
                    ? 'text-[var(--accent)]'
                    : 'text-[var(--foreground)]'
                }`}
              >
                {link.label}
                {isActive(link.href) && (
                  <motion.span
                    layoutId="nav-active"
                    className="absolute bottom-3 left-0 h-px w-full bg-[var(--accent)]"
                  />
                )}
              </Link>
            )
          ))}
          </div>
          <div className="navbar-actions">
          <StoreActions />

          {loading ? null : isCustomer ? (
            <div className="flex shrink-0 items-center gap-1">
              <Link
                to="/account"
                title="My Account"
                aria-label="My Account"
                className="grid h-10 w-10 place-items-center rounded-xl text-[var(--foreground)] hover:bg-blue-500/10 hover:text-blue-500"
              >
                <User size={20} aria-hidden="true" />
              </Link>
              <button
                type="button"
                title="Logout"
                aria-label="Logout"
                onClick={handleSignOut}
                className="grid h-10 w-10 place-items-center rounded-xl text-[var(--foreground)] hover:bg-red-500/10 hover:text-red-500"
              >
                <LogOut size={19} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="flex shrink-0 items-center gap-2">
              <Link
                to="/login"
                title="My Account"
                aria-label="My Account"
                className="grid h-10 w-10 place-items-center rounded-xl text-[var(--foreground)] hover:bg-blue-500/10 hover:text-blue-500"
              >
                <User size={20} aria-hidden="true" />
              </Link>
              <Link to="/login" className="whitespace-nowrap text-[14px] font-semibold text-[var(--foreground)]">Login</Link>
              <Link to="/create-account" className="whitespace-nowrap rounded-xl border border-[var(--border)] px-3 py-2 text-[13px] font-semibold">Create Account</Link>
            </div>
          )}

          {logoutError && <p role="alert" className="text-xs text-red-600">{logoutError}</p>}

          <Link
            to="/contact"
            className="primary-button !min-h-10 shrink-0 whitespace-nowrap px-4 py-2 text-[14px]"
          >
            Let's Talk
          </Link>

          <ThemeToggle />
          </div>
        </nav>

        <div className="flex shrink-0 items-center gap-1 xl:hidden">
          <StoreActions
            onNavigate={() => {
              setOpen(false)
              setMobileSolutionsOpen(false)
            }}
          />

          <ThemeToggle />
          <button type="button" className="grid h-10 w-10 place-items-center rounded-full text-[var(--foreground)]" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen((current) => !current)}>
            {open ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="max-h-[calc(100dvh-72px)] overflow-y-auto border-t border-[var(--border)] bg-[var(--bg)] px-6 py-5 xl:hidden"
          >
            <div className="mx-auto flex max-w-xl flex-col gap-1">
              {links.map((link) => (
                link.dropdown ? (
                  <div key={link.label}>
                    <div className="flex items-center justify-between">
                      <Link to={link.href} onClick={() => { setOpen(false); setMobileSolutionsOpen(false) }} className={`py-3 text-[15px] ${isActive(link.href) ? 'font-semibold text-[var(--accent)]' : 'text-[var(--foreground)]'}`}>{link.label}</Link>
                      <button type="button" aria-label="Toggle Solutions menu" aria-expanded={mobileSolutionsOpen} onClick={() => setMobileSolutionsOpen((current) => !current)} className="grid h-10 w-10 place-items-center text-[var(--foreground)]">
                        <ChevronDown size={18} className={`transition-transform duration-200 ${mobileSolutionsOpen ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                    <AnimatePresence>
                      {mobileSolutionsOpen && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.18, ease: 'easeOut' }}
                          className="overflow-hidden"
                        >
                          <div className="mb-2 ml-3 grid gap-1 border-l border-[var(--border)] pl-4">
                            <Link to="/services" onClick={() => { setOpen(false); setMobileSolutionsOpen(false) }} className="py-2 text-sm font-semibold text-[var(--foreground)]">Academic Solutions</Link>
                            <Link to="/business-solutions" onClick={() => { setOpen(false); setMobileSolutionsOpen(false) }} className="py-2 text-sm font-semibold text-[var(--foreground)]">Business Solutions</Link>
                            {serviceList.map((service) => (
                              <Link key={service.slug} to={`/business-solutions/${service.slug}`} onClick={() => { setOpen(false); setMobileSolutionsOpen(false) }} className="py-2 text-sm text-[var(--muted)]">
                                {service.navigationLabel ||
                                  shortServiceTitles[service.slug] ||
                                  service.title}
                              </Link>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ) : (
                  <Link
                    key={link.label}
                    to={link.href}
                    onClick={() => {
                      setOpen(false)
                      setMobileSolutionsOpen(false)
                    }}
                    aria-current={isActive(link.href) ? 'page' : undefined}
                    className={`flex items-center gap-2 py-3 text-[15px] ${
                      isActive(link.href)
                        ? 'font-semibold text-[var(--accent)]'
                        : 'text-[var(--foreground)]'
                    }`}
                  >
                    {link.label}
                  </Link>
                )
              ))}
              {loading ? (
                <p className="py-3 text-sm text-[var(--muted)]" role="status">Checking account…</p>
              ) : isCustomer ? (
                <>
                  <Link to="/account" onClick={() => setOpen(false)} className="py-3 text-[15px] font-semibold">My Account</Link>
                  <Link to="/account/orders" onClick={() => setOpen(false)} className="py-3 text-[15px]">My Orders</Link>
                  <Link to="/account/profile" onClick={() => setOpen(false)} className="py-3 text-[15px]">My Profile</Link>
                  <button type="button" onClick={handleSignOut} className="py-3 text-left text-[15px] text-red-600">Logout</button>
                </>
              ) : (
                <>
                  <Link to="/login" onClick={() => setOpen(false)} className="py-3 text-[15px] font-semibold">My Account</Link>
                  <Link to="/login" onClick={() => setOpen(false)} className="py-3 text-[15px] font-semibold">Login</Link>
                  <Link to="/create-account" onClick={() => setOpen(false)} className="py-3 text-[15px]">Create Account</Link>
                  <Link to="/store/orders" onClick={() => setOpen(false)} className="py-3 text-[15px]">Track Order</Link>
                </>
              )}
              {logoutError && <p role="alert" className="py-2 text-sm text-red-600">{logoutError}</p>}
              <Link to="/contact" onClick={() => setOpen(false)} className="primary-button mt-3 w-full">Let's Talk</Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}
