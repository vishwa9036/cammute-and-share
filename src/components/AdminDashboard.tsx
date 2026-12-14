import React, { useCallback, useEffect, useState } from 'react';
import { Check, Eye, FileText, Lock, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { PrivateAvatar, PrivateDocPreviewModal } from './PrivateMedia';

export function AdminDashboard() {
  const { t } = useTranslation();
  const { user, setSession } = useAuth();
  const { showToast } = useToast();

  const [bootstrapStatus, setBootstrapStatus] = useState<{ envConfigured: boolean; claimed: boolean } | null>(null);
  const [passcode, setPasscode] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [claiming, setClaiming] = useState(false);

  const [tab, setTab] = useState<'drivers' | 'users' | 'rides' | 'coupons' | 'reports'>('drivers');
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{ id: string; title: string } | null>(null);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});

  // Create coupon form
  const [cCode, setCCode] = useState('');
  const [cTitle, setCTitle] = useState('');
  const [cCategory, setCCategory] = useState('diwali');
  const [cType, setCType] = useState<'percentage' | 'fixed'>('percentage');
  const [cValue, setCValue] = useState(20);
  const [cMax, setCMax] = useState(100);
  const [cMin, setCMin] = useState(80);
  const [cExpiry, setCExpiry] = useState('2027-12-31');

  useEffect(() => {
    apiRequest<{ envConfigured: boolean; claimed: boolean }>('/api/admin/bootstrap-status')
      .then(setBootstrapStatus)
      .catch(() => {});
  }, []);

  const loadOverview = useCallback(async () => {
    if (user?.role !== 'admin') return;
    setLoading(true);
    try {
      const res = await apiRequest('/api/admin/overview');
      setOverview(res);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [user, showToast]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleClaimAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaiming(true);
    try {
      const res = await apiRequest('/api/admin/claim', {
        method: 'POST',
        body: JSON.stringify({ passcode, email: adminEmail || undefined }),
      });
      setSession(res);
      showToast('Administrator session unlocked.', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setClaiming(false);
    }
  };

  if (user?.role !== 'admin') {
    const isFirstRun = bootstrapStatus && !bootstrapStatus.envConfigured && !bootstrapStatus.claimed;
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <form
          onSubmit={handleClaimAdmin}
          className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
        >
          <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">{t('admin.claimTitle')}</h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {isFirstRun
              ? 'First-run Admin Setup: Choose an administrator passcode (min 6 characters) to initialize and lock Admin Console access.'
              : t('admin.claimDesc')}
          </p>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {isFirstRun ? 'Choose New Admin Passcode' : 'Administrator Passcode'}
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Admin Email (optional)
            </label>
            <input
              type="email"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              placeholder="admin@commuteshare.local"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={claiming}
            className="w-full py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
          >
            {isFirstRun ? 'Initialize & Open Admin Console' : t('admin.unlockBtn')}
          </button>
        </form>
      </div>
    );
  }

  const handleToggleSuspend = async (u: any) => {
    await apiRequest(`/api/admin/users/${u._id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isSuspended: !u.isSuspended }),
    });
    showToast(`Updated account status for ${u.name}`, 'success');
    loadOverview();
  };

  const handleAdjustPoints = async (u: any, delta: number) => {
    await apiRequest(`/api/admin/users/${u._id}`, {
      method: 'PATCH',
      body: JSON.stringify({ rewardPointsDelta: delta }),
    });
    showToast(`Adjusted ${u.name}'s points by ${delta > 0 ? `+${delta}` : delta}`, 'success');
    loadOverview();
  };

  const handleVerifyDriver = async (
    userId: string,
    verifiedStatus: 'pending' | 'approved' | 'rejected'
  ) => {
    try {
      await apiRequest(`/api/admin/drivers/${userId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({
          verifiedStatus,
          verificationNotes: reviewNotes[userId] || '',
        }),
      });
      showToast(`Driver status updated to ${verifiedStatus}`, 'success');
      loadOverview();
    } catch (err: any) {
      showToast(err.message || 'Verification update failed', 'error');
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/coupons', {
        method: 'POST',
        body: JSON.stringify({
          code: cCode,
          title: cTitle,
          description: `${cTitle} festival / promotional offer.`,
          category: cCategory,
          discountType: cType,
          discountValue: cValue,
          maxDiscount: cMax,
          minBookingAmount: cMin,
          expiryDate: cExpiry,
        }),
      });
      setCCode('');
      setCTitle('');
      showToast('Coupon created and published.', 'success');
      loadOverview();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleToggleCoupon = async (coupon: any) => {
    await apiRequest(`/api/admin/coupons/${coupon._id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !coupon.isActive }),
    });
    loadOverview();
  };

  const handleDeleteCoupon = async (id: string) => {
    await apiRequest(`/api/admin/coupons/${id}`, { method: 'DELETE' });
    showToast('Coupon removed.', 'info');
    loadOverview();
  };

  const handleCancelRide = async (rideId: string) => {
    await apiRequest(`/api/rides/${rideId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'cancelled' }),
    });
    showToast('Ride cancelled by administrator.', 'info');
    loadOverview();
  };

  const handleUpdateReport = async (reportId: string, status: string) => {
    await apiRequest(`/api/admin/reports/${reportId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    showToast(`Report marked ${status}`, 'success');
    loadOverview();
  };

  const stats = overview?.stats || {};

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-teal-600 dark:text-teal-400" />
            {t('admin.title')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('admin.subtitle')}</p>
        </div>
        <button
          onClick={loadOverview}
          className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
        >
          Refresh Data
        </button>
      </div>

      {/* 8 Platform KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          ['Total Users', stats.totalUsers ?? 0],
          ['Drivers', stats.totalDrivers ?? 0],
          ['Passengers', stats.totalPassengers ?? 0],
          ['Total Rides', stats.totalRides ?? 0],
          ['Active Bookings', stats.activeBookings ?? 0],
          ['Completed Rides', stats.completedRides ?? 0],
          ['Coupon Redemptions', stats.totalCouponRedemptions ?? 0],
          ['Referral Rewards', `₹${stats.totalReferralRewards ?? 0}`],
        ].map(([label, val]) => (
          <div
            key={String(label)}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">{val}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-fit">
        {[
          ['drivers', 'Driver Verification'],
          ['users', 'Users & Accounts'],
          ['rides', 'Rides & Bookings'],
          ['coupons', 'Coupons & Offers'],
          ['reports', 'Safety Reports & Inquiries'],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id as any)}
            className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === id
                ? 'bg-[#F9C935] text-neutral-950 shadow-sm font-bold'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && <p className="text-xs text-slate-500">{t('common.loading')}</p>}

      {tab === 'drivers' && overview && (
        <div className="space-y-4">
          {overview.users.filter((u: any) => u.role === 'driver').length === 0 ? (
            <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-sm text-slate-500">
              No driver accounts registered yet.
            </div>
          ) : (
            overview.users
              .filter((u: any) => u.role === 'driver')
              .map((drv: any) => {
                const meta = drv.driverMeta || {};
                const status = meta.verifiedStatus === 'verified' ? 'approved' : meta.verifiedStatus || 'pending';
                const veh = drv.driverVehicles?.[0];
                const docs: any[] = drv.driverDocuments || [];
                return (
                  <div
                    key={drv._id}
                    className="p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        <PrivateAvatar src={drv.avatarUrl} name={drv.name} sizeClass="w-12 h-12" />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold text-slate-900 dark:text-white">{drv.name}</h3>
                            <span
                              className={`text-xs font-bold capitalize ${
                                status === 'approved'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : status === 'rejected'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-amber-600 dark:text-[#F9C935]'
                              }`}
                            >
                              · {status}
                            </span>
                            <span className="text-xs font-mono text-slate-500">
                              · {meta.isOnline ? 'Online' : 'Offline'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {drv.email} · {drv.phone} {meta.dateOfBirth ? `· DOB ${meta.dateOfBirth}` : ''}
                          </p>
                          {meta.address && <p className="text-xs text-slate-500 mt-0.5">{meta.address}</p>}
                          <p className="text-xs font-mono text-slate-700 dark:text-slate-300 mt-1">
                            Licence: {meta.licenseNumber || '—'}
                            {veh
                              ? ` · ${(veh.vehicleType || 'cab').toUpperCase()} ${veh.model} (${veh.color}) · ${veh.plateNumber} · RC: ${veh.rcNumber || '—'} · Ins: ${veh.insuranceNumber || '—'}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          onClick={() => handleVerifyDriver(drv._id, 'approved')}
                          className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          onClick={() => handleVerifyDriver(drv._id, 'rejected')}
                          className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" /> Reject
                        </button>
                        <button
                          onClick={() => handleVerifyDriver(drv._id, 'pending')}
                          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          Set Pending
                        </button>
                      </div>
                    </div>

                    {/* Documents + Note */}
                    <div className="grid sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <div className="space-y-2">
                        <div className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5" /> Uploaded Private Documents ({docs.length})
                        </div>
                        {docs.length === 0 ? (
                          <p className="text-xs text-slate-400">No private documents uploaded yet.</p>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {docs.map((doc) => (
                              <button
                                key={doc._id}
                                type="button"
                                onClick={() =>
                                  setPreviewDoc({
                                    id: doc._id,
                                    title: `${drv.name} — ${doc.docType.replace('_', ' ')} (${doc.originalName})`,
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span className="capitalize">{doc.docType.replace('_', ' ')}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                          Verification Review Note
                        </label>
                        <input
                          type="text"
                          value={reviewNotes[drv._id] ?? meta.verificationNotes ?? ''}
                          onChange={(e) => setReviewNotes((prev) => ({ ...prev, [drv._id]: e.target.value }))}
                          placeholder="Reason for approval or rejection..."
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                );
              })
          )}
        </div>
      )}

      {tab === 'users' && overview && (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-semibold">User</th>
                <th className="px-4 py-3 font-semibold">Role</th>
                <th className="px-4 py-3 font-semibold">Points / Tier</th>
                <th className="px-4 py-3 font-semibold">Driver Verification</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {overview.users.map((u: any) => {
                const vStatus =
                  u.driverMeta?.verifiedStatus === 'verified' ? 'approved' : u.driverMeta?.verifiedStatus;
                return (
                  <tr key={u._id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{u.name}</div>
                      <div className="text-slate-500">{u.email}</div>
                    </td>
                    <td className="px-4 py-3 capitalize">{u.role}</td>
                    <td className="px-4 py-3 font-mono tabular-nums">
                      {u.rewardPoints} pts ({u.rewardTier})
                    </td>
                    <td className="px-4 py-3">
                      {u.role === 'driver' && u.driverMeta ? (
                        <div className="flex items-center gap-2">
                          <span className="capitalize font-semibold">{vStatus}</span>
                          {vStatus !== 'approved' && (
                            <button
                              onClick={() => handleVerifyDriver(u._id, 'approved')}
                              className="px-2 py-1 rounded bg-emerald-600 text-white text-[11px] cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        onClick={() => handleAdjustPoints(u, 50)}
                        className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        +50 pts
                      </button>
                      {u.role !== 'admin' && (
                        <button
                          onClick={() => handleToggleSuspend(u)}
                          className={`px-2.5 py-1 rounded border cursor-pointer ${
                            u.isSuspended
                              ? 'border-teal-500 text-teal-600'
                              : 'border-rose-300 dark:border-rose-800 text-rose-600'
                          }`}
                        >
                          {u.isSuspended ? 'Restore' : 'Suspend'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'rides' && overview && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">All Rides ({overview.rides.length})</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
              {overview.rides.map((r: any) => (
                <div key={r._id} className="py-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {r.origin.name} → {r.destination.name}
                    </div>
                    <div className="text-slate-500 font-mono">
                      {r.departureDate} · {r.driver?.name} · {r.status} · ₹{r.pricePerSeat}
                    </div>
                  </div>
                  {(r.status === 'scheduled' || r.status === 'active') && (
                    <button
                      onClick={() => handleCancelRide(r._id)}
                      className="px-2.5 py-1 rounded border border-rose-300 text-rose-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Recent Bookings ({overview.bookings.length})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
              {overview.bookings.map((b: any) => (
                <div key={b._id} className="py-3 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {b.passenger?.name || 'Passenger'} ({b.seatsBooked} seat)
                    </div>
                    <div className="text-slate-500">
                      Driver: {b.driver?.name} · Status: <strong className="uppercase">{b.status}</strong>
                    </div>
                  </div>
                  <div className="font-mono font-bold text-slate-900 dark:text-white">₹{b.finalAmount}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'coupons' && overview && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateCoupon}
            className="lg:col-span-4 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-teal-600" /> Create Festival / Promo Offer
            </h3>
            <input
              type="text"
              required
              value={cCode}
              onChange={(e) => setCCode(e.target.value.toUpperCase())}
              placeholder="Coupon Code (e.g. CAMPUS50)"
              className="w-full px-3 py-2 text-xs font-mono uppercase rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              type="text"
              required
              value={cTitle}
              onChange={(e) => setCTitle(e.target.value)}
              placeholder="Offer Title"
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={cCategory}
                onChange={(e) => setCCategory(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="diwali">Diwali</option>
                <option value="newyear">New Year</option>
                <option value="weekend">Weekend</option>
                <option value="student">Student</option>
                <option value="seasonal">Seasonal</option>
              </select>
              <select
                value={cType}
                onChange={(e) => setCType(e.target.value as any)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed (₹)</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                value={cValue}
                onChange={(e) => setCValue(Number(e.target.value))}
                placeholder="Value"
                className="px-2.5 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <input
                type="number"
                value={cMax}
                onChange={(e) => setCMax(Number(e.target.value))}
                placeholder="Max ₹"
                className="px-2.5 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <input
                type="number"
                value={cMin}
                onChange={(e) => setCMin(Number(e.target.value))}
                placeholder="Min ₹"
                className="px-2.5 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <input
              type="date"
              value={cExpiry}
              onChange={(e) => setCExpiry(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
            >
              Publish Coupon
            </button>
          </form>

          <div className="lg:col-span-8 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Active & Scheduled Coupons</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {overview.coupons.map((c: any) => (
                <div key={c._id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-mono font-bold text-slate-900 dark:text-white">
                      {c.code} · <span className="font-sans font-normal">{c.title}</span>
                    </div>
                    <div className="text-slate-500">
                      {c.discountType === 'percentage' ? `${c.discountValue}%` : `₹${c.discountValue}`} (max ₹
                      {c.maxDiscount}) · Used {c.usedCount}/{c.usageLimit} · Exp {c.expiryDate}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleToggleCoupon(c)}
                      className={`px-2.5 py-1 rounded border cursor-pointer ${
                        c.isActive ? 'border-teal-500 text-teal-600' : 'border-slate-300 text-slate-500'
                      }`}
                    >
                      {c.isActive ? 'Active' : 'Disabled'}
                    </button>
                    <button
                      onClick={() => handleDeleteCoupon(c._id)}
                      aria-label="Delete coupon"
                      className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'reports' && overview && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Safety Reports ({overview.reports.length})
            </h3>
            {overview.reports.length === 0 ? (
              <p className="text-xs text-slate-500">No safety reports submitted.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {overview.reports.map((rp: any) => (
                  <div key={rp._id} className="py-3 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold capitalize text-slate-900 dark:text-white">
                        {rp.category.replace('_', ' ')} — {rp.reporter?.name || 'User'}
                      </span>
                      <span className="font-mono uppercase text-teal-600">{rp.status}</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">{rp.description}</p>
                    <div className="flex gap-2">
                      {['reviewing', 'resolved', 'dismissed'].map((st) => (
                        <button
                          key={st}
                          onClick={() => handleUpdateReport(rp._id, st)}
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 capitalize hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Mark {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Contact & Feedback ({overview.contacts.length})
            </h3>
            {overview.contacts.length === 0 ? (
              <p className="text-xs text-slate-500">No messages yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {overview.contacts.map((c: any) => (
                  <div key={c._id} className="py-3 text-xs">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {c.subject} ({c.type})
                    </div>
                    <div className="text-slate-500">
                      {c.name} · {c.email}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 mt-1">{c.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      <PrivateDocPreviewModal
        docId={previewDoc?.id || null}
        title={previewDoc?.title || 'Driver Document'}
        onClose={() => setPreviewDoc(null)}
      />
    </div>
  );
}
