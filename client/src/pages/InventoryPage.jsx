import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeftRight, ArrowUpDown, PlusCircle, Search, History, Boxes } from 'lucide-react';
import { inventoryApi } from '../api/inventoryApi';
import { productsApi } from '../api/productsApi';
import { warehousesApi } from '../api/warehousesApi';
import { useToast } from '../context/ToastContext';
import { Modal } from '../components/common/Modal';
import { Pagination } from '../components/common/Pagination';
import { StatusBadge } from '../components/common/StatusBadge';

export function InventoryPage() {
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState('stock');
  const [items, setItems] = useState([]);
  const [movements, setMovements] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [movPagination, setMovPagination] = useState(null);
  const [loading, setLoading] = useState(true);

  const [products, setProducts] = useState([]);
  const [warehouses, setWarehouses] = useState([]);

  const [filters, setFilters] = useState({
    search: '',
    warehouseId: '',
    lowStockOnly: searchParams.get('lowStockOnly') === 'true' ? 'true' : '',
    sortBy: 'available',
    sortOrder: 'asc',
    page: 1,
    limit: 10,
  });

  const [movFilters, setMovFilters] = useState({
    warehouseId: '',
    type: '',
    page: 1,
    limit: 12,
  });

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustForm, setAdjustForm] = useState({
    productId: '',
    warehouseId: '',
    mode: 'RESTOCK',
    quantity: '10',
    reason: '',
  });
  const [submittingAdjust, setSubmittingAdjust] = useState(false);

  const [transferOpen, setTransferOpen] = useState(false);
  const [transferForm, setTransferForm] = useState({
    productId: '',
    fromWarehouseId: '',
    toWarehouseId: '',
    quantity: '1',
    reason: '',
  });
  const [submittingTransfer, setSubmittingTransfer] = useState(false);

  const loadMetadata = useCallback(async () => {
    try {
      const [prodRes, whRes] = await Promise.all([
        productsApi.list({ limit: 100, isActive: 'true' }),
        warehousesApi.list({ limit: 100, isActive: 'true' }),
      ]);
      setProducts(prodRes.data || []);
      setWarehouses(whRes.data || []);
    } catch {
      // Errors surfaced if actions fail
    }
  }, []);

  const loadStock = useCallback(async () => {
    setLoading(true);
    try {
      const res = await inventoryApi.list(filters);
      setItems(res.data || []);
      setPagination(res.pagination);
    } catch (err) {
      toast.error(err.message || 'Failed to load inventory');
    } finally {
      setLoading(false);
    }
  }, [filters, toast]);

  const loadMovements = useCallback(async () => {
    setLoading(true);
    try {
      const res = await inventoryApi.movements(movFilters);
      setMovements(res.data || []);
      setMovPagination(res.pagination);
    } catch (err) {
      toast.error(err.message || 'Failed to load stock movements');
    } finally {
      setLoading(false);
    }
  }, [movFilters, toast]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    if (tab === 'stock') {
      loadStock();
    } else {
      loadMovements();
    }
  }, [tab, loadStock, loadMovements]);

  const toggleSort = (field) => {
    setFilters((p) => ({
      ...p,
      sortBy: field,
      sortOrder: p.sortBy === field && p.sortOrder === 'asc' ? 'desc' : 'asc',
      page: 1,
    }));
  };

  const openQuickAdjust = (row = null) => {
    setAdjustForm({
      productId: row?.product?._id || products[0]?._id || '',
      warehouseId: row?.warehouse?._id || warehouses[0]?._id || '',
      mode: 'RESTOCK',
      quantity: '10',
      reason: '',
    });
    setAdjustOpen(true);
  };

  const openTransferModal = (row = null) => {
    const defaultFrom = row?.warehouse?._id || warehouses[0]?._id || '';
    const defaultTo = warehouses.find((w) => w._id !== defaultFrom)?._id || '';
    setTransferForm({
      productId: row?.product?._id || products[0]?._id || '',
      fromWarehouseId: defaultFrom,
      toWarehouseId: defaultTo,
      quantity: '1',
      reason: '',
    });
    setTransferOpen(true);
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    const qty = Number(adjustForm.quantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      toast.error('Quantity must be a positive integer');
      return;
    }

    const quantityDelta = adjustForm.mode === 'DEDUCT' ? -qty : qty;
    const type = adjustForm.mode === 'RESTOCK' ? 'RESTOCK' : 'ADJUSTMENT';

    setSubmittingAdjust(true);
    try {
      await inventoryApi.adjust({
        productId: adjustForm.productId,
        warehouseId: adjustForm.warehouseId,
        quantityDelta,
        type,
        reason: adjustForm.reason,
      });
      toast.success('Inventory updated successfully');
      setAdjustOpen(false);
      if (tab === 'stock') loadStock();
      else loadMovements();
    } catch (err) {
      toast.error(err.message || 'Stock adjustment failed');
    } finally {
      setSubmittingAdjust(false);
    }
  };

  const handleTransferSubmit = async (e) => {
    e.preventDefault();
    setSubmittingTransfer(true);
    try {
      await inventoryApi.transfer({
        productId: transferForm.productId,
        fromWarehouseId: transferForm.fromWarehouseId,
        toWarehouseId: transferForm.toWarehouseId,
        quantity: Number(transferForm.quantity),
        reason: transferForm.reason,
      });
      toast.success('Stock transferred between warehouses');
      setTransferOpen(false);
      if (tab === 'stock') loadStock();
      else loadMovements();
    } catch (err) {
      toast.error(err.message || 'Stock transfer failed');
    } finally {
      setSubmittingTransfer(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inventory & Transfers</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Track on-hand, reserved, and available stock across warehouses with atomic transfers
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openQuickAdjust()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs"
          >
            <PlusCircle className="h-4 w-4" />
            Adjust / Restock
          </button>
          <button
            type="button"
            onClick={() => openTransferModal()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold shadow-xs"
          >
            <ArrowLeftRight className="h-4 w-4" />
            Transfer Stock
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('stock')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
            tab === 'stock'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Boxes className="h-4 w-4" />
          Stock Levels
        </button>
        <button
          type="button"
          onClick={() => setTab('movements')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
            tab === 'movements'
              ? 'border-indigo-600 text-indigo-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <History className="h-4 w-4" />
          Movement Audit Log
        </button>
      </div>

      {tab === 'stock' ? (
        <>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
            <div className="relative sm:col-span-2">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value, page: 1 }))}
                placeholder="Search SKU, product name, or warehouse..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <select
              value={filters.warehouseId}
              onChange={(e) => setFilters((p) => ({ ...p, warehouseId: e.target.value, page: 1 }))}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">All Warehouses</option>
              {warehouses.map((w) => (
                <option key={w._id} value={w._id}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 font-medium px-2">
              <input
                type="checkbox"
                checked={filters.lowStockOnly === 'true'}
                onChange={(e) =>
                  setFilters((p) => ({
                    ...p,
                    lowStockOnly: e.target.checked ? 'true' : '',
                    page: 1,
                  }))
                }
                className="rounded border-slate-300 text-indigo-600"
              />
              Low-stock alerts only
            </label>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('sku')}
                        className="inline-flex items-center gap-1"
                      >
                        SKU <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('productName')}
                        className="inline-flex items-center gap-1"
                      >
                        Product <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3">Warehouse</th>
                    <th className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('quantity')}
                        className="inline-flex items-center gap-1"
                      >
                        On Hand <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3 text-right">Reserved</th>
                    <th className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('available')}
                        className="inline-flex items-center gap-1"
                      >
                        Available <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3">Health</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                        Loading inventory...
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                        No inventory records found.
                      </td>
                    </tr>
                  ) : (
                    items.map((row) => (
                      <tr key={row._id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800">
                          {row.product?.sku}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{row.product?.name}</p>
                          <p className="text-xs text-slate-500">{row.product?.category}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          <span className="font-semibold">{row.warehouse?.code}</span> —{' '}
                          {row.warehouse?.name}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-slate-900">
                          {row.quantity}
                        </td>
                        <td className="px-4 py-3 text-right text-amber-600 font-medium">
                          {row.reserved}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-slate-900">
                          {row.available}
                        </td>
                        <td className="px-4 py-3">
                          {row.available <= 0 ? (
                            <StatusBadge value="OUT_OF_STOCK" label="Out of Stock" />
                          ) : row.isLowStock ? (
                            <StatusBadge
                              value="LOW_STOCK"
                              label={`Low (≤ ${row.effectiveReorderPoint})`}
                            />
                          ) : (
                            <StatusBadge value="HEALTHY" label="Healthy" />
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openQuickAdjust(row)}
                              className="text-xs font-semibold text-indigo-600 hover:text-indigo-500"
                            >
                              Adjust
                            </button>
                            <button
                              type="button"
                              onClick={() => openTransferModal(row)}
                              className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                            >
                              Transfer
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              pagination={pagination}
              onPageChange={(page) => setFilters((p) => ({ ...p, page }))}
            />
          </div>
        </>
      ) : (
        <>
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              value={movFilters.warehouseId}
              onChange={(e) =>
                setMovFilters((p) => ({ ...p, warehouseId: e.target.value, page: 1 }))
              }
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">All Warehouses</option>
              {warehouses.map((w) => (
                <option key={w._id} value={w._id}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
            <select
              value={movFilters.type}
              onChange={(e) => setMovFilters((p) => ({ ...p, type: e.target.value, page: 1 }))}
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">All Movement Types</option>
              {['RESTOCK', 'ADJUSTMENT', 'TRANSFER_IN', 'TRANSFER_OUT', 'RESERVE', 'RELEASE', 'FULFILL'].map(
                (t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                )
              )}
            </select>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Warehouse</th>
                    <th className="px-4 py-3 text-right">Qty Delta</th>
                    <th className="px-4 py-3 text-right">Res Delta</th>
                    <th className="px-4 py-3">Reason / Operator</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                        Loading movements...
                      </td>
                    </tr>
                  ) : movements.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        No stock movements recorded yet.
                      </td>
                    </tr>
                  ) : (
                    movements.map((mv) => (
                      <tr key={mv._id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                          {new Date(mv.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge value={mv.type} />
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-mono text-xs font-semibold">{mv.product?.sku}</span>
                          <p className="text-xs text-slate-500">{mv.product?.name}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {mv.warehouse?.code}
                          {mv.relatedWarehouse ? ` (${mv.relatedWarehouse.code})` : ''}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold">
                          {mv.quantityDelta === 0 ? (
                            <span className="text-slate-400">0</span>
                          ) : (
                            <span
                              className={
                                mv.quantityDelta > 0 ? 'text-emerald-600' : 'text-rose-600'
                              }
                            >
                              {mv.quantityDelta > 0 ? `+${mv.quantityDelta}` : mv.quantityDelta}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-amber-600">
                          {mv.reservedDelta > 0 ? `+${mv.reservedDelta}` : mv.reservedDelta}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs text-slate-700">{mv.reason || '—'}</p>
                          <p className="text-[11px] text-slate-400">
                            by {mv.performedBy?.name || 'System'}
                          </p>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              pagination={movPagination}
              onPageChange={(page) => setMovFilters((p) => ({ ...p, page }))}
            />
          </div>
        </>
      )}

      {/* Adjust / Restock Modal */}
      <Modal
        isOpen={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        title="Adjust or Restock Inventory"
        subtitle="Atomically updates warehouse stock and records an audit entry"
      >
        <form onSubmit={handleAdjustSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Product *</label>
            <select
              required
              value={adjustForm.productId}
              onChange={(e) => setAdjustForm((f) => ({ ...f, productId: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">Select product...</option>
              {products.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.sku} — {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Warehouse *</label>
            <select
              required
              value={adjustForm.warehouseId}
              onChange={(e) => setAdjustForm((f) => ({ ...f, warehouseId: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">Select warehouse...</option>
              {warehouses.map((w) => (
                <option key={w._id} value={w._id}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Operation *</label>
              <select
                value={adjustForm.mode}
                onChange={(e) => setAdjustForm((f) => ({ ...f, mode: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="RESTOCK">Restock (+)</option>
                <option value="ADJUST_ADD">Audit Correction (+)</option>
                <option value="DEDUCT">Deduct / Shrinkage (-)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity *</label>
              <input
                type="number"
                min="1"
                required
                value={adjustForm.quantity}
                onChange={(e) => setAdjustForm((f) => ({ ...f, quantity: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reason / Note</label>
            <input
              type="text"
              value={adjustForm.reason}
              onChange={(e) => setAdjustForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="e.g., PO-2026-114 received at dock"
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setAdjustOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingAdjust}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50"
            >
              {submittingAdjust ? 'Updating...' : 'Apply Stock Change'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Transfer Stock Modal */}
      <Modal
        isOpen={transferOpen}
        onClose={() => setTransferOpen(false)}
        title="Transfer Stock Between Warehouses"
        subtitle="Moves unreserved stock atomically from source to destination"
      >
        <form onSubmit={handleTransferSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Product *</label>
            <select
              required
              value={transferForm.productId}
              onChange={(e) => setTransferForm((f) => ({ ...f, productId: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="">Select product...</option>
              {products.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.sku} — {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                From Warehouse *
              </label>
              <select
                required
                value={transferForm.fromWarehouseId}
                onChange={(e) =>
                  setTransferForm((f) => ({ ...f, fromWarehouseId: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="">Select source...</option>
                {warehouses.map((w) => (
                  <option key={w._id} value={w._id}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                To Warehouse *
              </label>
              <select
                required
                value={transferForm.toWarehouseId}
                onChange={(e) =>
                  setTransferForm((f) => ({ ...f, toWarehouseId: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
              >
                <option value="">Select destination...</option>
                {warehouses.map((w) => (
                  <option key={w._id} value={w._id}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity *</label>
              <input
                type="number"
                min="1"
                required
                value={transferForm.quantity}
                onChange={(e) => setTransferForm((f) => ({ ...f, quantity: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reason</label>
              <input
                type="text"
                value={transferForm.reason}
                onChange={(e) => setTransferForm((f) => ({ ...f, reason: e.target.value }))}
                placeholder="Regional rebalancing"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setTransferOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingTransfer}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50"
            >
              {submittingTransfer ? 'Transferring...' : 'Execute Transfer'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
