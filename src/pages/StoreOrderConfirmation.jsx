import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Mail,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  ShoppingBag
} from 'lucide-react'

import { useStore } from '../context/StoreContext'
import {
  INVITATION_DIGITAL_NOTICE,
  INVITATION_LANGUAGES,
  INVITATION_STYLES
} from '../data/digitalInvitations'
import { formatStorePaise } from '../lib/storePricing'
import { getStoreEntryKey } from '../lib/storeCartEntries'
import DeliveredInvitationFiles from '../components/store/DeliveredInvitationFiles.jsx'
import { loadStoreInvitationDeliverables } from '../lib/storeInvitationDeliverables.mjs'
import {
  buildStoreOrderTimeline,
  getStoreOrderStatusLabel,
  getStorePaymentStatusLabel
} from '../lib/storeOrderTracking.mjs'
import {
  getStoreOrderAccessToken,
  invokeStoreFunction
} from '../lib/storeCheckoutApi'

const nestedConfigurationKeys = [
  'careerServiceType',
  'experienceBandId',
  'linkedinServiceOption',
  'serviceId',
  'sourceCountryCode',
  'targetCountryCode',
  'targetRole',
  'deliverySpeed',
  'additionalJobRole',
  'additionalCountryCode'
]

function cartEntryFromOrderItem(item) {
  const configuration = item.configuration || {}
  const nestedConfiguration = item.categoryId === 'invitations'
    ? configuration
    : Object.fromEntries(
        nestedConfigurationKeys
          .filter((key) => configuration[key] !== undefined)
          .map((key) => [key, configuration[key]])
      )

  return {
    productSlug: item.productSlug,
    packageId: configuration.packageId,
    countryCode: configuration.countryCode,
    resumeTypeId: configuration.resumeTypeId || null,
    sectorId: configuration.sectorId || null,
    industryId: configuration.industryId || null,
    jobRoleId: configuration.jobRoleId || null,
    otherJobRole: configuration.otherJobRole || null,
    experienceLevelId: configuration.experienceLevelId || null,
    addOnIds: Array.isArray(item.selectedAddons)
      ? item.selectedAddons.map((addon) =>
          typeof addon === 'string' ? addon : addon?.id
        ).filter(Boolean)
      : [],
    pricingConfigId: configuration.pricingConfigId || null,
    configuration: nestedConfiguration,
    quantity: item.quantity
  }
}

function normalizedInvitationConfiguration(configuration = {}) {
  return Object.fromEntries(
    Object.keys(configuration)
      .filter((key) => !['packageId', 'packageName', 'photoCount', 'pricingConfigId'].includes(key))
      .filter((key) => configuration[key] !== '' && configuration[key] !== null && configuration[key] !== undefined)
      .sort()
      .map((key) => [
        key,
        Array.isArray(configuration[key])
          ? [...configuration[key]].sort()
          : configuration[key]
      ])
  )
}

function matchesPurchasedCartEntry(entry, item) {
  if (item.categoryId !== 'invitations') {
    return getStoreEntryKey(entry) === getStoreEntryKey(cartEntryFromOrderItem(item))
  }
  const configuration = item.configuration || {}
  return entry.productSlug === item.productSlug &&
    entry.packageId === configuration.packageId &&
    JSON.stringify(normalizedInvitationConfiguration(entry.configuration)) ===
      JSON.stringify(normalizedInvitationConfiguration(configuration))
}

function paymentLabel(status) {
  if (status === 'paid') return 'Payment successful'
  if (status === 'free') return 'No payment due'
  if (status === 'failed') return 'Payment failed'
  if (status === 'authorized') return 'Payment verification in progress'
  if (status === 'pending') return 'Payment confirmation pending'
  return getStorePaymentStatusLabel(status)
}

function formatOrderTimestamp(value) {
  if (typeof value !== 'string' || !value.trim()) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(date)
}

export default function StoreOrderConfirmation() {
  const { orderNumber = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { cart, removeFromCart } = useStore()
  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')
  const [invitationFiles, setInvitationFiles] = useState([])
  const [invitationFilesLoading, setInvitationFilesLoading] = useState(false)
  const [invitationFilesError, setInvitationFilesError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const removedItems = useRef(new Set())

  const loadOrder = useCallback(async () => {
    const accessToken = getStoreOrderAccessToken(orderNumber)
    if (!accessToken) {
      setErrorMessage('Secure order access is unavailable in this browser session. Contact support using your order reference.')
      setLoading(false)
      return null
    }

    let response
    try {
      response = await invokeStoreFunction('store-order-status', {
        body: { orderNumber },
        headers: { 'X-Store-Order-Token': accessToken }
      })
    } catch {
      setErrorMessage('The order status could not be retrieved securely. Please retry or contact support.')
      setLoading(false)
      return null
    }
    const { data, error } = response
    if (error || !data || data.orderNumber !== orderNumber) {
      setErrorMessage('The order status could not be retrieved securely. Please retry or contact support.')
      setLoading(false)
      return null
    }

    setOrder(data)
    setErrorMessage('')
    setLoading(false)
    if (['delivered', 'completed'].includes(data.orderStatus)
      && data.items?.some((item) => item.categoryId === 'invitations')) {
      setInvitationFilesLoading(true)
      setInvitationFilesError('')
      try {
        setInvitationFiles(await loadStoreInvitationDeliverables(orderNumber, accessToken))
      } catch (fileError) {
        setInvitationFiles([])
        setInvitationFilesError(fileError instanceof Error
          ? fileError.message
          : 'Delivered invitation files could not be loaded securely.')
      } finally {
        setInvitationFilesLoading(false)
      }
    } else {
      setInvitationFiles([])
      setInvitationFilesError('')
      setInvitationFilesLoading(false)
    }
    return data
  }, [orderNumber])

  useEffect(() => {
    let active = true
    let timerId
    let attempts = 0

    async function refreshOrder() {
      const current = await loadOrder()
      if (!active || !current) return
      const pending = ['pending', 'authorized'].includes(current.paymentStatus)
      if (pending && attempts < 4) {
        attempts += 1
        timerId = window.setTimeout(refreshOrder, 3000)
      }
    }

    setLoading(true)
    refreshOrder()
    return () => {
      active = false
      if (timerId) window.clearTimeout(timerId)
    }
  }, [loadOrder, refreshKey])

  useEffect(() => {
    if (!['paid', 'free'].includes(order?.paymentStatus) || !Array.isArray(order.items)) return

    for (const item of order.items) {
      const target = cartEntryFromOrderItem(item)
      const key = item.categoryId === 'invitations'
        ? JSON.stringify([
            item.productSlug,
            item.configuration?.packageId,
            normalizedInvitationConfiguration(item.configuration)
          ])
        : getStoreEntryKey(target)
      if (removedItems.current.has(key)) continue
      const matchingEntry = cart.find((entry) => matchesPurchasedCartEntry(entry, item))
      if (matchingEntry) {
        removeFromCart(matchingEntry)
      }
      removedItems.current.add(key)
    }
  }, [cart, order, removeFromCart])

  const isPaid = order?.paymentStatus === 'paid'
  const isFree = order?.paymentStatus === 'free'
  const isFailed = order?.paymentStatus === 'failed'
  const isFullyRefunded = order?.paymentStatus === 'refunded'
  const isPartiallyRefunded = order?.paymentStatus === 'partially_refunded'
  const isRefunded = isFullyRefunded || isPartiallyRefunded
  const hasInvitationItems = order?.items?.some(
    (item) => item.categoryId === 'invitations'
  )
  const hasDigitalItems = order?.items?.some(
    (item) => item.categoryId === 'invitations' || item.categoryId === 'gaming'
  )
  const isOrderCancelled = order?.orderStatus === 'cancelled'
  const isReconciliationRequired = order?.paymentReconciliationRequired === true
  const trackingResponseReady = typeof order?.paymentReconciliationRequired === 'boolean' &&
    Array.isArray(order?.statusEvents)
  const orderTimeline = buildStoreOrderTimeline(order)
  const isPending = order &&
    !isPaid &&
    !isFree &&
    !isFailed &&
    !isRefunded
  const canShowTimeline = trackingResponseReady &&
    !isReconciliationRequired &&
    !isFullyRefunded &&
    !isOrderCancelled &&
    !isFailed &&
    !isPending
  const outcomeHint = location.state?.outcomeHint
  const isCancelled = Boolean(isPending && outcomeHint === 'cancelled')
  const paymentWasCaptured = ['paid', 'partially_refunded', 'refunded'].includes(order?.paymentStatus)
  const paymentReference = paymentWasCaptured &&
    typeof order.paymentReference === 'string' &&
    /^pay_[A-Za-z0-9]+$/.test(order.paymentReference)
      ? order.paymentReference
      : null
  const cancelledEventAt = Array.isArray(order?.statusEvents)
    ? order.statusEvents.find((event) => event?.status === 'cancelled')?.createdAt
    : null
  const displayedOrderStatus = isFullyRefunded
    ? 'Fulfilment stopped after full refund'
    : isReconciliationRequired
      ? 'Fulfilment paused for payment reconciliation'
      : getStoreOrderStatusLabel(order?.orderStatus)
  const statusTone = isOrderCancelled || isReconciliationRequired || isRefunded
    ? 'amber'
    : isPaid || isFree
      ? 'emerald'
      : isPending
        ? 'blue'
        : isFailed
          ? 'rose'
          : 'amber'
  const checkoutDraft = location.state?.checkoutDraft
  const checkoutReturnState = checkoutDraft ? { checkoutDraft } : {}

  function returnToCheckout() {
    navigate('/store/checkout', { state: checkoutReturnState })
  }

  const toneClasses = {
    emerald: {
      header: 'bg-emerald-500/10',
      icon: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
      badge: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
    },
    blue: {
      header: 'bg-blue-500/10',
      icon: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
      badge: 'bg-blue-500/10 text-blue-800 dark:text-blue-200'
    },
    rose: {
      header: 'bg-rose-500/10',
      icon: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
      badge: 'bg-rose-500/10 text-rose-800 dark:text-rose-200'
    },
    amber: {
      header: 'bg-amber-500/10',
      icon: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
      badge: 'bg-amber-500/10 text-amber-800 dark:text-amber-200'
    }
  }[statusTone]
  const statusHeading = loading && !order
    ? 'Checking your order'
    : isOrderCancelled
      ? 'Order cancelled'
      : isReconciliationRequired
        ? 'Payment reconciliation required'
        : isFullyRefunded
          ? 'Payment refunded'
          : isPartiallyRefunded
            ? 'Payment partially refunded'
            : isCancelled
      ? 'Payment window closed'
      : order
        ? isPaid || isFree
          ? 'Order confirmed'
          : paymentLabel(order.paymentStatus)
        : 'Order status unavailable'
  const statusMessage = isOrderCancelled
    ? 'This order is cancelled. Fulfilment progress is not shown for cancelled orders.'
    : isReconciliationRequired
      ? 'The secure order status requires payment reconciliation. Fulfilment is paused while this is reviewed; do not make another payment.'
      : isFullyRefunded
        ? 'The secure order status confirms a full refund. Fulfilment progress is not shown for fully refunded orders.'
        : isPartiallyRefunded
          ? 'A partial refund has been recorded. The current service status is shown separately; partial refunds do not automatically mean the service was cancelled.'
          : isFree
            ? 'Your order was confirmed with a promotional coupon. No payment transaction or payment receipt was created.'
            : isPaid
              ? 'Your payment was confirmed as captured by the secure backend. Your digital service order is confirmed.'
              : isFailed
                ? 'The secure backend confirms this payment did not complete. If money was deducted, contact support before trying again.'
                : isCancelled
                  ? `You closed the payment window. The secure status is ${paymentLabel(order.paymentStatus).toLowerCase()}; closing the window did not mark it as failed.`
                  : isPending && outcomeHint === 'failed'
                    ? 'The payment window reported a failure, but the secure backend has not confirmed a final result. Do not pay again while verification is pending.'
                    : isPending
                      ? 'We are checking payment directly with the payment provider. Do not pay again if money has already been deducted.'
                      : 'This page never treats a URL or browser callback as proof of payment.'
  const StatusIcon = (isPaid || isFree) && !isOrderCancelled && !isReconciliationRequired && !isRefunded
    ? CheckCircle2
    : isFailed
      ? AlertCircle
      : isPending || (loading && !order)
        ? Clock3
        : AlertCircle
  const supportLinkClass = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-sm font-semibold transition hover:border-blue-500/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500'
  const primaryLinkClass = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/15 transition hover:-translate-y-0.5 hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500'

  return (
    <div className="mx-auto max-w-5xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">
      <div className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--card)] shadow-xl shadow-slate-900/5">
        <header className={`p-6 sm:p-9 ${toneClasses.header}`}>
          <div className="flex items-start gap-4 sm:gap-5">
            <div className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl sm:h-16 sm:w-16 ${toneClasses.icon}`}>
              <StatusIcon size={30} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-500">Tech in Air Store</p>
              <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{statusHeading}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">{statusMessage}</p>
            </div>
          </div>
        </header>

        <div className="space-y-7 p-5 sm:p-8 lg:p-9">
          {errorMessage && (
            <div role="alert" className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
              <AlertCircle size={19} className="mt-0.5 shrink-0" aria-hidden="true" />
              <p>{errorMessage}</p>
            </div>
          )}

          {!order && loading && (
            <div role="status" aria-live="polite" className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-sm text-[var(--muted)]">
              Securely retrieving the latest order status…
            </div>
          )}

          {order && (
            <>
              <section id="order-details" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-xs text-[var(--muted)]">Order number</p>
                  <p className="mt-2 break-all font-mono text-sm font-bold">{order.orderNumber}</p>
                </div>
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-xs text-[var(--muted)]">Order created</p>
                  <p className="mt-2 text-sm font-semibold">
                    {formatOrderTimestamp(order.createdAt) || 'Date unavailable'}
                  </p>
                </div>
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-xs text-[var(--muted)]">
                    {trackingResponseReady ? 'Current order status' : 'Latest recorded order status'}
                  </p>
                  <p className="mt-2 text-sm font-semibold">
                    {displayedOrderStatus}
                  </p>
                  {(isFullyRefunded || isReconciliationRequired) && (
                    <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
                      Last recorded order status: {getStoreOrderStatusLabel(order.orderStatus)}
                    </p>
                  )}
                </div>
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                  <p className="text-xs text-[var(--muted)]">Order payment status</p>
                  <p className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-bold capitalize ${toneClasses.badge}`}>
                    {getStorePaymentStatusLabel(order.paymentStatus)}
                  </p>
                </div>
                {paymentWasCaptured ? (
                  <>
                    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                      <p className="text-xs text-[var(--muted)]">
                        {isPaid ? 'Verified amount paid' : 'Original verified amount'}
                      </p>
                      <p className="mt-2 text-lg font-bold">{formatStorePaise(order.totalPaise)}</p>
                      {!isPaid && (
                        <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
                          Refund totals are recorded separately from the original captured amount.
                        </p>
                      )}
                    </div>
                    <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                      <p className="text-xs text-[var(--muted)]">Verified payment reference</p>
                      <p className="mt-2 break-all font-mono text-sm font-bold">
                        {paymentReference || 'Not available'}
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
                    <p className="text-xs text-[var(--muted)]">{isFree ? 'Amount paid' : 'Order total'}</p>
                    <p className="mt-2 text-lg font-bold">{formatStorePaise(order.totalPaise)}</p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {isFree
                        ? 'The full eligible order value was covered by the promotional coupon.'
                        : 'This amount is not confirmed as paid.'}
                    </p>
                  </div>
                )}
              </section>

              <section
                id="order-tracking"
                aria-labelledby="order-tracking-title"
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h2 id="order-tracking-title" className="text-lg font-bold">Order progress</h2>
                    <p className="mt-1 text-sm text-[var(--muted)]">
                      Only status changes and dates recorded by the order system are shown.
                    </p>
                  </div>
                  <span className="inline-flex w-fit rounded-full bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-800 dark:text-blue-200">
                    {displayedOrderStatus}
                  </span>
                </div>

                {isReconciliationRequired && (
                  <div role="status" className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm leading-6 text-amber-900 dark:text-amber-100">
                    Payment reconciliation is required. Fulfilment progress is paused until the payment record is reconciled.
                  </div>
                )}

                {isFullyRefunded && (
                  <div role="status" className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm leading-6 text-amber-900 dark:text-amber-100">
                    This order is fully refunded. Fulfilment progress is not displayed.
                  </div>
                )}

                {isPartiallyRefunded && (
                  <div role="status" className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm leading-6 text-amber-900 dark:text-amber-100">
                    A partial refund is recorded. Any progress below reflects only the current order status and recorded status events.
                  </div>
                )}

                {isOrderCancelled && (
                  <div role="status" className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm leading-6 text-amber-900 dark:text-amber-100">
                    This order is cancelled. Earlier fulfilment milestones are not shown as active progress.
                    {formatOrderTimestamp(cancelledEventAt) && (
                      <time
                        className="mt-1 block font-medium"
                        dateTime={cancelledEventAt}
                      >
                        Recorded {formatOrderTimestamp(cancelledEventAt)}
                      </time>
                    )}
                  </div>
                )}

                {!trackingResponseReady && (
                  <div role="status" className="mt-5 rounded-xl border border-blue-500/25 bg-blue-500/10 p-4 text-sm leading-6 text-blue-900 dark:text-blue-100">
                    Detailed tracking history and the reconciliation flag are not available from the secure status response yet. Fulfilment progress cannot be confirmed until the tracking response is updated.
                  </div>
                )}

                {canShowTimeline && orderTimeline.length > 0 && (
                  <ol aria-label="Recorded order progress" className="mt-6 ml-3 space-y-0 border-l-2 border-blue-500/20 pl-6">
                    {orderTimeline.map((entry) => (
                      <li key={entry.status} className="relative pb-6 last:pb-0">
                        <span className="absolute -left-[2.05rem] top-0.5 grid h-6 w-6 place-items-center rounded-full border border-blue-500/30 bg-[var(--surface)] text-blue-600 dark:text-blue-300">
                          <CheckCircle2 size={15} aria-hidden="true" />
                        </span>
                        <h3 className="font-semibold">{entry.label}</h3>
                        {entry.createdAt ? (
                          <time className="mt-1 block text-xs text-[var(--muted)]" dateTime={entry.createdAt}>
                            {formatOrderTimestamp(entry.createdAt)}
                          </time>
                        ) : (
                          <p className="mt-1 text-xs text-[var(--muted)]">
                            Current recorded status; no event time is available.
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}

                {canShowTimeline && orderTimeline.length === 0 && (
                  <p className="mt-5 rounded-xl border border-[var(--border)] p-4 text-sm text-[var(--muted)]">
                    No fulfilment milestones have been recorded yet.
                  </p>
                )}
              </section>

              {isPending && (
                <section className="flex items-start gap-3 rounded-2xl border border-blue-500/25 bg-blue-500/10 p-4 text-sm text-blue-900 dark:text-blue-100">
                  <Clock3 size={19} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <p>
                    {isCancelled
                      ? 'The payment window is closed but confirmation is unresolved. Returning to checkout will not charge you automatically; any next attempt is still checked through the existing secure order flow. Do not continue if your account may have been charged.'
                      : 'Payment confirmation is unresolved. Do not start another payment if your account may have been charged. Use “Check Payment Status” or contact support.'}
                  </p>
                </section>
              )}

              {isFailed && (
                <section className="flex items-start gap-3 rounded-2xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-900 dark:text-rose-100">
                  <AlertCircle size={19} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <p>
                    The backend has verified that this payment attempt failed. If your bank or payment provider shows a debit, contact support with the order number before retrying.
                  </p>
                </section>
              )}

              <section>
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-500/10 text-blue-500">
                    <ShoppingBag size={19} aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="text-lg font-bold">{isPaid || isFree ? 'Purchased services' : 'Order summary'}</h2>
                    <p className="text-xs text-[var(--muted)]">Order {order.orderNumber}</p>
                  </div>
                </div>
                {Number.isSafeInteger(order.subtotalPaise) && Number.isSafeInteger(order.discountPaise) && (
                  <dl className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt>Original subtotal</dt>
                      <dd className="font-semibold">{formatStorePaise(order.subtotalPaise)}</dd>
                    </div>
                    {order.couponCode && (
                      <div className="mt-2 flex justify-between gap-4">
                        <dt>Coupon</dt>
                        <dd className="font-semibold">{order.couponCode}</dd>
                      </div>
                    )}
                    <div className="mt-2 flex justify-between gap-4">
                      <dt>Discount</dt>
                      <dd className="font-semibold">−{formatStorePaise(order.discountPaise)}</dd>
                    </div>
                    <div className="mt-2 flex justify-between gap-4 border-t border-[var(--border)] pt-3 font-bold">
                      <dt>Final payable</dt>
                      <dd>{formatStorePaise(order.totalPaise)}</dd>
                    </div>
                  </dl>
                )}
                <div className="mt-4 space-y-3">
                  {hasInvitationItems && (
                    <p className="rounded-xl border border-blue-500/25 bg-blue-500/[0.06] p-4 text-xs leading-5 text-[var(--muted)]">
                      {INVITATION_DIGITAL_NOTICE}
                    </p>
                  )}
                  {(order.items || []).map((item, index) => {
                    const canReview = ['delivered', 'completed'].includes(order.orderStatus)
                      && ['paid', 'free'].includes(order.paymentStatus)
                      && item.productId
                    return (
                    <article key={`${item.productId}-${index}`} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-semibold">{item.productName}</h3>
                          <p className="mt-1 text-sm text-[var(--muted)]">
                            {item.configuration?.packageName || 'Selected service'}
                            {item.configuration?.countryCode
                              ? ` · ${item.configuration.countryCode}`
                              : ''}
                          </p>
                        </div>
                        <p className="shrink-0 font-bold">{formatStorePaise(item.totalPricePaise)}</p>
                      </div>
                      <ul className="mt-3 space-y-1.5 text-xs leading-5 text-[var(--muted)]">
                        {item.configuration?.resumeTypeId && (
                          <li>Resume type: {item.configuration.resumeTypeId}</li>
                        )}
                        {item.configuration?.experienceLevelId && (
                          <li>Experience: {item.configuration.experienceLevelId}</li>
                        )}
                        {item.configuration?.targetRole && (
                          <li>Target role: {item.configuration.targetRole}</li>
                        )}
                        {item.selectedAddons?.length > 0 && (
                          <li>
                            Add-ons: {item.selectedAddons.map((addon) =>
                              typeof addon === 'string' ? addon : addon.label
                            ).join(', ')}
                          </li>
                        )}
                        {item.configuration?.deliverySpeed && (
                          <li>Delivery speed: {item.configuration.deliverySpeed}</li>
                        )}
                        {item.categoryId === 'invitations' && (
                          <>
                            <li>
                              Design: {INVITATION_STYLES.find(
                                (style) => style.id === item.configuration?.designId
                              )?.name || 'To be confirmed'}
                            </li>
                            <li>Event: {item.configuration?.eventTitle || '—'}</li>
                            <li>Host: {item.configuration?.hostName || '—'}</li>
                            <li>Event date: {item.configuration?.eventDate || '—'}</li>
                            <li>
                              Languages: {(item.configuration?.languages || [])
                                .map((id) => INVITATION_LANGUAGES.find((language) => language.id === id)?.name || id)
                                .join(', ') || 'English'}
                            </li>
                            <li>Customer photos: {item.configuration?.photoUploadIds?.length || 0}</li>
                          </>
                        )}
                        {item.pricingBreakdown?.deliveryEstimate && (
                          <li className="font-medium text-[var(--foreground)]">
                            Estimated delivery: {item.pricingBreakdown.deliveryEstimate}
                          </li>
                        )}
                      </ul>
                      {canReview && (
                        item.reviewed
                          ? <p className="mt-4 text-xs font-semibold text-emerald-700 dark:text-emerald-300">Already reviewed</p>
                          : <Link
                              className="mt-4 inline-flex rounded-lg border border-blue-500/40 px-3 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-500/10 dark:text-blue-300"
                              to={`/reviews?orderNumber=${encodeURIComponent(order.orderNumber)}&productId=${encodeURIComponent(item.productId)}#write-review`}
                            >
                              Write a Review
                            </Link>
                      )}
                    </article>
                    )
                  })}
                </div>
                <DeliveredInvitationFiles
                  files={invitationFiles}
                  loading={invitationFilesLoading}
                  error={invitationFilesError}
                  hasInvitationItems={hasDigitalItems}
                />
              </section>

              <section className="grid gap-3">
                <div className="rounded-2xl border border-[var(--border)] p-4">
                  <p className="text-xs text-[var(--muted)]">Delivery preference</p>
                  <p className="mt-2 font-semibold">
                    {order.deliveryMethod === 'both'
                      ? 'WhatsApp and Email'
                      : order.deliveryMethod === 'whatsapp'
                        ? 'WhatsApp'
                        : 'Email'}
                  </p>
                  <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
                    We will contact you using your selected digital delivery preference.
                  </p>
                </div>
              </section>

              {(isPaid || isFree) && trackingResponseReady && !isOrderCancelled && !isReconciliationRequired && (
                <section className="rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-5">
                  <h2 className="font-bold">What happens next</h2>
                  <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-[var(--muted)]">
                    <li>Tech in Air will contact you using your selected delivery preference.</li>
                    <li>The service team will confirm the delivery timeline and secure requirements-submission method.</li>
                    <li>Do not send passwords, OTPs, or confidential documents through checkout.</li>
                  </ul>
                </section>
              )}
            </>
          )}

          <section aria-label="Order actions" className="flex flex-col gap-3 border-t border-[var(--border)] pt-6 sm:flex-row sm:flex-wrap sm:items-center">
            {order && !isPending && (
              <button
                type="button"
                onClick={() => setRefreshKey((value) => value + 1)}
                disabled={loading}
                className={`${supportLinkClass} disabled:cursor-wait disabled:opacity-60`}
              >
                <RefreshCw size={16} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
                {loading ? 'Refreshing status…' : 'Refresh Status'}
              </button>
            )}

            {(isPaid || isFree) && (
              <>
                <Link
                  to={`/store/order/${encodeURIComponent(orderNumber)}#order-tracking`}
                  className={primaryLinkClass}
                >
                  Track Order <ArrowRight size={17} aria-hidden="true" />
                </Link>
                <Link to="/store" className={supportLinkClass}>
                  Continue Shopping <ShoppingBag size={17} aria-hidden="true" />
                </Link>
                <a href="mailto:tech.in.air24@gmail.com" className={supportLinkClass}>
                  Contact Support <Mail size={17} aria-hidden="true" />
                </a>
              </>
            )}

            {isFailed && (
              <>
                <button type="button" onClick={returnToCheckout} className={primaryLinkClass}>
                  Retry Payment <ArrowRight size={17} aria-hidden="true" />
                </button>
                <a href="mailto:tech.in.air24@gmail.com" className={supportLinkClass}>
                  Contact Support <Mail size={17} aria-hidden="true" />
                </a>
              </>
            )}

            {isPending && (
              <>
                <button
                  type="button"
                  onClick={() => setRefreshKey((value) => value + 1)}
                  disabled={loading}
                  className={`${primaryLinkClass} disabled:cursor-wait disabled:opacity-60`}
                >
                  <RefreshCw size={16} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
                  {loading ? 'Checking status…' : 'Check Payment Status'}
                </button>
                {isCancelled && !loading && (
                  <button type="button" onClick={returnToCheckout} className={supportLinkClass}>
                    Return to Checkout <ArrowLeft size={17} aria-hidden="true" />
                  </button>
                )}
                <a href="mailto:tech.in.air24@gmail.com" className={supportLinkClass}>
                  Contact Support <Mail size={17} aria-hidden="true" />
                </a>
              </>
            )}

            {!order && (
              <>
                <button
                  type="button"
                  onClick={() => setRefreshKey((value) => value + 1)}
                  disabled={loading}
                  className={`${primaryLinkClass} disabled:cursor-wait disabled:opacity-60`}
                >
                  <RefreshCw size={16} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
                  {loading ? 'Checking status…' : 'Check Payment Status'}
                </button>
                <Link to="/store" className={supportLinkClass}>Continue Shopping</Link>
                <a href="mailto:tech.in.air24@gmail.com" className={supportLinkClass}>
                  Contact Support <Mail size={17} aria-hidden="true" />
                </a>
              </>
            )}

            {isRefunded && (
              <>
                <Link to="/store" className={supportLinkClass}>Continue Shopping</Link>
                <a href="mailto:tech.in.air24@gmail.com" className={primaryLinkClass}>
                  Contact Support <Mail size={17} aria-hidden="true" />
                </a>
              </>
            )}
          </section>

          <div className="flex flex-col gap-3 border-t border-[var(--border)] pt-5 text-xs text-[var(--muted)] sm:flex-row sm:items-center sm:justify-between">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck size={15} className="shrink-0 text-blue-500" aria-hidden="true" />
              Only backend-confirmed captured payments are shown as successful.
            </span>
            <a
              href="https://wa.me/918310808011"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 font-semibold text-blue-500 hover:underline"
            >
              <MessageCircle size={15} aria-hidden="true" /> WhatsApp support
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
