import { useEffect, useMemo, useState } from 'react';
import {
  Eye,
  Laptop,
  MonitorSmartphone,
  Search,
  Smartphone,
  Tablet,
  Trash2,
  Users,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../context/ToastContext';
import {
  clearAllSiteVisits,
  deleteSiteVisit,
  subscribeAdminSiteVisits,
} from '../../services/firestoreService';
import type { DeviceCategory, SiteVisitRecord } from '../../types';
import { BANGLADESH_TIMEZONE } from '../../utils/bangladeshTime';

function formatVisitTimestamp(visit: SiteVisitRecord): string {
  const date = visit.createdAt?.toDate?.();
  if (!date) return 'Just now';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: BANGLADESH_TIMEZONE,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

function DeviceIcon({ type }: { type: DeviceCategory }) {
  if (type === 'Mobile') return <Smartphone className="h-4 w-4 text-[#22D3EE] shrink-0" />;
  if (type === 'Tablet') return <Tablet className="h-4 w-4 text-[#A855F7] shrink-0" />;
  return <Laptop className="h-4 w-4 text-[#10B981] shrink-0" />;
}

export function AdminVisitorsPage() {
  const { showToast } = useToast();
  const [visits, setVisits] = useState<SiteVisitRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [deviceFilter, setDeviceFilter] = useState<'ALL' | DeviceCategory>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [deletingVisit, setDeletingVisit] = useState<SiteVisitRecord | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeAdminSiteVisits(
      (list) => {
        setVisits(list);
        setLoading(false);
      },
      (err) => {
        showToast('error', 'Failed to Load Visitors', err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [showToast]);

  const stats = useMemo(() => {
    const uniqueKeys = new Set<string>();
    let mobileCount = 0;
    let tabletCount = 0;
    let desktopCount = 0;
    const deviceSummaryMap = new Map<
      string,
      { deviceName: string; deviceType: DeviceCategory; count: number }
    >();

    for (const v of visits) {
      if (v.visitorKey) uniqueKeys.add(v.visitorKey);
      if (v.deviceType === 'Mobile') mobileCount++;
      else if (v.deviceType === 'Tablet') tabletCount++;
      else desktopCount++;

      const prev = deviceSummaryMap.get(v.deviceName);
      if (prev) {
        prev.count += 1;
      } else {
        deviceSummaryMap.set(v.deviceName, {
          deviceName: v.deviceName,
          deviceType: v.deviceType,
          count: 1,
        });
      }
    }

    const topDevices = Array.from(deviceSummaryMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    return {
      totalVisits: visits.length,
      uniqueVisitors: uniqueKeys.size,
      mobileAndTablet: mobileCount + tabletCount,
      desktopCount,
      topDevices,
    };
  }, [visits]);

  const filteredVisits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visits.filter((v) => {
      if (deviceFilter !== 'ALL' && v.deviceType !== deviceFilter) return false;
      if (!q) return true;
      return (
        v.deviceName.toLowerCase().includes(q) ||
        v.os.toLowerCase().includes(q) ||
        v.browser.toLowerCase().includes(q) ||
        v.path.toLowerCase().includes(q)
      );
    });
  }, [visits, deviceFilter, searchQuery]);

  const handleDeleteOne = async () => {
    if (!deletingVisit) return;
    setBusy(true);
    try {
      await deleteSiteVisit(deletingVisit.id);
      showToast('success', 'Visit Removed', `Removed ${deletingVisit.deviceName} log entry.`);
      setDeletingVisit(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete visit log.';
      showToast('error', 'Delete Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleClearAll = async () => {
    setBusy(true);
    try {
      await clearAllSiteVisits(visits.map((v) => v.id));
      showToast('success', 'Visitor Logs Cleared', 'All recorded website visit logs were cleared.');
      setConfirmClearAll(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to clear visitor logs.';
      showToast('error', 'Clear Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-[#22D3EE]">Real-Time Traffic Analytics</p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-white">
            Website Visitors &amp; Devices
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-400">
            Track total website visits, unique visitors, and exact visitor device names in real time.
          </p>
        </div>

        {visits.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClearAll(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 transition-colors self-start sm:self-center whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear All Logs</span>
          </button>
        )}
      </div>

      {/* Metrics Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-white/10 bg-[#0D1525] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Total Visits</span>
            <Eye className="h-4 w-4 text-[#22D3EE]" />
          </div>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-white">
            {loading ? '—' : stats.totalVisits}
          </p>
          <p className="mt-1 text-xs text-slate-400">All recorded sessions</p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0D1525] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Unique Visitors</span>
            <Users className="h-4 w-4 text-[#A855F7]" />
          </div>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-white">
            {loading ? '—' : stats.uniqueVisitors}
          </p>
          <p className="mt-1 text-xs text-slate-400">Distinct browsers/devices</p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0D1525] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Mobile &amp; Tablet</span>
            <Smartphone className="h-4 w-4 text-[#22D3EE]" />
          </div>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-white">
            {loading ? '—' : stats.mobileAndTablet}
          </p>
          <p className="mt-1 text-xs text-slate-400">Handheld visits</p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0D1525] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Desktop / PC</span>
            <Laptop className="h-4 w-4 text-[#10B981]" />
          </div>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-white">
            {loading ? '—' : stats.desktopCount}
          </p>
          <p className="mt-1 text-xs text-slate-400">Computer visits</p>
        </div>
      </div>

      {/* Top Devices Summary */}
      {stats.topDevices.length > 0 && (
        <section className="rounded-2xl border border-white/10 bg-[#0D1525] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <MonitorSmartphone className="h-4 w-4 text-[#22D3EE]" />
            <h2 className="font-display text-base font-semibold text-white">
              Most Active Visitor Devices
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {stats.topDevices.map((d) => (
              <div
                key={d.deviceName}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#070B14] px-4 py-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <DeviceIcon type={d.deviceType} />
                  <span className="text-xs sm:text-sm font-medium text-white truncate">
                    {d.deviceName}
                  </span>
                </div>
                <span className="font-mono-tabular text-xs font-semibold text-[#22D3EE] shrink-0">
                  {d.count} {d.count === 1 ? 'visit' : 'visits'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-white/10 bg-[#0D1525] p-1 gap-1 self-start">
          {(['ALL', 'Mobile', 'Tablet', 'Desktop'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setDeviceFilter(tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                deviceFilter === tab
                  ? 'bg-[#0B3D91] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab === 'ALL' ? 'All Devices' : tab}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search device name, OS, browser..."
            className="w-full rounded-xl border border-white/10 bg-[#0D1525] pl-9 pr-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#22D3EE] focus:outline-none"
          />
        </div>
      </div>

      {/* Visitor List */}
      <section className="rounded-2xl border border-white/10 bg-[#0D1525] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Loading website visitor logs...
          </div>
        ) : filteredVisits.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            {visits.length === 0
              ? 'No website visits recorded yet. Visits from the homepage and student portal appear here automatically.'
              : 'No visitor records match the current filter.'}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 bg-[#070B14]/60 text-xs text-slate-400">
                  <tr>
                    <th className="px-5 py-3.5 font-medium">Device Name</th>
                    <th className="px-5 py-3.5 font-medium">Type</th>
                    <th className="px-5 py-3.5 font-medium">OS &amp; Browser</th>
                    <th className="px-5 py-3.5 font-medium">Entry Page</th>
                    <th className="px-5 py-3.5 font-medium">Visit Time (BST)</th>
                    <th className="px-5 py-3.5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filteredVisits.map((v) => (
                    <tr key={v.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <DeviceIcon type={v.deviceType} />
                          <span className="font-medium text-white">{v.deviceName}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-300">{v.deviceType}</td>
                      <td className="px-5 py-3.5 text-xs text-slate-300">
                        {v.os} · {v.browser}
                      </td>
                      <td className="px-5 py-3.5 font-mono-tabular text-xs text-[#22D3EE]">
                        {v.path}
                      </td>
                      <td className="px-5 py-3.5 font-mono-tabular text-xs text-slate-300 whitespace-nowrap">
                        {formatVisitTimestamp(v)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => setDeletingVisit(v)}
                          aria-label={`Delete visit from ${v.deviceName}`}
                          className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-white/10">
              {filteredVisits.map((v) => (
                <div key={v.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <DeviceIcon type={v.deviceType} />
                      <p className="text-sm font-semibold text-white truncate">{v.deviceName}</p>
                    </div>
                    <p className="text-xs text-slate-300">
                      {v.deviceType} · {v.os} · {v.browser}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono-tabular">
                      <span className="text-[#22D3EE]">{v.path}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatVisitTimestamp(v)}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeletingVisit(v)}
                    aria-label={`Delete visit from ${v.deviceName}`}
                    className="p-2 rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 shrink-0"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      <ConfirmDialog
        open={Boolean(deletingVisit)}
        title="Delete Visit Log"
        description={`Remove the visit record for "${deletingVisit?.deviceName ?? ''}"?`}
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={() => void handleDeleteOne()}
        onCancel={() => setDeletingVisit(null)}
      />

      <ConfirmDialog
        open={confirmClearAll}
        title="Clear All Visitor Logs"
        description={`This will permanently delete all ${visits.length} recorded website visit entries. This cannot be undone.`}
        confirmLabel="Clear All"
        destructive
        loading={busy}
        onConfirm={() => void handleClearAll()}
        onCancel={() => setConfirmClearAll(false)}
      />
    </div>
  );
}
