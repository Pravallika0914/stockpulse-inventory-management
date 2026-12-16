import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Boxes,
  DollarSign,
  Package,
  RefreshCw,
  ShoppingCart,
  Warehouse,
  ArrowRight,
} from 'lucide-react';
import { dashboardApi } from '../api/dashboardApi';
import { StatCard } from '../components/common/StatCard';
import { StatusBadge } from '../components/common/StatusBadge';
import { useToast } from '../context/ToastContext';

function formatCurrency(val) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(val || 0);
}

export function DashboardPage() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await dashboardApi.summary();
      setData(res.data);
    } catch (err) {
      toast.error(err.message || 'Failed to load dashboard metrics');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 bg-slate-200 rounded animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 bg-white rounded-xl border border-slate-200 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!data) return null;

  const {
    catalog,
    inventory,
    orders,
    lowStockAlerts,
    unstockedProducts = [],
    warehouseBreakdown,
    recentOrders,
    recentMovements,
  } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Operations Dashboard</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time inventory valuation, warehouse utilization, and order pipeline
          </p>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard
          title="Active Products"
          value={catalog.activeProducts.toLocaleString()}
          subtitle={`${catalog.totalProducts} total SKUs · ${catalog.unstockedProductsCount || 0} unstocked`}
          icon={Package}
          tone="indigo"
        />
        <StatCard
          title="Active Warehouses"
          value={catalog.activeWarehouses.toLocaleString()}
          subtitle={`${catalog.totalWarehouses} total fulfillment locations`}
          icon={Warehouse}
          tone="sky"
        />
        <StatCard
          title="Units On Hand"
          value={inventory.totalOnHand.toLocaleString()}
          subtitle={`${inventory.totalAvailable.toLocaleString()} available · ${inventory.totalReserved.toLocaleString()} reserved`}
          icon={Boxes}
          tone="indigo"
        />
        <StatCard
          title="Inventory Retail Value"
          value={formatCurrency(inventory.totalRetailValue)}
          subtitle={`Cost basis: ${formatCurrency(inventory.totalCostValue)}`}
          icon={DollarSign}
          tone="emerald"
        />
        <StatCard
          title="Order Revenue"
          value={formatCurrency(orders.totalRevenue)}
          subtitle={`${orders.totalOrders} total orders (${orders.pendingCount} pending)`}
          icon={ShoppingCart}
          tone="emerald"
        />
        <StatCard
          title="Low-Stock Alerts"
          value={inventory.lowStockCount}
          subtitle={`${inventory.outOfStockCount} out-of-stock · ${catalog.unstockedProductsCount || 0} unstocked SKUs`}
          icon={AlertTriangle}
          tone={inventory.lowStockCount > 0 || (catalog.unstockedProductsCount || 0) > 0 ? 'amber' : 'emerald'}
        />
      </div>

      {/* Warehouse Utilization & Order Pipeline */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Warehouse className="h-4 w-4 text-indigo-600" />
              <h2 className="text-base font-semibold text-slate-900">Warehouse Stock & Capacity</h2>
            </div>
            <Link
              to="/warehouses"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-500 inline-flex items-center gap-1"
            >
              Manage <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {warehouseBreakdown.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">No warehouses configured yet.</p>
          ) : (
            <div className="space-y-4">
              {warehouseBreakdown.map((wh) => (
                <div key={wh._id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <div>
                      <span className="font-semibold text-slate-900">{wh.code}</span>
                      <span className="text-slate-500 ml-2">{wh.name}</span>
                    </div>
                    <span className="text-xs font-medium text-slate-600">
                      {wh.totalQuantity.toLocaleString()} / {wh.capacity.toLocaleString()} units ({wh.utilizationPct}%)
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        wh.utilizationPct > 85
                          ? 'bg-rose-500'
                          : wh.utilizationPct > 65
                            ? 'bg-amber-500'
                            : 'bg-indigo-600'
                      }`}
                      style={{ width: `${wh.utilizationPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>{wh.skuCount} active SKUs</span>
                    <span>
                      {wh.available.toLocaleString()} available · {wh.totalReserved.toLocaleString()} reserved
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-indigo-600" />
              <h2 className="text-base font-semibold text-slate-900">Order Status Breakdown</h2>
            </div>
            <Link
              to="/orders"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-500 inline-flex items-center gap-1"
            >
              View orders <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'].map(
              (status) => {
                const entry = orders.statusBreakdown?.[status] || { count: 0, revenue: 0 };
                return (
                  <div
                    key={status}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                  >
                    <StatusBadge value={status} />
                    <p className="mt-2 text-xl font-bold text-slate-900">{entry.count}</p>
                    <p className="text-xs text-slate-500">{formatCurrency(entry.revenue)}</p>
                  </div>
                );
              }
            )}
          </div>
        </section>
      </div>

      {/* Low Stock Alerts Table */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <h2 className="text-base font-semibold text-slate-900">Low-Stock Alerts</h2>
          </div>
          <Link
            to="/inventory?lowStockOnly=true"
            className="text-xs font-medium text-indigo-600 hover:text-indigo-500"
          >
            Restock in Inventory
          </Link>
        </div>
        {lowStockAlerts.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            All stocked warehouse inventory levels are above their reorder points.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3">SKU</th>
                  <th className="px-5 py-3">Product</th>
                  <th className="px-5 py-3">Warehouse</th>
                  <th className="px-5 py-3 text-right">On Hand</th>
                  <th className="px-5 py-3 text-right">Reserved</th>
                  <th className="px-5 py-3 text-right">Available</th>
                  <th className="px-5 py-3 text-right">Reorder At</th>
                  <th className="px-5 py-3">Health</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lowStockAlerts.map((alert) => (
                  <tr key={alert._id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-mono text-xs font-semibold text-slate-800">
                      {alert.product.sku}
                    </td>
                    <td className="px-5 py-3 font-medium text-slate-900">{alert.product.name}</td>
                    <td className="px-5 py-3 text-slate-600">
                      {alert.warehouse.code} — {alert.warehouse.name}
                    </td>
                    <td className="px-5 py-3 text-right text-slate-700">{alert.quantity}</td>
                    <td className="px-5 py-3 text-right text-slate-500">{alert.reserved}</td>
                    <td className="px-5 py-3 text-right font-semibold text-slate-900">
                      {alert.available}
                    </td>
                    <td className="px-5 py-3 text-right text-slate-500">
                      {alert.effectiveReorderPoint}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge
                        value={alert.available <= 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK'}
                        label={alert.available <= 0 ? 'Out of Stock' : 'Low Stock'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {unstockedProducts.length > 0 && (
          <div className="px-5 py-3.5 bg-amber-50/70 border-t border-amber-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="text-xs text-amber-900">
              <span className="font-semibold">
                {catalog.unstockedProductsCount} unstocked active product(s):
              </span>{' '}
              {unstockedProducts.map((p) => `${p.sku} (${p.name})`).join(', ')}
            </div>
            <Link
              to="/inventory"
              className="text-xs font-semibold text-amber-900 underline hover:text-amber-700 shrink-0"
            >
              Add initial stock →
            </Link>
          </div>
        )}
      </section>

      {/* Recent Orders & Movements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Orders</h2>
            <Link to="/orders" className="text-xs font-medium text-indigo-600 hover:text-indigo-500">
              All orders
            </Link>
          </div>
          {recentOrders.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-500">No orders placed yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentOrders.map((order) => (
                <div key={order._id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {order.orderNumber}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {order.customerName} · {order.items?.length || 0} item(s)
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-semibold text-slate-800">
                      {formatCurrency(order.totalAmount)}
                    </span>
                    <StatusBadge value={order.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Stock Movements</h2>
            <Link
              to="/inventory"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-500"
            >
              Audit log
            </Link>
          </div>
          {recentMovements.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-500">No stock movements recorded.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentMovements.map((mv) => (
                <div key={mv._id} className="px-5 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <StatusBadge value={mv.type} />
                      <span className="text-sm font-medium text-slate-900 truncate">
                        {mv.product?.sku}
                      </span>
                      <span className="text-xs text-slate-500">@ {mv.warehouse?.code}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 truncate">{mv.reason}</p>
                  </div>
                  <div className="text-right shrink-0 text-xs">
                    {mv.quantityDelta !== 0 && (
                      <span
                        className={`font-semibold block ${
                          mv.quantityDelta > 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {mv.quantityDelta > 0 ? `+${mv.quantityDelta}` : mv.quantityDelta} qty
                      </span>
                    )}
                    {mv.reservedDelta !== 0 && (
                      <span className="text-amber-600 font-medium block">
                        {mv.reservedDelta > 0 ? `+${mv.reservedDelta}` : mv.reservedDelta} res
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
