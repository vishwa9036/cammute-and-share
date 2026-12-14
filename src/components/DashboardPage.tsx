import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bike, Calendar, CarFront, Check, Clock, MapPin, Navigation, Star, StopCircle, Users, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { Booking, PageView, Ride } from '../types';
import { LiveMap } from './LiveMap';

interface DashboardPageProps {
  onRequireAuth: () => void;
  onNavigateFind: () => void;
  onNavigateOffer: () => void;
  onNavigate?: (page: PageView) => void;
}

export function DashboardPage({ onRequireAuth, onNavigateFind, onNavigateOffer, onNavigate }: DashboardPageProps) {
  const { t } = useTranslation();
  const { user, driver, socket, refreshProfile } = useAuth();
  const { showToast } = useToast();

  const isDriver = user?.role === 'driver';
  const [tab, setTab] = useState<'bookings' | 'shared-rides' | 'rides' | 'requests' | 'livemap'>(
    isDriver ? 'requests' : 'bookings'
  );
  const [sharedFilter, setSharedFilter] = useState<'upcoming' | 'requests' | 'confirmed' | 'completed'>('upcoming');

  const [myBookings, setMyBookings] = useState<Booking[]>([]);
  const [driverRides, setDriverRides] = useState<(Ride & { bookings?: Booking[] })[]>([]);
  const [driverBookings, setDriverBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);

  // Live location sharing state
  const [activeRideId, setActiveRideId] = useState<string | null>(null);
  const [sharingLive, setSharingLive] = useState(false);
  const [liveDriverPos, setLiveDriverPos] = useState<{ lat: number; lng: number } | null>(null);
  const [livePassengerPos, setLivePassengerPos] = useState<{ lat: number; lng: number } | null>(null);
  const watchIdRef = useRef<number | null>(null);

  // Review modal
  const [reviewTarget, setReviewTarget] = useState<Booking | null>(null);
  const [ratingVal, setRatingVal] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const bRes = await apiRequest<{ bookings: Booking[] }>('/api/bookings/my');
      setMyBookings(bRes.bookings || []);
      if (user.role === 'driver' || user.role === 'admin') {
        const [rRes, dbRes] = await Promise.all([
          apiRequest<{ rides: (Ride & { bookings?: Booking[] })[] }>('/api/rides/my'),
          apiRequest<{ bookings: Booking[] }>('/api/bookings/driver'),
        ]);
        setDriverRides(rRes.rides || []);
        setDriverBookings(dbRes.bookings || []);
        if (!activeRideId && rRes.rides?.length) {
          const active = rRes.rides.find((r) => r.status === 'active' || r.status === 'scheduled');
          if (active) setActiveRideId(active._id);
        }
      } else if (!activeRideId && bRes.bookings?.length) {
        const activeB = bRes.bookings.find((b) => b.status === 'confirmed' || b.status === 'pending');
        if (activeB) setActiveRideId(activeB.rideId);
      }
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [user, activeRideId, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Socket.IO live location listener
  useEffect(() => {
    if (!socket || !activeRideId) return;
    socket.emit('ride:join', activeRideId);

    const onLoc = (data: any) => {
      if (data.rideId !== activeRideId) return;
      if (data.role === 'driver') {
        setLiveDriverPos(data.sharing ? { lat: data.lat, lng: data.lng } : null);
      } else {
        setLivePassengerPos(data.sharing ? { lat: data.lat, lng: data.lng } : null);
      }
    };

    const onUpdated = () => {
      loadData();
    };

    socket.on('location:broadcast', onLoc);
    socket.on('booking:updated', onUpdated);
    socket.on('ride:updated', onUpdated);

    return () => {
      socket.emit('ride:leave', activeRideId);
      socket.off('location:broadcast', onLoc);
      socket.off('booking:updated', onUpdated);
      socket.off('ride:updated', onUpdated);
    };
  }, [socket, activeRideId, loadData]);

  const stopLocationSharing = useCallback(() => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (socket && activeRideId && user) {
      socket.emit('location:stop', { rideId: activeRideId, role: user.role === 'driver' ? 'driver' : 'passenger' });
    }
    setSharingLive(false);
    showToast('Live location sharing stopped.', 'info');
  }, [socket, activeRideId, user, showToast]);

  const startLocationSharing = () => {
    if (!activeRideId || !user) {
      showToast('Select an active or scheduled ride first.', 'info');
      return;
    }
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser.', 'error');
      return;
    }

    showToast('Requesting browser location permission...', 'info');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        setSharingLive(true);
        const role = user.role === 'driver' ? 'driver' : 'passenger';
        if (role === 'driver') setLiveDriverPos({ lat, lng });
        else setLivePassengerPos({ lat, lng });
        socket?.emit('location:update', { rideId: activeRideId, lat, lng, role });
        showToast('Live location sharing started.', 'success');

        watchIdRef.current = navigator.geolocation.watchPosition(
          (update) => {
            socket?.emit('location:update', {
              rideId: activeRideId,
              lat: update.coords.latitude,
              lng: update.coords.longitude,
              role,
            });
          },
          () => {},
          { enableHighAccuracy: true, maximumAge: 5000 }
        );
      },
      (err) => {
        showToast(`Location permission denied or unavailable: ${err.message}`, 'error');
      }
    );
  };

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Sign in to access your Dashboard</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            View bookings, manage rides, track live GPS routes, and submit trip reviews.
          </p>
          <button
            onClick={onRequireAuth}
            className="mt-6 px-6 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
          >
            {t('nav.login')}
          </button>
        </div>
      </div>
    );
  }

  const handleBookingAction = async (bookingId: string, status: 'confirmed' | 'rejected' | 'cancelled') => {
    try {
      await apiRequest(`/api/bookings/${bookingId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(`Booking ${status}.`, 'success');
      await refreshProfile();
      await loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleRideAction = async (rideId: string, status: 'active' | 'completed' | 'cancelled') => {
    try {
      await apiRequest(`/api/rides/${rideId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(`Ride marked as ${status}.`, 'success');
      await refreshProfile();
      await loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    try {
      await apiRequest('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          bookingId: reviewTarget._id,
          rating: ratingVal,
          comment: reviewComment,
        }),
      });
      showToast('Thank you! Your review has been published.', 'success');
      setReviewTarget(null);
      setReviewComment('');
      await loadData();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const allTrackableRides: Ride[] = [
    ...driverRides,
    ...myBookings.map((b) => b.ride).filter((r): r is Ride => !!r),
  ];
  const activeRideObj = allTrackableRides.find((r) => r._id === activeRideId) || null;

  // Derived Shared Rides buckets from real user bookings (zero fake bookings)
  const sharedRideBookings = myBookings.filter((b) => {
    const vt = b.vehicle?.vehicleType || b.ride?.vehicle?.vehicleType || 'cab';
    return vt === 'bike' || vt === 'cab';
  });
  const upcomingShared = sharedRideBookings.filter(
    (b) => (b.status === 'pending' || b.status === 'confirmed') && b.ride?.status !== 'completed'
  );
  const requestShared = sharedRideBookings.filter((b) => b.status === 'pending');
  const confirmedShared = sharedRideBookings.filter((b) => b.status === 'confirmed');
  const completedShared = sharedRideBookings.filter((b) => b.status === 'completed');

  const activeSharedList =
    sharedFilter === 'upcoming'
      ? upcomingShared
      : sharedFilter === 'requests'
        ? requestShared
        : sharedFilter === 'confirmed'
          ? confirmedShared
          : completedShared;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isDriver ? t('dashboard.driverTitle') : t('dashboard.passengerTitle')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {user.name} · <span className="capitalize">{user.role}</span> ·{' '}
            <span className="font-mono">{user.rewardTier} ({user.rewardPoints} pts)</span> · Wallet ₹
            <span className="font-mono">{user.walletCredits}</span>
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={onNavigateFind}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            {t('nav.findRides')}
          </button>
          {isDriver && (
            <button
              onClick={onNavigateOffer}
              className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
            >
              {t('nav.offerRide')}
            </button>
          )}
        </div>
      </div>

      {/* Driver KPI Strip */}
      {isDriver && driver && (
        <div className="grid grid-cols-3 gap-4 mb-6 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{t('dashboard.earnings')}</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              ₹{driver.totalEarnings}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{t('dashboard.tripsCompleted')}</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {driver.totalTrips}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{t('dashboard.avgRating')}</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-amber-500 mt-1">
              {driver.ratingAverage.toFixed(1)} ★
            </div>
          </div>
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-fit mb-6">
        {isDriver && (
          <>
            <button
              onClick={() => setTab('requests')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'requests' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t('dashboard.requestsTab')} ({driverBookings.filter((b) => b.status === 'pending').length})
            </button>
            <button
              onClick={() => setTab('rides')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'rides' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t('dashboard.ridesTab')} ({driverRides.length})
            </button>
          </>
        )}
        <button
          onClick={() => setTab('bookings')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            tab === 'bookings' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {t('dashboard.bookingsTab')} ({myBookings.length})
        </button>
        <button
          onClick={() => setTab('shared-rides')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            tab === 'shared-rides'
              ? 'bg-[#F9C935] text-neutral-950 font-bold shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {t('dashboard.sharedRidesTab')} ({sharedRideBookings.length})
        </button>
        <button
          onClick={() => setTab('livemap')}
          className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
            tab === 'livemap' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {t('dashboard.liveMapTab')}
        </button>
      </div>

      {loading && <p className="text-xs text-slate-500 mb-4">{t('common.loading')}</p>}

      {/* Tab 1: Driver Requests */}
      {tab === 'requests' && isDriver && (
        <div className="space-y-3">
          {driverBookings.length === 0 ? (
            <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-sm text-slate-500">
              No passenger booking requests yet.
            </div>
          ) : (
            driverBookings.map((b) => (
              <div
                key={b._id}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {b.ride?.departureDate} · {b.ride?.departureTime} · Status:{' '}
                    <span className="font-semibold text-slate-900 dark:text-white uppercase">{b.status}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                    {b.passenger?.name || 'Passenger'} — {b.seatsBooked} seat(s)
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {b.ride?.origin.name} → {b.ride?.destination.name}
                    {b.pickupNote ? ` · Note: "${b.pickupNote}"` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white mr-2">
                    ₹{b.originalAmount}
                  </span>
                  {b.status === 'pending' && (
                    <>
                      <button
                        onClick={() => handleBookingAction(b._id, 'confirmed')}
                        className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" /> {t('dashboard.accept')}
                      </button>
                      <button
                        onClick={() => handleBookingAction(b._id, 'rejected')}
                        className="px-3.5 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" /> {t('dashboard.reject')}
                      </button>
                    </>
                  )}
                  {b.status === 'completed' && !b.hasReviewed && (
                    <button
                      onClick={() => {
                        setReviewTarget(b);
                        setRatingVal(5);
                      }}
                      className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      {t('dashboard.rateTrip')}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 2: Driver Published Rides */}
      {tab === 'rides' && isDriver && (
        <div className="space-y-4">
          {driverRides.length === 0 ? (
            <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-sm text-slate-500">
              You have not published any rides yet.
            </div>
          ) : (
            driverRides.map((ride) => (
              <div
                key={ride._id}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {ride.departureDate} · {ride.departureTime} ·{' '}
                    <span className="uppercase font-semibold text-teal-700 dark:text-teal-400">{ride.status}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                    {ride.origin.name} → {ride.destination.name}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                    {ride.availableSeats}/{ride.totalSeats} seats open · ₹{ride.pricePerSeat}/seat · {ride.distanceKm} km
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => {
                      setActiveRideId(ride._id);
                      setTab('livemap');
                    }}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" /> Live Map
                  </button>
                  {ride.status === 'scheduled' && (
                    <button
                      onClick={() => handleRideAction(ride._id, 'active')}
                      className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      {t('dashboard.startRide')}
                    </button>
                  )}
                  {(ride.status === 'scheduled' || ride.status === 'active') && (
                    <>
                      <button
                        onClick={() => handleRideAction(ride._id, 'completed')}
                        className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        {t('dashboard.completeRide')}
                      </button>
                      <button
                        onClick={() => handleRideAction(ride._id, 'cancelled')}
                        className="px-3.5 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-semibold cursor-pointer"
                      >
                        {t('dashboard.cancelRide')}
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 3: Passenger Bookings */}
      {tab === 'bookings' && (
        <div className="space-y-4">
          {myBookings.length === 0 ? (
            <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center">
              <p className="text-sm text-slate-600 dark:text-slate-400">You have not booked any rides yet.</p>
              <button
                onClick={onNavigateFind}
                className="mt-4 px-5 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                {t('nav.findRides')}
              </button>
            </div>
          ) : (
            myBookings.map((b) => (
              <div
                key={b._id}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {b.ride?.departureDate} · {b.ride?.departureTime} ·{' '}
                    <span className="uppercase font-semibold text-teal-700 dark:text-teal-400">{b.status}</span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                    {b.ride ? `${b.ride.origin.name} → ${b.ride.destination.name}` : 'Ride'}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Driver: {b.driver?.name} · {b.seatsBooked} seat(s) · Paid{' '}
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">₹{b.finalAmount}</span>
                    {b.couponCode ? ` (Coupon ${b.couponCode}: -₹${b.discountAmount})` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(b.status === 'confirmed' || b.status === 'pending') && (
                    <>
                      <button
                        onClick={() => {
                          setActiveRideId(b.rideId);
                          setTab('livemap');
                        }}
                        className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                      >
                        Track Route
                      </button>
                      <button
                        onClick={() => handleBookingAction(b._id, 'cancelled')}
                        className="px-3.5 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-semibold cursor-pointer"
                      >
                        {t('dashboard.cancelBooking')}
                      </button>
                    </>
                  )}
                  {b.status === 'completed' && !b.hasReviewed && (
                    <button
                      onClick={() => {
                        setReviewTarget(b);
                        setRatingVal(5);
                      }}
                      className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5" /> {t('dashboard.rateTrip')}
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab 3B: My Shared Rides (Upcoming, Booking Requests, Confirmed, Completed) */}
      {tab === 'shared-rides' && (
        <div className="space-y-5">
          <div className="rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-extrabold text-neutral-950 dark:text-white">My Shared Rides</h2>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                  Track upcoming shared rides, pending seat booking requests, confirmed bookings, and completed trips.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => (onNavigate ? onNavigate('bike-share') : onNavigateFind())}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Bike className="w-3.5 h-3.5" />
                  <span>Bike Share</span>
                </button>
                <button
                  type="button"
                  onClick={() => (onNavigate ? onNavigate('car-share') : onNavigateFind())}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-neutral-950 dark:bg-neutral-800 hover:bg-neutral-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CarFront className="w-3.5 h-3.5" />
                  <span>Car Share</span>
                </button>
              </div>
            </div>

            {/* 4 Shared Ride Status Sub-Tabs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {(
                [
                  ['upcoming', 'Upcoming Shared Rides', upcomingShared.length],
                  ['requests', 'Booking Requests', requestShared.length],
                  ['confirmed', 'Confirmed Bookings', confirmedShared.length],
                  ['completed', 'Completed Rides', completedShared.length],
                ] as const
              ).map(([key, label, count]) => {
                const active = sharedFilter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSharedFilter(key)}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F9C935] border-neutral-950 text-neutral-950'
                        : 'bg-neutral-50 dark:bg-neutral-800/60 border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 hover:border-neutral-400'
                    }`}
                  >
                    <div className="text-xs font-bold">{label}</div>
                    <div className="text-xl font-extrabold font-mono tabular-nums mt-1">{count}</div>
                  </button>
                );
              })}
            </div>

            {/* List for Active Filter */}
            {activeSharedList.length === 0 ? (
              <div className="p-8 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-center space-y-3">
                <p className="text-sm font-bold text-neutral-800 dark:text-neutral-200">
                  No{' '}
                  {sharedFilter === 'upcoming'
                    ? 'upcoming shared rides'
                    : sharedFilter === 'requests'
                      ? 'pending booking requests'
                      : sharedFilter === 'confirmed'
                        ? 'confirmed bookings'
                        : 'completed shared rides'}{' '}
                  yet
                </p>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 max-w-md mx-auto">
                  Explore Bike Share or Car Share routes to browse available journeys. Live Share Seat booking requests connect in Phase 4B.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeSharedList.map((b) => {
                  const vt = (b.vehicle?.vehicleType || b.ride?.vehicle?.vehicleType) === 'bike' ? 'Bike Share' : 'Car Share';
                  return (
                    <div
                      key={b._id}
                      className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-neutral-500 dark:text-neutral-400">
                          <span className="font-bold text-neutral-950 dark:text-[#F9C935]">{vt}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3" /> {b.ride?.departureDate || '—'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {b.ride?.departureTime || '—'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="uppercase font-bold text-neutral-900 dark:text-white">{b.status}</span>
                        </div>
                        <h3 className="text-sm sm:text-base font-extrabold text-neutral-950 dark:text-white">
                          {b.ride ? `${b.ride.origin.name} → ${b.ride.destination.name}` : 'Shared Ride'}
                        </h3>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400 flex flex-wrap items-center gap-2">
                          <span>Driver: {b.driver?.name || 'Verified Driver'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Users className="w-3 h-3" /> {b.seatsBooked} seat(s)
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-bold text-neutral-950 dark:text-white tabular-nums">
                            ₹{b.finalAmount}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {(b.status === 'pending' || b.status === 'confirmed') && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveRideId(b.rideId);
                              setTab('livemap');
                            }}
                            className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white cursor-pointer"
                          >
                            Live Map
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Live Map & Real-Time Location Sharing */}
      {tab === 'livemap' && (
        <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Active Trip:</label>
              <select
                value={activeRideId || ''}
                onChange={(e) => setActiveRideId(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                {allTrackableRides.length === 0 && <option value="">No rides selected</option>}
                {allTrackableRides.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.origin.name} → {r.destination.name} ({r.departureDate})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              {!sharingLive ? (
                <button
                  onClick={startLocationSharing}
                  className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" /> {t('dashboard.shareLocation')}
                </button>
              ) : (
                <button
                  onClick={stopLocationSharing}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <StopCircle className="w-3.5 h-3.5" /> {t('dashboard.stopLocation')}
                </button>
              )}
            </div>
          </div>

          <LiveMap
            heightClass="h-96"
            origin={activeRideObj?.origin || null}
            destination={activeRideObj?.destination || null}
            liveDriverPos={liveDriverPos}
            livePassengerPos={livePassengerPos}
          />
        </div>
      )}

      {/* Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSubmitReview}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl relative space-y-4"
          >
            <button
              type="button"
              onClick={() => setReviewTarget(null)}
              className="absolute right-4 top-4 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">{t('dashboard.rateTrip')}</h3>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRatingVal(star)}
                  className="p-1 cursor-pointer"
                >
                  <Star
                    className={`w-7 h-7 ${
                      star <= ratingVal ? 'text-amber-500 fill-amber-500' : 'text-slate-300 dark:text-slate-700'
                    }`}
                  />
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              required
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Share feedback on punctuality, safety, and communication..."
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
            >
              Submit Review
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
