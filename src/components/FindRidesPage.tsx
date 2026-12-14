import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Filter,
  Loader2,
  MapPin,
  RotateCcw,
  Star,
  Tag,
  UserCheck,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { PRESET_HUBS } from '../lib/hubs';
import { GeoPoint, Ride, VehicleMode } from '../types';
import { LiveMap } from './LiveMap';

interface FindRidesPageProps {
  initialQuery?: {
    pickup: string;
    destination: string;
    date: string;
    passengers: number;
    vehicleMode?: VehicleMode;
  } | null;
  onRequireAuth: () => void;
  onBookingCreated: () => void;
}

export function FindRidesPage({ initialQuery, onRequireAuth, onBookingCreated }: FindRidesPageProps) {
  const { t } = useTranslation();
  const { user, refreshProfile } = useAuth();
  const { showToast } = useToast();

  const [pickupText, setPickupText] = useState(initialQuery?.pickup || '');
  const [destinationText, setDestinationText] = useState(initialQuery?.destination || '');
  const [pickupPoint, setPickupPoint] = useState<GeoPoint | null>(null);
  const [destPoint, setDestPoint] = useState<GeoPoint | null>(null);
  const [pickStage, setPickStage] = useState<'pickup' | 'dest'>('pickup');
  const [date, setDate] = useState(initialQuery?.date || '');
  const [time, setTime] = useState('');
  const [passengers, setPassengers] = useState(initialQuery?.passengers || 1);
  const [preferredMode, setPreferredMode] = useState<VehicleMode | undefined>(initialQuery?.vehicleMode);
  const [maxPrice, setMaxPrice] = useState('');
  const [fuelType, setFuelType] = useState('all');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sortBy, setSortBy] = useState('best_match');

  useEffect(() => {
    if (!initialQuery) return;
    setPickupText(initialQuery.pickup || '');
    setDestinationText(initialQuery.destination || '');
    setDate(initialQuery.date || '');
    setPassengers(initialQuery.passengers || 1);
    setPreferredMode(initialQuery.vehicleMode);
  }, [initialQuery]);

  const [rides, setRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRideId, setSelectedRideId] = useState<string | null>(null);

  // Driver info & reviews modal
  const [driverModalRide, setDriverModalRide] = useState<Ride | null>(null);
  const [driverReviews, setDriverReviews] = useState<any[]>([]);

  // Booking modal state
  const [bookingRide, setBookingRide] = useState<Ride | null>(null);
  const [seatsToBook, setSeatsToBook] = useState(1);
  const [pickupNote, setPickupNote] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [couponApplied, setCouponApplied] = useState<{ code: string; discountAmount: number } | null>(null);
  const [couponError, setCouponError] = useState('');
  const [redeemPoints, setRedeemPoints] = useState(false);
  const [useCredits, setUseCredits] = useState(false);
  const [submittingBooking, setSubmittingBooking] = useState(false);

  const fetchRides = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (pickupText.trim()) qs.set('pickup', pickupText.trim());
      if (destinationText.trim()) qs.set('destination', destinationText.trim());
      if (pickupPoint) {
        qs.set('pickupLat', String(pickupPoint.lat));
        qs.set('pickupLng', String(pickupPoint.lng));
      }
      if (destPoint) {
        qs.set('destLat', String(destPoint.lat));
        qs.set('destLng', String(destPoint.lng));
      }
      if (date) qs.set('date', date);
      if (time) qs.set('time', time);
      qs.set('passengers', String(passengers));
      if (maxPrice) qs.set('maxPrice', maxPrice);
      if (fuelType !== 'all') qs.set('fuelType', fuelType);
      if (verifiedOnly) qs.set('verifiedOnly', 'true');
      qs.set('sortBy', sortBy);

      const res = await apiRequest<{ rides: Ride[] }>(`/api/rides?${qs.toString()}`);
      setRides(res.rides || []);
      if (res.rides?.length > 0) setSelectedRideId(res.rides[0]._id);
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [
    pickupText,
    destinationText,
    pickupPoint,
    destPoint,
    date,
    time,
    passengers,
    maxPrice,
    fuelType,
    verifiedOnly,
    sortBy,
    showToast,
  ]);

  useEffect(() => {
    fetchRides();
  }, [fetchRides]);

  const handleMapPick = (lat: number, lng: number) => {
    if (pickStage === 'pickup') {
      const label = `Map Pin (${lat.toFixed(3)}, ${lng.toFixed(3)})`;
      setPickupPoint({ name: label, lat, lng });
      setPickupText(label);
      setPickStage('dest');
      showToast('Pickup pin set on map. Click map again for destination.', 'info');
    } else {
      const label = `Map Pin (${lat.toFixed(3)}, ${lng.toFixed(3)})`;
      setDestPoint({ name: label, lat, lng });
      setDestinationText(label);
      setPickStage('pickup');
      showToast('Destination pin set. Smart match scores updated.', 'success');
    }
  };

  const resetFilters = () => {
    setPickupText('');
    setDestinationText('');
    setPickupPoint(null);
    setDestPoint(null);
    setDate('');
    setTime('');
    setPassengers(1);
    setPreferredMode(undefined);
    setMaxPrice('');
    setFuelType('all');
    setVerifiedOnly(false);
    setSortBy('best_match');
  };

  const openDriverModal = async (ride: Ride) => {
    setDriverModalRide(ride);
    setDriverReviews([]);
    if (ride.driver?._id) {
      try {
        const res = await apiRequest<{ reviews: any[] }>(`/api/reviews/user/${ride.driver._id}`);
        setDriverReviews(res.reviews || []);
      } catch {
        // ignore
      }
    }
  };

  const openBookingModal = (ride: Ride) => {
    if (!user) {
      showToast('Please sign in or register to book a seat.', 'info');
      onRequireAuth();
      return;
    }
    setBookingRide(ride);
    setSeatsToBook(Math.min(passengers, ride.availableSeats));
    setPickupNote('');
    setCouponInput(user.welcomeCouponClaimed ? '' : 'WELCOME20');
    setCouponApplied(null);
    setCouponError('');
    setRedeemPoints(false);
    setUseCredits(false);
  };

  const originalFare = bookingRide ? seatsToBook * bookingRide.pricePerSeat : 0;

  const handleValidateCoupon = async (overrideCode?: string) => {
    const codeToCheck = (overrideCode ?? couponInput).trim().toUpperCase();
    if (!codeToCheck) return;
    setCouponError('');
    try {
      const res = await apiRequest<{ valid: boolean; discountAmount: number }>('/api/offers/validate', {
        method: 'POST',
        body: JSON.stringify({ code: codeToCheck, amount: originalFare }),
      });
      setCouponApplied({ code: codeToCheck, discountAmount: res.discountAmount });
      showToast(`Coupon ${codeToCheck} applied (-₹${res.discountAmount})`, 'success');
    } catch (err: any) {
      setCouponApplied(null);
      setCouponError(err.message);
    }
  };

  const couponDiscount = couponApplied ? Math.min(couponApplied.discountAmount, originalFare) : 0;
  const afterCoupon = Math.max(0, originalFare - couponDiscount);
  const maxPointsDiscount = Math.min(afterCoupon, Math.round(originalFare * 0.3));
  const availablePointsDiscount = Math.floor((user?.rewardPoints || 0) / 10) * 5;
  const pointsDiscount = redeemPoints ? Math.min(availablePointsDiscount, maxPointsDiscount) : 0;
  const pointsUsed = (pointsDiscount / 5) * 10;
  const afterPoints = Math.max(0, afterCoupon - pointsDiscount);
  const creditsApplied = useCredits ? Math.min(user?.walletCredits || 0, afterPoints) : 0;
  const finalPayable = Math.max(0, afterPoints - creditsApplied);

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingRide) return;
    setSubmittingBooking(true);
    try {
      await apiRequest('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          rideId: bookingRide._id,
          seatsBooked: seatsToBook,
          couponCode: couponApplied?.code || undefined,
          redeemPoints: redeemPoints ? pointsUsed : 0,
          useWalletCredits: useCredits,
          pickupNote,
        }),
      });
      showToast(t('booking.bookingSuccess'), 'success');
      setBookingRide(null);
      await refreshProfile();
      await fetchRides();
      onBookingCreated();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmittingBooking(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t('rides.title')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('rides.subtitle')}</p>
          {preferredMode && (
            <p className="mt-2 inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#F9C935] text-neutral-950 text-xs font-bold">
              Ride preference from homepage: <span className="uppercase">{preferredMode}</span>
            </p>
          )}
        </div>
        <button
          onClick={resetFilters}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400 cursor-pointer self-start md:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {t('rides.clearFilters')}
        </button>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mb-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('rides.pickup')}
            </label>
            <input
              type="text"
              value={pickupText}
              onChange={(e) => {
                setPickupText(e.target.value);
                setPickupPoint(null);
              }}
              placeholder="Koramangala, Indiranagar..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('rides.destination')}
            </label>
            <input
              type="text"
              value={destinationText}
              onChange={(e) => {
                setDestinationText(e.target.value);
                setDestPoint(null);
              }}
              placeholder="Electronic City, Whitefield..."
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('rides.date')}
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('rides.time')}
            </label>
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">{t('rides.passengers')}:</span>
              <select
                value={passengers}
                onChange={(e) => setPassengers(Number(e.target.value))}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">{t('rides.maxPrice')}:</span>
              <input
                type="number"
                min={20}
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Any"
                className="w-20 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={fuelType}
                onChange={(e) => setFuelType(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="all">{t('rides.fuelFilter')}: All</option>
                <option value="ev">Electric (EV)</option>
                <option value="hybrid">Hybrid</option>
                <option value="petrol">Petrol</option>
                <option value="diesel">Diesel</option>
              </select>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => setVerifiedOnly(e.target.checked)}
                className="rounded border-slate-300 text-teal-600"
              />
              {t('rides.verifiedOnly')}
            </label>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400">{t('rides.sortBy')}:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="best_match">{t('rides.sortBest')}</option>
              <option value="lowest_price">{t('rides.sortPrice')}</option>
              <option value="earliest_departure">{t('rides.sortTime')}</option>
              <option value="highest_rated">{t('rides.sortRating')}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Split: Matched Rides List + Interactive OpenStreetMap */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-44 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
                />
              ))}
            </div>
          ) : rides.length === 0 ? (
            <div className="p-10 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center">
              <p className="text-base font-semibold text-slate-900 dark:text-white">{t('rides.noRides')}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t('rides.noRidesSub')}</p>
              <button
                onClick={resetFilters}
                className="mt-4 px-4 py-2 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
              >
                {t('rides.clearFilters')}
              </button>
            </div>
          ) : (
            rides.map((ride) => {
              const isSelected = ride._id === selectedRideId;
              return (
                <div
                  key={ride._id}
                  onClick={() => setSelectedRideId(ride._id)}
                  className={`p-5 rounded-2xl border transition-colors cursor-pointer bg-white dark:bg-slate-900 ${
                    isSelected
                      ? 'border-teal-600 dark:border-teal-500'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <div className="font-mono tabular-nums flex items-center gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {ride.departureDate} · {ride.departureTime}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{ride.distanceKm} km</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" /> ~{ride.estimatedMinutes}m
                      </span>
                    </div>
                    {ride.match && (
                      <div className="font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400">
                        {t('rides.matchScore')}: {ride.match.totalScore}/100
                      </div>
                    )}
                  </div>

                  <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-2">
                    {ride.origin.name} → {ride.destination.name}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {ride.origin.address} → {ride.destination.address}
                  </p>

                  {/* Transparent Match Score Breakdown */}
                  {ride.match && (
                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      <span>
                        {t('rides.routePts')}: {ride.match.routeScore}/50
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t('rides.timePts')}: {ride.match.timeScore}/30
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {t('rides.seatsPts')}: {ride.match.seatScore}/20
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-teal-700 dark:text-teal-400">-{ride.co2SavedKg} kg CO₂</span>
                    </div>
                  )}

                  {/* Driver & Vehicle Row */}
                  <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      {ride.driver?.avatarUrl ? (
                        <img
                          src={ride.driver.avatarUrl}
                          alt={ride.driver.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-700 dark:text-slate-200">
                          {ride.driver?.name?.slice(0, 2).toUpperCase() || 'DR'}
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                          <span>{ride.driver?.name}</span>
                          {(ride.driver?.verifiedStatus === 'approved' || ride.driver?.verifiedStatus === 'verified') && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400">
                              <UserCheck className="w-3.5 h-3.5" /> Verified
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                            {ride.driver?.ratingAverage?.toFixed(1)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {ride.vehicle ? `${ride.vehicle.make} ${ride.vehicle.model} (${ride.vehicle.fuelType.toUpperCase()})` : 'Sedan'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {ride.availableSeats} {t('rides.seatsLeft')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                          ₹{ride.pricePerSeat}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{t('rides.perSeat')}</div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDriverModal(ride);
                        }}
                        className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        {t('rides.viewDriver')}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openBookingModal(ride);
                        }}
                        className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                      >
                        {t('rides.bookSeat')}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Sticky Live Map Column */}
        <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                {t('rides.pickOnMap')}
              </span>
              <div className="flex gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPickStage('pickup')}
                  className={`px-2 py-1 rounded-md font-medium cursor-pointer ${
                    pickStage === 'pickup' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                  }`}
                >
                  Set A (Pickup)
                </button>
                <button
                  type="button"
                  onClick={() => setPickStage('dest')}
                  className={`px-2 py-1 rounded-md font-medium cursor-pointer ${
                    pickStage === 'dest' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                  }`}
                >
                  Set B (Drop)
                </button>
              </div>
            </div>

            <LiveMap
              heightClass="h-80 sm:h-96"
              origin={pickupPoint}
              destination={destPoint}
              rides={rides}
              selectedRideId={selectedRideId}
              interactivePick
              onMapPick={handleMapPick}
              onSelectRide={(id) => setSelectedRideId(id)}
            />

            <div className="mt-3">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2">
                {t('rides.presetHubs')} ({pickStage === 'pickup' ? 'Sets Pickup A' : 'Sets Drop B'}):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_HUBS.slice(0, 6).map((hub) => (
                  <button
                    key={hub.name}
                    type="button"
                    onClick={() => {
                      if (pickStage === 'pickup') {
                        setPickupPoint(hub);
                        setPickupText(hub.name);
                        setPickStage('dest');
                      } else {
                        setDestPoint(hub);
                        setDestinationText(hub.name);
                        setPickStage('pickup');
                      }
                    }}
                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-teal-500 text-[11px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    {hub.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Driver Info & Community Reviews Modal */}
      {driverModalRide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl relative max-h-[85vh] overflow-y-auto">
            <button
              onClick={() => setDriverModalRide(null)}
              className="absolute right-4 top-4 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-4">
              {driverModalRide.driver?.avatarUrl ? (
                <img
                  src={driverModalRide.driver.avatarUrl}
                  alt={driverModalRide.driver.name}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-full object-cover"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center font-bold">
                  {driverModalRide.driver?.name?.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{driverModalRide.driver?.name}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {driverModalRide.driver?.verifiedStatus === 'approved' ||
                  driverModalRide.driver?.verifiedStatus === 'verified'
                    ? 'Verified Driver'
                    : 'Verification Pending'}{' '}
                  · {driverModalRide.driver?.totalTrips} trips ·{' '}
                  {driverModalRide.driver?.ratingCount ? `${driverModalRide.driver.ratingAverage?.toFixed(1)} ★ (${driverModalRide.driver.ratingCount} reviews)` : 'New driver'}
                </p>
              </div>
            </div>
            {driverModalRide.driver?.bio && (
              <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {driverModalRide.driver.bio}
              </p>
            )}
            {driverModalRide.vehicle && (
              <div className="mt-4 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-700 dark:text-slate-300">
                Vehicle: <strong>{driverModalRide.vehicle.make} {driverModalRide.vehicle.model}</strong> ·{' '}
                {driverModalRide.vehicle.color} · Plate{' '}
                <span className="font-mono">{driverModalRide.vehicle.plateNumber}</span>
              </div>
            )}

            <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Recent Reviews</h4>
              {driverReviews.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">No written reviews yet.</p>
              ) : (
                <div className="space-y-3">
                  {driverReviews.map((rv) => (
                    <div key={rv._id} className="pb-3 border-b border-slate-100 dark:border-slate-800 last:border-0">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{rv.reviewerName}</span>
                        <span className="font-mono text-amber-500">{'★'.repeat(rv.rating)}</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{rv.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Booking Checkout Modal with Server Coupon Validation */}
      {bookingRide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl relative my-8">
            <button
              onClick={() => setBookingRide(null)}
              className="absolute right-4 top-4 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h3 className="text-xl font-bold text-slate-900 dark:text-white">{t('booking.title')}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {bookingRide.origin.name} → {bookingRide.destination.name} · {bookingRide.departureDate} at{' '}
              {bookingRide.departureTime}
            </p>

            <form onSubmit={handleConfirmBooking} className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('booking.seatsToBook')}
                  </label>
                  <select
                    value={seatsToBook}
                    onChange={(e) => {
                      setSeatsToBook(Number(e.target.value));
                      setCouponApplied(null);
                    }}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {Array.from({ length: bookingRide.availableSeats }, (_, idx) => idx + 1).map((n) => (
                      <option key={n} value={n}>
                        {n} seat(s)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t('booking.pickupNote')}
                  </label>
                  <input
                    type="text"
                    value={pickupNote}
                    onChange={(e) => setPickupNote(e.target.value)}
                    placeholder={t('booking.pickupNotePlaceholder')}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Coupon Input */}
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t('booking.couponLabel')}
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder={t('booking.couponPlaceholder')}
                      className="w-full pl-9 pr-3 py-2 text-sm font-mono uppercase rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleValidateCoupon()}
                    className="px-4 py-2 rounded-lg border border-teal-600 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-xs font-semibold cursor-pointer"
                  >
                    {t('booking.applyCoupon')}
                  </button>
                </div>
                {couponError && <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">{couponError}</p>}
                {couponApplied && (
                  <p className="text-xs text-teal-700 dark:text-teal-400 mt-1 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {couponApplied.code} applied (-₹{couponApplied.discountAmount})
                  </p>
                )}
              </div>

              {/* Points & Referral Credits */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      disabled={(user?.rewardPoints || 0) < 10}
                      checked={redeemPoints}
                      onChange={(e) => setRedeemPoints(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600"
                    />
                    {t('booking.redeemPoints')} ({user?.rewardPoints || 0} pts available)
                  </span>
                  <span className="font-mono text-teal-700 dark:text-teal-400">-₹{pointsDiscount}</span>
                </label>

                <label className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      disabled={(user?.walletCredits || 0) <= 0}
                      checked={useCredits}
                      onChange={(e) => setUseCredits(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600"
                    />
                    {t('booking.useCredits')} (₹{user?.walletCredits || 0} available)
                  </span>
                  <span className="font-mono text-teal-700 dark:text-teal-400">-₹{creditsApplied}</span>
                </label>
              </div>

              {/* Fare Breakdown */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-2 text-xs font-mono tabular-nums">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>{t('booking.originalFare')}</span>
                  <span>₹{originalFare}</span>
                </div>
                {couponDiscount > 0 && (
                  <div className="flex justify-between text-teal-700 dark:text-teal-400">
                    <span>{t('booking.couponDiscount')} ({couponApplied?.code})</span>
                    <span>-₹{couponDiscount}</span>
                  </div>
                )}
                {pointsDiscount > 0 && (
                  <div className="flex justify-between text-teal-700 dark:text-teal-400">
                    <span>{t('booking.pointsDiscount')} ({pointsUsed} pts)</span>
                    <span>-₹{pointsDiscount}</span>
                  </div>
                )}
                {creditsApplied > 0 && (
                  <div className="flex justify-between text-teal-700 dark:text-teal-400">
                    <span>{t('booking.creditsApplied')}</span>
                    <span>-₹{creditsApplied}</span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between text-sm font-bold text-slate-900 dark:text-white">
                  <span>{t('booking.finalPayable')}</span>
                  <span>₹{finalPayable}</span>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setBookingRide(null)}
                  className="flex-1 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  {t('booking.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submittingBooking}
                  className="flex-1 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {submittingBooking && <Loader2 className="w-4 h-4 animate-spin" />}
                  {t('booking.confirmBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
