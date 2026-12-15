const BADGE_STYLES = {
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  CONFIRMED: 'bg-sky-50 text-sky-700 border-sky-200',
  PROCESSING: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  SHIPPED: 'bg-violet-50 text-violet-700 border-violet-200',
  DELIVERED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
  RESTOCK: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ADJUSTMENT: 'bg-amber-50 text-amber-700 border-amber-200',
  TRANSFER_IN: 'bg-sky-50 text-sky-700 border-sky-200',
  TRANSFER_OUT: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  RESERVE: 'bg-amber-50 text-amber-700 border-amber-200',
  RELEASE: 'bg-slate-100 text-slate-700 border-slate-200',
  FULFILL: 'bg-violet-50 text-violet-700 border-violet-200',
  admin: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  staff: 'bg-slate-100 text-slate-700 border-slate-200',
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  INACTIVE: 'bg-slate-100 text-slate-500 border-slate-200',
  LOW_STOCK: 'bg-amber-50 text-amber-700 border-amber-200',
  OUT_OF_STOCK: 'bg-rose-50 text-rose-700 border-rose-200',
  HEALTHY: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export function StatusBadge({ value, label }) {
  const style = BADGE_STYLES[value] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${style}`}
    >
      {label || value}
    </span>
  );
}
