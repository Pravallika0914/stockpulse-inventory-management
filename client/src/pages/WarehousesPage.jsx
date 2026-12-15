import { useCallback, useEffect, useState } from 'react';
import { Eye, MapPin, Pencil, Plus, Search, Trash2, Warehouse as WarehouseIcon } from 'lucide-react';
import { warehousesApi } from '../api/warehousesApi';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Modal } from '../components/common/Modal';
import { Pagination } from '../components/common/Pagination';
import { StatusBadge } from '../components/common/StatusBadge';
import { ConfirmDialog } from '../components/common/ConfirmDialog';

const EMPTY_FORM = {
  code: '',
  name: '',
  address: '',
  city: '',
  state: '',
  country: 'USA',
  capacity: '10000',
  contactEmail: '',
  isActive: true,
};

export function WarehousesPage() {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [warehouses, setWarehouses] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);

  const [filters, setFilters] = useState({
    search: '',
    isActive: '',
    page: 1,
    limit: 9,
  });

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [detailWarehouse, setDetailWarehouse] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadWarehouses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await warehousesApi.list(filters);
      setWarehouses(res.data || []);
      setPagination(res.pagination);
    } catch (err) {
      toast.error(err.message || 'Failed to load warehouses');
    } finally {
      setLoading(false);
    }
  }, [filters, toast]);

  useEffect(() => {
    loadWarehouses();
  }, [loadWarehouses]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (wh) => {
    setEditing(wh);
    setForm({
      code: wh.code,
      name: wh.name,
      address: wh.address,
      city: wh.city,
      state: wh.state || '',
      country: wh.country || 'USA',
      capacity: String(wh.capacity || 10000),
      contactEmail: wh.contactEmail || '',
      isActive: wh.isActive,
    });
    setFormOpen(true);
  };

  const openDetails = async (id) => {
    try {
      const res = await warehousesApi.get(id);
      setDetailWarehouse(res.data);
    } catch (err) {
      toast.error(err.message || 'Failed to load warehouse details');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        capacity: Number(form.capacity),
      };
      if (editing) {
        await warehousesApi.update(editing._id, payload);
        toast.success('Warehouse updated');
      } else {
        await warehousesApi.create(payload);
        toast.success('Warehouse created');
      }
      setFormOpen(false);
      loadWarehouses();
    } catch (err) {
      const details = err.details?.map((d) => `${d.field}: ${d.message}`).join('; ');
      toast.error(details || err.message || 'Failed to save warehouse');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await warehousesApi.remove(deleteTarget._id);
      toast.success(`Deleted ${deleteTarget.code}`);
      setDeleteTarget(null);
      loadWarehouses();
    } catch (err) {
      toast.error(err.message || 'Could not delete warehouse');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Warehouses</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Multi-location fulfillment hubs, capacity utilization, and regional stock
          </p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs self-start sm:self-auto"
          >
            <Plus className="h-4 w-4" />
            Add Warehouse
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative sm:col-span-2">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value, page: 1 }))}
            placeholder="Search by warehouse code, name, city, or address..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <select
          value={filters.isActive}
          onChange={(e) => setFilters((p) => ({ ...p, isActive: e.target.value, page: 1 }))}
          className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        >
          <option value="">All Statuses</option>
          <option value="true">Active Only</option>
          <option value="false">Inactive Only</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-52 bg-white rounded-xl border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : warehouses.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          No warehouses match your search.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {warehouses.map((wh) => (
            <div
              key={wh._id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                      <WarehouseIcon className="h-5 w-5" />
                    </div>
                    <div>
                      <span className="font-mono text-xs font-semibold text-indigo-600">
                        {wh.code}
                      </span>
                      <h3 className="text-base font-bold text-slate-900 leading-snug">
                        {wh.name}
                      </h3>
                    </div>
                  </div>
                  <StatusBadge
                    value={wh.isActive ? 'ACTIVE' : 'INACTIVE'}
                    label={wh.isActive ? 'Active' : 'Inactive'}
                  />
                </div>

                <div className="mt-3 flex items-start gap-1.5 text-xs text-slate-500">
                  <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                  <span>
                    {wh.address}, {wh.city}
                    {wh.state ? `, ${wh.state}` : ''} · {wh.country}
                  </span>
                </div>

                <div className="mt-4 space-y-1.5">
                  <div className="flex justify-between text-xs text-slate-600">
                    <span>Capacity Utilization</span>
                    <span className="font-semibold">
                      {wh.stats?.totalQuantity?.toLocaleString() || 0} /{' '}
                      {wh.capacity?.toLocaleString()} ({wh.stats?.utilizationPct || 0}%)
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 rounded-full"
                      style={{ width: `${wh.stats?.utilizationPct || 0}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-xs text-slate-500 pt-1">
                    <span>{wh.stats?.skuCount || 0} SKUs stocked</span>
                    <span>
                      {wh.stats?.totalAvailable || 0} avail · {wh.stats?.totalReserved || 0} res
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => openDetails(wh._id)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-500"
                >
                  <Eye className="h-3.5 w-3.5" />
                  View Inventory
                </button>
                {isAdmin && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(wh)}
                      className="p-1.5 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-indigo-50"
                      title="Edit warehouse"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(wh)}
                      className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                      title="Delete warehouse"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <Pagination
            pagination={pagination}
            onPageChange={(page) => setFilters((p) => ({ ...p, page }))}
          />
        </div>
      )}

      {/* Form Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Warehouse (${editing.code})` : 'Add New Warehouse'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Code *</label>
              <input
                type="text"
                required
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="WH-SEA-01"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Seattle Fulfillment Center"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Street Address *</label>
            <input
              type="text"
              required
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">City *</label>
              <input
                type="text"
                required
                value={form.city}
                onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">State</label>
              <input
                type="text"
                value={form.state}
                onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Country</label>
              <input
                type="text"
                value={form.country}
                onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Max Unit Capacity *
              </label>
              <input
                type="number"
                min="1"
                required
                value={form.capacity}
                onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Contact Email
              </label>
              <input
                type="email"
                value={form.contactEmail}
                onChange={(e) => setForm((f) => ({ ...f, contactEmail: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
              className="rounded border-slate-300 text-indigo-600"
            />
            Warehouse is active
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Warehouse'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Warehouse Inventory Detail Modal */}
      <Modal
        isOpen={Boolean(detailWarehouse)}
        onClose={() => setDetailWarehouse(null)}
        title={detailWarehouse ? `${detailWarehouse.name} (${detailWarehouse.code})` : ''}
        subtitle={
          detailWarehouse
            ? `${detailWarehouse.address}, ${detailWarehouse.city} ${detailWarehouse.state || ''}`
            : ''
        }
        size="lg"
      >
        {detailWarehouse && (
          <div>
            {detailWarehouse.inventory?.length ? (
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500">
                    <tr>
                      <th className="px-3 py-2 text-left">SKU</th>
                      <th className="px-3 py-2 text-left">Product</th>
                      <th className="px-3 py-2 text-right">On Hand</th>
                      <th className="px-3 py-2 text-right">Reserved</th>
                      <th className="px-3 py-2 text-right">Available</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detailWarehouse.inventory.map((inv) => (
                      <tr key={inv._id}>
                        <td className="px-3 py-2 font-mono text-xs font-semibold">
                          {inv.product?.sku}
                        </td>
                        <td className="px-3 py-2">{inv.product?.name}</td>
                        <td className="px-3 py-2 text-right">{inv.quantity}</td>
                        <td className="px-3 py-2 text-right text-amber-600">{inv.reserved}</td>
                        <td className="px-3 py-2 text-right font-semibold text-emerald-700">
                          {inv.available}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-slate-500">No inventory records in this warehouse.</p>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Warehouse"
        confirmLabel="Delete Warehouse"
        message={`Are you sure you want to delete ${deleteTarget?.code} (${deleteTarget?.name})? Warehouses with existing stock or order history cannot be deleted.`}
      />
    </div>
  );
}
