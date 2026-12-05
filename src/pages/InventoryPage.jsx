import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Boxes,
  History,
  Loader2,
  PlusCircle,
  Search,
  SlidersHorizontal,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useLanguage } from '../context/LanguageContext'
import {
  formatDateTime,
  getLowStockThreshold,
  getStockStatus,
} from '../lib/constants'
import { getErrorMessage } from '../lib/supabase'
import {
  adjustStockAtomic,
  fetchInventoryMovements,
  fetchProductsWithSizes,
} from '../services/productsService'
import { EmptyState } from '../components/ui/EmptyState'
import { ProductImage } from '../components/products/ProductImage'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'
import { Modal } from '../components/ui/Modal'
import { Pagination } from '../components/ui/Pagination'
import { MovementTypeBadge, StockLevelBadge } from '../components/ui/StatusBadge'

const PAGE_SIZE = 15

export function InventoryPage() {
  const { settings, hasPermission } = useAuth()
  const toast = useToast()
  const { t, language } = useLanguage()
  const threshold = getLowStockThreshold(settings)

  const [tab, setTab] = useState('stock') // 'stock' | 'history'
  const [products, setProducts] = useState([])
  const [movements, setMovements] = useState([])
  const [loading, setLoading] = useState(true)

  const [search, setSearch] = useState('')
  const [stockFilter, setStockFilter] = useState('all') // 'all' | 'low' | 'out' | 'in'
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [page, setPage] = useState(1)

  // Adjust Modal State
  const [modalRow, setModalRow] = useState(null)
  const [adjustMode, setAdjustMode] = useState('add') // 'add' | 'set'
  const [adjustAmount, setAdjustAmount] = useState('')
  const [movementType, setMovementType] = useState('restock')
  const [adjustNotes, setAdjustNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [prods, movs] = await Promise.all([
        fetchProductsWithSizes(threshold),
        fetchInventoryMovements({ limit: 300 }),
      ])
      setProducts(prods)
      setMovements(movs)
    } catch (err) {
      toast.error(t('inventory.loadError'), getErrorMessage(err, t))
    } finally {
      setLoading(false)
    }
  }, [toast, threshold, t])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  // Flatten product_sizes into rows
  const sizeRows = useMemo(() => {
    const rows = []
    for (const product of products) {
      for (const sz of product.product_sizes || []) {
        rows.push({
          ...sz,
          product_name: product.name,
          sku: product.sku,
          category: product.category,
          color: product.color,
          image_url: product.image_url,
          low_stock_threshold: threshold,
        })
      }
    }
    return rows
  }, [products, threshold])

  const summary = useMemo(() => {
    let available = 0
    let sold = 0
    let lowCount = 0
    let outCount = 0
    for (const r of sizeRows) {
      available += r.quantity
      sold += r.sold_quantity
      const st = getStockStatus(r.quantity, threshold)
      if (st === 'out_of_stock') outCount += 1
      else if (st === 'low_stock') lowCount += 1
    }
    return { available, sold, lowCount, outCount }
  }, [sizeRows, threshold])

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category).filter(Boolean))).sort(),
    [products]
  )

  const filteredStockRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return sizeRows.filter((r) => {
      if (q) {
        const match =
          r.product_name.toLowerCase().includes(q) ||
          r.sku.toLowerCase().includes(q) ||
          r.size_label.toLowerCase().includes(q)
        if (!match) return false
      }
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false
      const st = getStockStatus(r.quantity, threshold)
      if (stockFilter === 'out' && st !== 'out_of_stock') return false
      if (stockFilter === 'low' && st !== 'low_stock') return false
      if (stockFilter === 'in' && st !== 'in_stock') return false
      return true
    })
  }, [sizeRows, search, categoryFilter, stockFilter, threshold])

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return movements
    return movements.filter(
      (m) =>
        m.product_name.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.size_label.toLowerCase().includes(q) ||
        (m.user_name || '').toLowerCase().includes(q)
    )
  }, [movements, search])

  const activeTotal = tab === 'stock' ? filteredStockRows.length : filteredMovements.length
  const pagedItems = useMemo(() => {
    const list = tab === 'stock' ? filteredStockRows : filteredMovements
    const start = (page - 1) * PAGE_SIZE
    return list.slice(start, start + PAGE_SIZE)
  }, [tab, filteredStockRows, filteredMovements, page])

  useEffect(() => {
    setPage(1)
  }, [tab, search, stockFilter, categoryFilter])

  const openAdjustModal = (row, defaultMode = 'add') => {
    setModalRow(row)
    setAdjustMode(defaultMode)
    setAdjustAmount(defaultMode === 'set' ? String(row.quantity) : '')
    setMovementType(defaultMode === 'add' ? 'restock' : 'manual_adjustment')
    setAdjustNotes('')
  }

  const handleAdjustSubmit = async (e) => {
    e.preventDefault()
    if (!modalRow) return

    const num = Number(adjustAmount)
    if (adjustAmount === '' || Number.isNaN(num)) {
      toast.error(t('inventory.invalidQtyTitle'), t('inventory.invalidQtyDesc'))
      return
    }
    if (adjustMode === 'add' && modalRow.quantity + num < 0) {
      toast.error(t('inventory.invalidStockTitle'), t('inventory.negativeResultDesc'))
      return
    }
    if (adjustMode === 'set' && num < 0) {
      toast.error(t('inventory.invalidStockTitle'), t('inventory.negativeStockDesc'))
      return
    }

    setSubmitting(true)
    try {
      await adjustStockAtomic({
        productSizeId: modalRow.id,
        mode: adjustMode,
        amount: Math.trunc(num),
        movementType,
        notes: adjustNotes.trim(),
      })
      toast.success(
        t('inventory.updatedTitle'),
        t('inventory.updatedDesc', { name: modalRow.product_name, size: modalRow.size_label })
      )
      setModalRow(null)
      await loadAll()
    } catch (err) {
      toast.error(t('inventory.adjustFailedTitle'), getErrorMessage(err, t))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t('inventory.title')}</h1>
          <p className="mt-1 text-sm text-neutral-400">{t('inventory.subtitle')}</p>
        </div>
        <div className="flex rounded-xl border border-neutral-800 bg-[#1C1C1C] p-1">
          <button
            type="button"
            onClick={() => setTab('stock')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === 'stock' ? 'bg-[#FFD600] text-[#111111]' : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Boxes className="h-3.5 w-3.5" />
            {t('inventory.tabStock')}
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === 'history'
                ? 'bg-[#FFD600] text-[#111111]'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            {t('inventory.tabHistory')}
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-4">
          <p className="text-xs text-neutral-400">{t('inventory.availablePieces')}</p>
          <p className="mt-1 text-2xl font-bold text-white tabular-nums">{summary.available}</p>
        </div>
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-4">
          <p className="text-xs text-neutral-400">{t('inventory.totalSoldPieces')}</p>
          <p className="mt-1 text-2xl font-bold text-emerald-400 tabular-nums">{summary.sold}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setTab('stock')
            setStockFilter((prev) => (prev === 'low' ? 'all' : 'low'))
          }}
          className="rounded-2xl border border-orange-500/30 bg-[#1C1C1C] p-4 text-start transition-colors hover:bg-orange-500/5"
        >
          <p className="flex items-center gap-1.5 text-xs text-orange-400">
            <AlertTriangle className="h-3.5 w-3.5" />
            {t('inventory.lowStockSizes')}
          </p>
          <p className="mt-1 text-2xl font-bold text-orange-400 tabular-nums">{summary.lowCount}</p>
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('stock')
            setStockFilter((prev) => (prev === 'out' ? 'all' : 'out'))
          }}
          className="rounded-2xl border border-red-500/30 bg-[#1C1C1C] p-4 text-start transition-colors hover:bg-red-500/5"
        >
          <p className="text-xs text-red-400">{t('inventory.outOfStockSizes')}</p>
          <p className="mt-1 text-2xl font-bold text-red-400 tabular-nums">{summary.outCount}</p>
        </button>
      </div>

      {/* Search & Filters */}
      <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-4">
        <div className="grid gap-3 md:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('inventory.searchPlaceholder')}
              className="w-full rounded-xl border border-neutral-800 bg-[#111111] py-2 ps-10 pe-4 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
            />
          </div>

          {tab === 'stock' && (
            <>
              <select
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value)}
                className="rounded-xl border border-neutral-800 bg-[#111111] px-3 py-2 text-sm text-white outline-none focus:border-[#FFD600]"
              >
                <option value="all">{t('inventory.allStockLevels')}</option>
                <option value="in">{t('stock.healthyStock')}</option>
                <option value="low">{t('stock.lowStockWarning')}</option>
                <option value="out">{t('stock.outOfStock')}</option>
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-xl border border-neutral-800 bg-[#111111] px-3 py-2 text-sm text-white outline-none focus:border-[#FFD600]"
              >
                <option value="all">{t('inventory.allCategories')}</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {t(`categories.${cat}`) || cat}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label={t('inventory.loading')} />
      ) : activeTotal === 0 ? (
        <EmptyState
          icon={Boxes}
          title={
            tab === 'stock' ? t('inventory.emptyStockTitle') : t('inventory.emptyHistoryTitle')
          }
          description={t('inventory.emptyDesc')}
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-[#1C1C1C]">
          {tab === 'stock' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-neutral-800 bg-[#141414] text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  <tr>
                    <th className="px-4 py-3.5">{t('inventory.colProduct')}</th>
                    <th className="px-4 py-3.5">{t('inventory.colSku')}</th>
                    <th className="px-4 py-3.5">{t('inventory.colSize')}</th>
                    <th className="px-4 py-3.5">{t('inventory.colAvailable')}</th>
                    <th className="px-4 py-3.5">{t('inventory.colSold')}</th>
                    <th className="px-4 py-3.5">{t('inventory.colStatus')}</th>
                    {hasPermission('manage_inventory') && (
                      <th className="px-4 py-3.5 text-end">{t('inventory.colActions')}</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/80">
                  {pagedItems.map((row) => (
                    <tr key={row.id} className="transition-colors hover:bg-neutral-800/35">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-neutral-800 bg-[#111111]">
                            <ProductImage
                              src={row.image_url}
                              alt={row.product_name}
                              iconClassName="h-4 w-4"
                            />
                          </div>
                          <div>
                            <Link
                              to={`/products/${row.product_id}`}
                              className="font-medium text-white hover:text-[#FFD600]"
                            >
                              {row.product_name}
                            </Link>
                            <p className="text-xs text-neutral-500">
                              {t(`categories.${row.category}`) || row.category}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-mono-code rounded bg-[#111111] px-2 py-0.5 text-xs text-[#FFD600] border border-neutral-800">
                          {row.sku}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-white">{row.size_label}</td>
                      <td className="px-4 py-3 font-bold text-white tabular-nums">{row.quantity}</td>
                      <td className="px-4 py-3 text-neutral-400 tabular-nums">
                        {row.sold_quantity}
                      </td>
                      <td className="px-4 py-3">
                        <StockLevelBadge
                          quantity={row.quantity}
                          threshold={row.low_stock_threshold}
                        />
                      </td>
                      {hasPermission('manage_inventory') && (
                        <td className="px-4 py-3 text-end">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openAdjustModal(row, 'add')}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#FFD600] px-2.5 py-1.5 text-xs font-bold text-[#111111] transition-colors hover:bg-[#e6c000]"
                            >
                              <PlusCircle className="h-3.5 w-3.5" />
                              {t('common.restock')}
                            </button>
                            <button
                              type="button"
                              onClick={() => openAdjustModal(row, 'set')}
                              className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-[#111111] px-2.5 py-1.5 text-xs font-medium text-neutral-200 transition-colors hover:border-neutral-500"
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" />
                              {t('common.adjust')}
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-neutral-800 bg-[#141414] text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  <tr>
                    <th className="px-4 py-3.5">{t('inventory.colDate')}</th>
                    <th className="px-4 py-3.5">{t('inventory.colProduct')}</th>
                    <th className="px-4 py-3.5">{t('inventory.colSku')}</th>
                    <th className="px-4 py-3.5">{t('inventory.colSize')}</th>
                    <th className="px-4 py-3.5">{t('inventory.colMovement')}</th>
                    <th className="px-4 py-3.5">{t('inventory.colQtyChange')}</th>
                    <th className="px-4 py-3.5">{t('inventory.colUser')}</th>
                    <th className="px-4 py-3.5">{t('inventory.colNotes')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/80">
                  {pagedItems.map((m) => (
                    <tr key={m.id} className="transition-colors hover:bg-neutral-800/35">
                      <td className="px-4 py-3 text-xs text-neutral-400 whitespace-nowrap">
                        {formatDateTime(m.created_at, language)}
                      </td>
                      <td className="px-4 py-3 font-medium text-white">{m.product_name}</td>
                      <td className="px-4 py-3">
                        <span className="font-mono-code rounded bg-[#111111] px-2 py-0.5 text-xs text-[#FFD600] border border-neutral-800">
                          {m.sku}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-neutral-200">{m.size_label}</td>
                      <td className="px-4 py-3">
                        <MovementTypeBadge type={m.movement_type} />
                      </td>
                      <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                        <span className="text-neutral-400">{m.previous_quantity}</span>
                        <span className="mx-1.5 text-neutral-600">→</span>
                        <span className="font-semibold text-white">{m.new_quantity}</span>
                        <span
                          className={`ms-2 text-xs font-semibold ${
                            m.quantity_delta >= 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          ({m.quantity_delta >= 0 ? '+' : ''}
                          {m.quantity_delta})
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-neutral-300">{m.user_name}</td>
                      <td className="px-4 py-3 text-xs text-neutral-400 max-w-xs truncate">
                        {m.notes || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            totalCount={activeTotal}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Adjust / Restock Modal */}
      <Modal
        open={Boolean(modalRow)}
        onClose={() => !submitting && setModalRow(null)}
        title={
          adjustMode === 'add' ? t('inventory.modalRestockTitle') : t('inventory.modalAdjustTitle')
        }
        subtitle={
          modalRow ? `${modalRow.product_name} (${modalRow.sku}) — ${modalRow.size_label}` : ''
        }
      >
        {modalRow && (
          <form onSubmit={handleAdjustSubmit} className="space-y-4">
            <div className="flex items-center justify-between rounded-xl border border-neutral-800 bg-[#111111] px-4 py-3">
              <span className="text-xs text-neutral-400">{t('inventory.currentStock')}</span>
              <span className="text-lg font-bold text-white tabular-nums">{modalRow.quantity}</span>
            </div>

            <div className="flex rounded-xl border border-neutral-800 bg-[#111111] p-1">
              <button
                type="button"
                onClick={() => {
                  setAdjustMode('add')
                  setMovementType('restock')
                  setAdjustAmount('')
                }}
                className={`flex-1 rounded-lg py-2 text-xs font-semibold ${
                  adjustMode === 'add' ? 'bg-[#FFD600] text-[#111111]' : 'text-neutral-400'
                }`}
              >
                {t('inventory.modeAdd')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdjustMode('set')
                  setMovementType('manual_adjustment')
                  setAdjustAmount(String(modalRow.quantity))
                }}
                className={`flex-1 rounded-lg py-2 text-xs font-semibold ${
                  adjustMode === 'set' ? 'bg-[#FFD600] text-[#111111]' : 'text-neutral-400'
                }`}
              >
                {t('inventory.modeSet')}
              </button>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {adjustMode === 'add' ? t('inventory.labelAddAmount') : t('inventory.labelSetAmount')}
              </label>
              <input
                type="number"
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(e.target.value)}
                placeholder={adjustMode === 'add' ? 'e.g. 10' : 'e.g. 15'}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
                required
              />
              {adjustAmount !== '' && !Number.isNaN(Number(adjustAmount)) && (
                <p className="mt-1.5 text-xs text-neutral-400 tabular-nums">
                  {t('inventory.resultingStock')}{' '}
                  <span className="font-semibold text-[#FFD600]">
                    {adjustMode === 'add'
                      ? modalRow.quantity + Math.trunc(Number(adjustAmount))
                      : Math.trunc(Number(adjustAmount))}
                  </span>
                </p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('inventory.movementReason')}
              </label>
              <select
                value={movementType}
                onChange={(e) => setMovementType(e.target.value)}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
              >
                <option value="restock">{t('inventory.reasonRestock')}</option>
                <option value="manual_adjustment">{t('inventory.reasonManual')}</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('inventory.notesLabel')}
              </label>
              <input
                type="text"
                value={adjustNotes}
                onChange={(e) => setAdjustNotes(e.target.value)}
                placeholder={t('inventory.notesPlaceholder')}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModalRow(null)}
                className="rounded-xl border border-neutral-700 bg-neutral-800 px-4 py-2 text-sm font-medium text-neutral-200"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-[#FFD600] px-5 py-2 text-sm font-bold text-[#111111] hover:bg-[#e6c000] disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {t('inventory.saveStockChange')}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}
