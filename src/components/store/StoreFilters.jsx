
import { useEffect, useRef, useState } from 'react'
import {
  Search,
  SlidersHorizontal,
  ArrowDownUp,
  X,
  Check
} from 'lucide-react'

import {
  STORE_CATEGORIES,
  STORE_SORT_OPTIONS,
  PRODUCT_TYPES
} from '../../data/storeProducts'

export default function StoreFilters({
  search = '',
  category = 'all',
  type = 'all',
  sort = 'featured',
  subcategory = 'all',
  countryCode = null,
  customFilterCount = 0,
  resultCount = 0,
  onSearchChange,
  onCategoryChange,
  onTypeChange,
  onSortChange,
  onReset
}) {
  const [filterOpen, setFilterOpen] = useState(false)
  const [sortOpen, setSortOpen] = useState(false)

  const [draftCategory, setDraftCategory] = useState(category)
  const [draftType, setDraftType] = useState(type)

  const sortRef = useRef(null)
  const filterButtonRef = useRef(null)
  const closeButtonRef = useRef(null)
  const drawerRef = useRef(null)

  const activeFilterCount =
    Number(category !== 'all') +
    Number(type !== 'all') +
    Number(subcategory !== 'all') +
    Number(Boolean(countryCode)) +
    customFilterCount

  const hasActiveFilters =
    activeFilterCount > 0 ||
    search.trim() !== '' ||
    sort !== 'featured'

  useEffect(() => {
    function handleOutsideClick(event) {
      if (
        sortRef.current &&
        !sortRef.current.contains(event.target)
      ) {
        setSortOpen(false)
      }
    }

    document.addEventListener('pointerdown', handleOutsideClick)

    return () => {
      document.removeEventListener(
        'pointerdown',
        handleOutsideClick
      )
    }
  }, [])

  useEffect(() => {
    if (!filterOpen) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    closeButtonRef.current?.focus()

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setFilterOpen(false)
      }

      if (event.key === 'Tab') {
        const elements = drawerRef.current?.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex="0"]'
        )

        if (!elements?.length) return

        const first = elements[0]
        const last = elements[elements.length - 1]

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (
          !event.shiftKey &&
          document.activeElement === last
        ) {
          event.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow

      document.removeEventListener('keydown', handleKeyDown)

      filterButtonRef.current?.focus()
    }
  }, [filterOpen])

  function openFilters() {
    setDraftCategory(category)
    setDraftType(type)
    setSortOpen(false)
    setFilterOpen(true)
  }

  function applyFilters() {
    onCategoryChange(draftCategory)
    onTypeChange(draftType)
    setFilterOpen(false)
  }

  const buttonClass =
    'inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 text-sm font-semibold text-[var(--foreground)] shadow-sm transition-all duration-200 hover:border-blue-500/40 hover:bg-blue-500/5 hover:text-blue-500 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500'

  return (
    <section aria-label="Store search and filters">

      {/* Top search and controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">

        <div className="relative flex-1">

          <Search
            size={20}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--muted)]"
          />

          <input
            type="search"
            aria-label="Search products"
            placeholder="Search products and services..."
            value={search}
            onChange={(event) =>
              onSearchChange(event.target.value)
            }
            className="h-12 w-full appearance-none rounded-xl border border-[var(--border)] bg-[var(--card)] pl-12 pr-12 text-sm text-[var(--foreground)] shadow-sm outline-none transition placeholder:text-[var(--muted)] focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/15"
          />

          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => onSearchChange('')}
              className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-[var(--muted)] transition-colors hover:bg-blue-500/10 hover:text-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
            >
              <X size={18} />
            </button>
          )}

        </div>

        <div className="flex gap-3">

          {/* Sort button */}
          <div
            ref={sortRef}
            className="relative flex-1 sm:flex-none"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setSortOpen(false)
              }
            }}
          >

            <button
              type="button"
              aria-expanded={sortOpen}
              onClick={() => setSortOpen(!sortOpen)}
              className={`${buttonClass} w-full ${sortOpen || sort !== 'featured' ? 'border-blue-500/40 bg-blue-500/5 text-blue-500' : ''}`}
            >
              <ArrowDownUp size={17} />
              Sort
            </button>

            {sortOpen && (
              <div className="absolute right-0 top-full z-[60] mt-2 w-56 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] p-2 shadow-xl">

                <p className="px-3 py-2 text-xs font-semibold text-[var(--muted)]">
                  SORT BY
                </p>

                {STORE_SORT_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      onSortChange(option.value)
                      setSortOpen(false)
                    }}
                    className={`flex min-h-11 w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm transition-colors ${
                      sort === option.value
                        ? 'bg-blue-500/10 font-semibold text-blue-500'
                        : 'text-[var(--foreground)] hover:bg-blue-500/5'
                    }`}
                  >
                    {option.label}

                    {sort === option.value && (
                      <Check size={16} />
                    )}
                  </button>
                ))}

              </div>
            )}

          </div>

          {/* Filter button */}
          <button
            ref={filterButtonRef}
            type="button"
            aria-expanded={filterOpen}
            aria-pressed={activeFilterCount > 0}
            onClick={openFilters}
            className={`${buttonClass} flex-1 sm:flex-none ${activeFilterCount > 0 ? 'border-blue-500/40 bg-blue-500/5 text-blue-500' : ''}`}
          >
            <SlidersHorizontal size={17} />

            Filter

            {activeFilterCount > 0 && (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-[10px] text-white">
                {activeFilterCount}
              </span>
            )}
          </button>

        </div>
      </div>

      {/* Results count */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">

        <p
          aria-live="polite"
          className="text-sm text-[var(--muted)]"
        >
          Showing{' '}

          <span className="font-semibold text-[var(--foreground)]">
            {resultCount}
          </span>

          {' '}
          {resultCount === 1 ? 'product' : 'products'}
        </p>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="text-xs font-semibold text-blue-500 hover:underline"
          >
            Clear all filters
          </button>
        )}

      </div>

      {/* Right-side filter drawer */}
      {filterOpen && (
        <div className="fixed inset-0 z-[100]">

          {/* Background overlay */}
          <div
            aria-hidden="true"
            onClick={() => setFilterOpen(false)}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />

          <aside
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="store-filter-title"
            className="absolute inset-y-0 right-0 flex w-full min-h-0 max-w-sm flex-col border-l border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] shadow-2xl"
          >

            {/* Drawer header */}
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] p-5">

              <div>
                <h2
                  id="store-filter-title"
                  className="text-xl font-bold"
                >
                  Filters
                </h2>

                <p className="mt-1 text-xs text-[var(--muted)]">
                  Find exactly what you need.
                </p>
              </div>

              <button
                ref={closeButtonRef}
                type="button"
                aria-label="Close filters"
                onClick={() => setFilterOpen(false)}
                className="rounded-xl p-2 text-[var(--muted)] transition-colors hover:bg-blue-500/10 hover:text-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
              >
                <X size={22} />
              </button>

            </div>

            {/* Scrollable filter content */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">

              <fieldset>

                <legend className="mb-4 font-semibold">
                  Categories
                </legend>

                <div className="space-y-2">

                  {[
                    { id: 'all', name: 'All Categories' },
                    ...STORE_CATEGORIES
                  ].map((item) => (
                    <label
                      key={item.id}
                      className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors focus-within:ring-2 focus-within:ring-blue-500/15 ${
                        draftCategory === item.id
                          ? 'border-blue-500/50 bg-blue-500/10 font-medium text-blue-500'
                          : 'border-[var(--border)] text-[var(--foreground)] hover:border-blue-500/35 hover:bg-[var(--surface)]'
                      }`}
                    >

                      <input
                        type="radio"
                        name="store-category"
                        checked={draftCategory === item.id}
                        onChange={() =>
                          setDraftCategory(item.id)
                        }
                        className="h-4 w-4 shrink-0 accent-blue-600"
                      />

                      {item.name}

                    </label>
                  ))}

                </div>

              </fieldset>

              <div className="my-6 border-t border-[var(--border)]" />

              <fieldset>

                <legend className="mb-4 font-semibold">
                  Product Type
                </legend>

                <div className="space-y-2">

                  {[
                    {
                      id: 'all',
                      name: 'All Products & Services'
                    },
                    {
                      id: PRODUCT_TYPES.DIGITAL,
                      name: 'Digital Downloads'
                    },
                    {
                      id: PRODUCT_TYPES.CUSTOM,
                      name: 'Custom Services'
                    }
                  ].map((item) => (
                    <label
                      key={item.id}
                      className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors focus-within:ring-2 focus-within:ring-blue-500/15 ${
                        draftType === item.id
                          ? 'border-blue-500/50 bg-blue-500/10 font-medium text-blue-500'
                          : 'border-[var(--border)] text-[var(--foreground)] hover:border-blue-500/35 hover:bg-[var(--surface)]'
                      }`}
                    >

                      <input
                        type="radio"
                        name="store-product-type"
                        checked={draftType === item.id}
                        onChange={() => setDraftType(item.id)}
                        className="h-4 w-4 shrink-0 accent-blue-600"
                      />

                      {item.name}

                    </label>
                  ))}

                </div>

              </fieldset>

            </div>

            {/* Fixed drawer footer */}
            <div className="grid shrink-0 grid-cols-2 gap-3 border-t border-[var(--border)] bg-[var(--surface)] p-5">

              <button
                type="button"
                onClick={() => {
                  setDraftCategory('all')
                  setDraftType('all')
                }}
                className="h-12 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 text-sm font-semibold text-[var(--foreground)] transition-colors hover:border-blue-500/40 hover:bg-blue-500/5 hover:text-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
              >
                Reset
              </button>

              <button
                type="button"
                onClick={applyFilters}
                className="h-12 rounded-xl bg-[var(--primary-button-bg)] px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
              >
                Apply Filters
              </button>

            </div>

          </aside>
        </div>
      )}

    </section>
  )
}
