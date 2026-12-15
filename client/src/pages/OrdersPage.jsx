import { useCallback, useEffect, useState } from 'react';
import { Eye, Plus, Search, Trash2, ArrowUpDown, XCircle } from 'lucide-react';
import { ordersApi } from '../api/ordersApi';
import { productsApi } from '../api/productsApi';
import { warehousesApi } from '../api/warehousesApi';
import { inventoryApi } from '../api/inventoryApi';
import { useToast } from '../context/ToastContext';
import { Modal } from '../components/common/Modal';
import { Pagination } from '../components/common/Pagination';
import { StatusBadge } from '../components/common/StatusBadge';

const NEXT_STATUS_OPTIONS = {
  PENDING: ['CONFIRMED', 'PROCESSING', 'SHIPPED'],
  CONFIRMED: ['PROCESSING', 'SHIPPED'],
  PROCESSING: ['SHIPPED'],
  SHIPPED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

const CANCELLABLE = ['PENDING', 'CONFIRMED', 'PROCESSING'];

export function OrdersPage() {
  const toast = useToast();

  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);

  const [products, setProducts] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [inventoryList, setInventoryList] = useState([]);

  const [filters, setFilters] = useState({
    search: '',
    status: '',
    sortBy: 'createdAt',
    sortOrder: 'desc',
    page: 1,
    limit: 10,
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [orderForm, setOrderForm] = useState({
    customerName: '',
    customerEmail: '',
    shippingAddress: '',
    notes: '',
    items: [{ productId: '', warehouseId: '', quantity: 1 }],
  });
  const [creating, setCreating] = useState(false);

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [statusNote, setStatusNote] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [updatingOrder, setUpdatingOrder] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await ordersApi.list(filters);
      setOrders(res.data || []);
      setPagination(res.pagination);
    } catch (err) {
      toast.error(err.message || 'Failed to load orders');
    } finally {
      setLoading(false);
    }
  }, [filters, toast]);

  const loadCatalogAndStock = useCallback(async () => {
    try {
      const [prodRes, whRes, invRes] = await Promise.all([
        productsApi.list({ limit: 100, isActive: 'true' }),
        warehousesApi.list({ limit: 100, isActive: 'true' }),
        inventoryApi.list({ limit: 100 }),
      ]);
      const nextProducts = prodRes.data || [];
      const nextWarehouses = whRes.data || [];
      const nextInventory = invRes.data || [];
      setProducts(nextProducts);
      setWarehouses(nextWarehouses);
      setInventoryList(nextInventory);
      return { products: nextProducts, warehouses: nextWarehouses, inventory: nextInventory };
    } catch {
      return { products: [], warehouses: [], inventory: [] };
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  useEffect(() => {
    loadCatalogAndStock();
  }, [loadCatalogAndStock]);

  const getAvailableStock = (productId, warehouseId) => {
    const match = inventoryList.find(
      (i) => i.product?._id === productId && i.warehouse?._id === warehouseId
    );
    return match ? match.available : 0;
  };

  const openCreateModal = async () => {
    const { products: freshProducts, warehouses: freshWarehouses } = await loadCatalogAndStock();
    setOrderForm({
      customerName: '',
      customerEmail: '',
      shippingAddress: '',
      notes: '',
      items: [
        {
          productId: freshProducts[0]?._id || '',
          warehouseId: freshWarehouses[0]?._id || '',
          quantity: 1,
        },
      ],
    });
    setCreateOpen(true);
  };

  const openOrderDetail = async (id) => {
    try {
      const res = await ordersApi.get(id);
      setSelectedOrder(res.data);
      setStatusNote('');
      setCancelReason('');
    } catch (err) {
      toast.error(err.message || 'Failed to load order details');
    }
  };

  const addLineItem = () => {
    setOrderForm((f) => ({
      ...f,
      items: [
        ...f.items,
        {
          productId: products[0]?._id || '',
          warehouseId: warehouses[0]?._id || '',
          quantity: 1,
        },
      ],
    }));
  };

  const removeLineItem = (idx) => {
    setOrderForm((f) => ({
      ...f,
      items: f.items.filter((_, i) => i !== idx),
    }));
  };

  const updateLineItem = (idx, field, value) => {
    setOrderForm((f) => ({
      ...f,
      items: f.items.map((item, i) => (i === idx ? { ...item, [field]: value } : item)),
    }));
  };

  const estimatedTotal = orderForm.items.reduce((sum, item) => {
    const prod = products.find((p) => p._id === item.productId);
    return sum + (prod ? prod.unitPrice * Number(item.quantity || 0) : 0);
  }, 0);

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      await ordersApi.create({
        ...orderForm,
        items: orderForm.items.map((item) => ({
          ...item,
          quantity: Number(item.quantity),
        })),
      });
      toast.success('Order created and stock reserved');
      setCreateOpen(false);
      loadOrders();
      loadCatalogAndStock();
    } catch (err) {
      toast.error(err.message || 'Could not create order');
    } finally {
      setCreating(false);
    }
  };

  const handleStatusTransition = async (nextStatus) => {
    if (!selectedOrder) return;
    setUpdatingOrder(true);
    try {
      const res = await ordersApi.updateStatus(selectedOrder._id, {
        status: nextStatus,
        note: statusNote,
      });
      setSelectedOrder(res.data);
      setStatusNote('');
      toast.success(`Order moved to ${nextStatus}`);
      loadOrders();
      loadCatalogAndStock();
    } catch (err) {
      toast.error(err.message || 'Status transition failed');
    } finally {
      setUpdatingOrder(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!selectedOrder) return;
    setUpdatingOrder(true);
    try {
      const res = await ordersApi.cancel(selectedOrder._id, {
        reason: cancelReason || 'Cancelled by operator',
      });
      setSelectedOrder(res.data);
      setCancelReason('');
      toast.success('Order cancelled and reserved stock released');
      loadOrders();
      loadCatalogAndStock();
    } catch (err) {
      toast.error(err.message || 'Failed to cancel order');
    } finally {
      setUpdatingOrder(false);
    }
  };

  const toggleSort = (field) => {
    setFilters((p) => ({
      ...p,
      sortBy: field,
      sortOrder: p.sortBy === field && p.sortOrder === 'asc' ? 'desc' : 'asc',
      page: 1,
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Orders & Fulfillment</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Create customer orders with atomic stock reservation, status tracking, and cancellation
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          New Order
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative sm:col-span-2">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value, page: 1 }))}
            placeholder="Search by order number, customer name, or email..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <select
          value={filters.status}
          onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value, page: 1 }))}
          className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
        >
          <option value="">All Order Statuses</option>
          {['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('orderNumber')}
                    className="inline-flex items-center gap-1"
                  >
                    Order # <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Items</th>
                <th className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('totalAmount')}
                    className="inline-flex items-center gap-1"
                  >
                    Total <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('createdAt')}
                    className="inline-flex items-center gap-1"
                  >
                    Created <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    Loading orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                    No orders found.
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-indigo-700">
                      {order.orderNumber}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{order.customerName}</p>
                      <p className="text-xs text-slate-500">{order.customerEmail}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{order.items?.length || 0} line(s)</td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-900">
                      ${Number(order.totalAmount).toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={order.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {new Date(order.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openOrderDetail(order._id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-500"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Manage
                      </button>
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

      {/* Create Order Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Order"
        subtitle="Stock is reserved atomically across selected warehouses on creation"
        size="lg"
      >
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Customer Name *
              </label>
              <input
                type="text"
                required
                value={orderForm.customerName}
                onChange={(e) => setOrderForm((f) => ({ ...f, customerName: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Customer Email *
              </label>
              <input
                type="email"
                required
                value={orderForm.customerEmail}
                onChange={(e) => setOrderForm((f) => ({ ...f, customerEmail: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Shipping Address *
            </label>
            <input
              type="text"
              required
              minLength={5}
              value={orderForm.shippingAddress}
              onChange={(e) => setOrderForm((f) => ({ ...f, shippingAddress: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-semibold uppercase text-slate-600">Order Items *</label>
              <button
                type="button"
                onClick={addLineItem}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-500"
              >
                + Add Line Item
              </button>
            </div>
            <div className="space-y-2.5">
              {orderForm.items.map((item, idx) => {
                const avail = getAvailableStock(item.productId, item.warehouseId);
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-lg bg-slate-50 border border-slate-200"
                  >
                    <select
                      required
                      value={item.productId}
                      onChange={(e) => updateLineItem(idx, 'productId', e.target.value)}
                      className="sm:col-span-5 px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white"
                    >
                      <option value="">Select product...</option>
                      {products.map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.sku} — {p.name} (${p.unitPrice})
                        </option>
                      ))}
                    </select>
                    <select
                      required
                      value={item.warehouseId}
                      onChange={(e) => updateLineItem(idx, 'warehouseId', e.target.value)}
                      className="sm:col-span-4 px-2.5 py-1.5 rounded border border-slate-300 text-xs bg-white"
                    >
                      <option value="">Select warehouse...</option>
                      {warehouses.map((w) => (
                        <option key={w._id} value={w._id}>
                          {w.code} — {w.name}
                        </option>
                      ))}
                    </select>
                    <div className="sm:col-span-2">
                      <input
                        type="number"
                        min="1"
                        required
                        value={item.quantity}
                        onChange={(e) => updateLineItem(idx, 'quantity', e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                      />
                      <span
                        className={`block text-[10px] mt-0.5 ${
                          avail < item.quantity ? 'text-rose-600 font-semibold' : 'text-slate-500'
                        }`}
                      >
                        Avail: {avail}
                      </span>
                    </div>
                    <div className="sm:col-span-1 text-right">
                      {orderForm.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeLineItem(idx)}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Order Notes</label>
            <input
              type="text"
              value={orderForm.notes}
              onChange={(e) => setOrderForm((f) => ({ ...f, notes: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-200">
            <div className="text-sm">
              Estimated Total:{' '}
              <span className="font-bold text-slate-900">${estimatedTotal.toFixed(2)}</span>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50"
              >
                {creating ? 'Reserving & Creating...' : 'Place Order'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Order Detail & Lifecycle Modal */}
      <Modal
        isOpen={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={selectedOrder ? `Order ${selectedOrder.orderNumber}` : ''}
        subtitle={
          selectedOrder
            ? `${selectedOrder.customerName} (${selectedOrder.customerEmail})`
            : ''
        }
        size="lg"
      >
        {selectedOrder && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <div>
                <p className="text-xs text-slate-500">Current Status</p>
                <div className="mt-1">
                  <StatusBadge value={selectedOrder.status} />
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500">Shipping Address</p>
                <p className="text-sm font-medium text-slate-800">{selectedOrder.shippingAddress}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-500">Order Total</p>
                <p className="text-lg font-bold text-slate-900">
                  ${Number(selectedOrder.totalAmount).toFixed(2)}
                </p>
              </div>
            </div>

            {/* Line Items */}
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left">SKU</th>
                    <th className="px-3 py-2 text-left">Product</th>
                    <th className="px-3 py-2 text-left">Warehouse</th>
                    <th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Price</th>
                    <th className="px-3 py-2 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedOrder.items.map((item, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 font-mono text-xs font-semibold">{item.sku}</td>
                      <td className="px-3 py-2">{item.productName}</td>
                      <td className="px-3 py-2 text-xs text-slate-600">{item.warehouseCode}</td>
                      <td className="px-3 py-2 text-right font-medium">{item.quantity}</td>
                      <td className="px-3 py-2 text-right">${Number(item.unitPrice).toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-semibold">
                        ${Number(item.lineTotal).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Transitions & Cancellation */}
            {(NEXT_STATUS_OPTIONS[selectedOrder.status]?.length > 0 ||
              CANCELLABLE.includes(selectedOrder.status)) && (
              <div className="p-4 rounded-lg border border-slate-200 space-y-3">
                <h4 className="text-xs font-semibold uppercase text-slate-600">
                  Fulfillment Actions
                </h4>
                {NEXT_STATUS_OPTIONS[selectedOrder.status]?.length > 0 && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                      placeholder="Optional transition note (e.g., carrier tracking #)..."
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                    />
                    <div className="flex flex-wrap gap-2">
                      {NEXT_STATUS_OPTIONS[selectedOrder.status].map((next) => (
                        <button
                          key={next}
                          type="button"
                          disabled={updatingOrder}
                          onClick={() => handleStatusTransition(next)}
                          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
                        >
                          Move to {next}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {CANCELLABLE.includes(selectedOrder.status) && (
                  <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-100">
                    <input
                      type="text"
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="Cancellation reason..."
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                    />
                    <button
                      type="button"
                      disabled={updatingOrder}
                      onClick={handleCancelOrder}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancel Order & Release Stock
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Status History Timeline */}
            <div>
              <h4 className="text-xs font-semibold uppercase text-slate-600 mb-2">
                Status Audit Timeline
              </h4>
              <div className="space-y-2">
                {selectedOrder.statusHistory?.map((entry, idx) => (
                  <div
                    key={idx}
                    className="flex items-start justify-between gap-3 text-xs p-2.5 rounded-lg bg-slate-50 border border-slate-100"
                  >
                    <div className="flex items-center gap-2">
                      <StatusBadge value={entry.status} />
                      <span className="text-slate-700">{entry.note || '—'}</span>
                    </div>
                    <div className="text-right text-slate-400 shrink-0">
                      <span>{entry.changedBy?.name || 'System'}</span> ·{' '}
                      <span>{new Date(entry.changedAt).toLocaleString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
