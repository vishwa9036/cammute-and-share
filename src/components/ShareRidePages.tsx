import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Bike,
  Calendar,
  CarFront,
  CheckCircle2,
  Clock,
  Compass,
  Filter,
  Info,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  Star,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { PRESET_HUBS } from '../lib/hubs';
import { PageView, Ride } from '../types';

type ShareSortOption = 'lowest_price' | 'departure_time' | 'available_seats';
type ShareVehicleFilter = 'all' | 'bike' | 'cab';

interface ShareRideSearchPageProps {
  mode: 'bike' | 'car';
  onNavigate: (page: PageView) => void;
}

function SeatDotsIndicator({ available, total }: { available: number; total: number }) {
  const safeTotal = Math.max(1, Math.min(6, total));
  const safeAvail = Math.max(0, Math.min(safeTotal, available));
  return (
    <div className="flex items-center gap-1" aria-label={`${available} of ${total} seats available`}>
      {Array.from({ length: safeTotal }).map((_, idx) => {
        const isFree = idx < safeAvail;
        return (
          <span
            key={idx}
            className={`w-2.5 h-2.5 rounded-sm border ${
              isFree
                ? 'bg-[#F9C935] border-neutral-950 dark:border-[#F9C935]'
                : 'bg-neutral-200 dark:bg-neutral-800 border-neutral-300 dark:border-neutral-700'
            }`}
          />
        );
      })}
    </div>
  );
}

function ShareRideSearchView({ mode, onNavigate }: ShareRideSearchPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const isBike = mode === 'bike';

  // Search form fields
  const [pickup, setPickup] = useState('');
  const [destination, setDestination] = useState('');
  const [travelDate, setTravelDate] = useState('');
  const [departureTime, setDepartureTime] = useState('');
  const [passengers, setPassengers] = useState<number>(1);

  // Results & filters
  const [rides, setRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasSearched, setHasSearched] = useState(false);
  const [sortBy, setSortBy] = useState<ShareSortOption>('lowest_price');
  const [minSeatsFilter, setMinSeatsFilter] = useState<number>(1);
  const [vehicleFilter, setVehicleFilter] = useState<ShareVehicleFilter>(isBike ? 'bike' : 'cab');

  // Transparent Phase 4B preview modal (no fake bookings created)
  const [previewRide, setPreviewRide] = useState<Ride | null>(null);

  useEffect(() => {
    setPassengers(1);
    setVehicleFilter(isBike ? 'bike' : 'cab');
    setMinSeatsFilter(1);
  }, [isBike]);

  const fetchSharedRides = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (pickup.trim()) qs.set('pickup', pickup.trim());
      if (destination.trim()) qs.set('destination', destination.trim());
      if (travelDate) qs.set('date', travelDate);
      if (departureTime) qs.set('time', departureTime);
      qs.set('passengers', String(isBike ? 1 : passengers));
      if (vehicleFilter !== 'all') {
        qs.set('vehicleType', vehicleFilter);
      }
      if (sortBy === 'lowest_price') qs.set('sortBy', 'lowest_price');
      if (sortBy === 'departure_time') qs.set('sortBy', 'earliest_departure');

      const res = await apiRequest<{ rides: Ride[] }>(`/api/rides?${qs.toString()}`);
      // Restrict Share Seat list to Bike & Car/Cab rides (exclude 3-wheeler Auto unless explicitly shown elsewhere)
      const shareEligible = (res.rides || []).filter((r) => {
        const vt = r.vehicle?.vehicleType || 'cab';
        return vt === 'bike' || vt === 'cab';
      });
      setRides(shareEligible);
    } catch (err: any) {
      showToast(err.message || 'Unable to load shared rides right now.', 'error');
      setRides([]);
    } finally {
      setLoading(false);
    }
  }, [pickup, destination, travelDate, departureTime, isBike, passengers, vehicleFilter, sortBy, showToast]);

  useEffect(() => {
    fetchSharedRides();
  }, [fetchSharedRides]);

  const displayedRides = useMemo(() => {
    const filtered = rides.filter((r) => {
      if (r.availableSeats < minSeatsFilter) return false;
      if (vehicleFilter !== 'all' && (r.vehicle?.vehicleType || 'cab') !== vehicleFilter) return false;
      return true;
    });

    const sorted = [...filtered];
    if (sortBy === 'lowest_price') {
      sorted.sort((a, b) => a.pricePerSeat - b.pricePerSeat);
    } else if (sortBy === 'departure_time') {
      sorted.sort((a, b) =>
        `${a.departureDate} ${a.departureTime}`.localeCompare(`${b.departureDate} ${b.departureTime}`)
      );
    } else if (sortBy === 'available_seats') {
      sorted.sort((a, b) => b.availableSeats - a.availableSeats);
    }
    return sorted;
  }, [rides, minSeatsFilter, vehicleFilter, sortBy]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pickup.trim() && destination.trim() && pickup.trim().toLowerCase() === destination.trim().toLowerCase()) {
      showToast('Pickup location and destination must be different.', 'error');
      return;
    }
    setHasSearched(true);
    fetchSharedRides();
  };

  const handleSwapLocations = () => {
    setPickup(destination);
    setDestination(pickup);
  };

  const handleResetFilters = () => {
    setPickup('');
    setDestination('');
    setTravelDate('');
    setDepartureTime('');
    setPassengers(1);
    setMinSeatsFilter(1);
    setVehicleFilter(isBike ? 'bike' : 'cab');
    setSortBy('lowest_price');
    setHasSearched(false);
  };

  return (
    <div className="bg-white dark:bg-neutral-950 py-8 sm:py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
        {/* Top Header + Bike / Car Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 border-b border-neutral-200 dark:border-neutral-800 pb-6">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-950 dark:text-[#F9C935] mb-2">
              <span className="w-2 h-2 bg-[#F9C935] inline-block" aria-hidden="true" />
              Share Seat Commute
            </p>
            <h1
              className="text-3xl sm:text-4xl font-extrabold tracking-tight text-neutral-950 dark:text-white flex items-center gap-3"
              style={{ textWrap: 'balance' } as React.CSSProperties}
            >
              {isBike ? (
                <Bike className="w-8 h-8 text-[#eab308] shrink-0" />
              ) : (
                <CarFront className="w-8 h-8 text-[#eab308] shrink-0" />
              )}
              <span>{isBike ? 'Bike Share' : 'Car Share'}</span>
            </h1>
            <p className="mt-2 text-sm sm:text-base text-neutral-600 dark:text-neutral-300 leading-relaxed">
              {isBike
                ? 'One additional passenger can join an eligible two-wheeler journey along the same corridor, with verified riders and helmet safety rules.'
                : 'Share available seats on verified car journeys heading along your corridor, with transparent seat availability and per-passenger fare estimates.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
            <div
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800"
              role="navigation"
              aria-label="Switch Share Seat Mode"
            >
              <button
                type="button"
                onClick={() => onNavigate('bike-share')}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isBike
                    ? 'bg-[#F9C935] text-neutral-950 shadow-sm'
                    : 'text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                <Bike className="w-3.5 h-3.5" />
                <span>Bike Share</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('car-share')}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  !isBike
                    ? 'bg-[#F9C935] text-neutral-950 shadow-sm'
                    : 'text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                }`}
              >
                <CarFront className="w-3.5 h-3.5" />
                <span>Car Share</span>
              </button>
            </div>

            {user?.role === 'driver' && (
              <button
                type="button"
                onClick={() => onNavigate('driver-dashboard')}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-neutral-950 dark:bg-neutral-800 hover:bg-neutral-800 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Publish Shared Ride
              </button>
            )}
          </div>
        </div>

        {/* Rule Callout Banner */}
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-amber-50/60 dark:bg-neutral-900 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F9C935] text-neutral-950 flex items-center justify-center shrink-0">
              <Info className="w-5 h-5" />
            </div>
            <div className="text-xs sm:text-sm text-neutral-800 dark:text-neutral-200 space-y-0.5">
              <p className="font-extrabold text-neutral-950 dark:text-white">
                {isBike
                  ? 'Single Pillion Capacity Rule (Max 1 Additional Passenger)'
                  : 'Verified Multi-Seat Carpool & Per-Passenger Fare Preview'}
              </p>
              <p className="text-xs text-neutral-600 dark:text-neutral-400">
                {isBike
                  ? 'Legal two-wheeler safety permits only one co-rider per journey. Both rider and pillion require helmets and verified pickup points.'
                  : 'Real rides below show live driver seat availability and per-passenger fare when verified drivers are online. Live share-seat booking checkout unlocks in Phase 4B.'}
              </p>
            </div>
          </div>
          <span className="text-xs font-mono font-bold text-neutral-950 dark:text-[#F9C935] whitespace-nowrap shrink-0">
            {isBike ? '1 Seat Max · Verified Riders' : '1–6 Seats · Live Availability'}
          </span>
        </div>

        {/* Search Form + Results Split */}
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Dedicated Bike / Car Share Search Form */}
          <form
            onSubmit={handleSearchSubmit}
            className="lg:col-span-4 rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 sm:p-6 shadow-[5px_5px_0px_0px_#F9C935] space-y-4"
          >
            <h2 className="text-base font-extrabold text-neutral-950 dark:text-white">
              {isBike ? 'Search Bike Share Journeys' : 'Search Car Share Journeys'}
            </h2>

            <div>
              <label
                htmlFor="share-pickup"
                className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1"
              >
                Pickup Location
              </label>
              <div className="relative flex items-center">
                <MapPin className="w-4 h-4 text-neutral-950 dark:text-[#F9C935] absolute left-3 pointer-events-none" />
                <input
                  id="share-pickup"
                  type="text"
                  list="share-hubs-datalist"
                  value={pickup}
                  onChange={(e) => setPickup(e.target.value)}
                  placeholder="Enter pickup hub or area"
                  className="w-full min-h-[44px] pl-9 pr-10 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white placeholder:text-neutral-400"
                />
                <button
                  type="button"
                  onClick={handleSwapLocations}
                  aria-label="Swap pickup and destination"
                  className="absolute right-2 p-1.5 rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 cursor-pointer"
                >
                  <ArrowUpDown className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="share-destination"
                className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1"
              >
                Destination
              </label>
              <div className="relative flex items-center">
                <Compass className="w-4 h-4 text-amber-600 dark:text-[#F9C935] absolute left-3 pointer-events-none" />
                <input
                  id="share-destination"
                  type="text"
                  list="share-hubs-datalist"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="Enter drop location"
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white placeholder:text-neutral-400"
                />
              </div>
            </div>

            <datalist id="share-hubs-datalist">
              {PRESET_HUBS.map((h) => (
                <option key={h.name} value={h.name} />
              ))}
            </datalist>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="share-date"
                  className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1"
                >
                  Travel Date
                </label>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-3.5 pointer-events-none" />
                  <input
                    id="share-date"
                    type="date"
                    value={travelDate}
                    onChange={(e) => setTravelDate(e.target.value)}
                    className="w-full min-h-[44px] pl-8 pr-2 py-2 text-xs sm:text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="share-time"
                  className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1"
                >
                  Departure Time
                </label>
                <div className="relative">
                  <Clock className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-3.5 pointer-events-none" />
                  <input
                    id="share-time"
                    type="time"
                    value={departureTime}
                    onChange={(e) => setDepartureTime(e.target.value)}
                    className="w-full min-h-[44px] pl-8 pr-2 py-2 text-xs sm:text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                  />
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="share-passengers"
                className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1"
              >
                Number of Passengers
              </label>
              <div className="relative">
                <Users className="w-4 h-4 text-neutral-500 absolute left-3 top-3.5 pointer-events-none" />
                {isBike ? (
                  <select
                    id="share-passengers"
                    value={1}
                    disabled
                    aria-describedby="bike-seat-rule-note"
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 text-neutral-950 dark:text-white opacity-90"
                  >
                    <option value={1}>1 Passenger (Max 1 allowed)</option>
                  </select>
                ) : (
                  <select
                    id="share-passengers"
                    value={passengers}
                    onChange={(e) => setPassengers(Number(e.target.value))}
                    className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'Passenger' : 'Passengers'}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {isBike && (
                <p id="bike-seat-rule-note" className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-1">
                  One additional passenger can join an eligible bike journey.
                </p>
              )}
            </div>

            <div className="pt-1 flex flex-col gap-2">
              <button
                type="submit"
                className="w-full min-h-[46px] px-5 py-3 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Search className="w-4 h-4" />
                <span>{isBike ? 'Search Bike Shares' : 'Search Car Shares'}</span>
              </button>
              {(pickup || destination || travelDate || departureTime || hasSearched) && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="w-full py-2 text-xs font-semibold text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                >
                  Reset Search Criteria
                </button>
              )}
            </div>
          </form>

          {/* Right Column: Share Ride Results UI & Filters */}
          <div className="lg:col-span-8 space-y-5">
            {/* Filter Bar */}
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs font-bold text-neutral-950 dark:text-white">
                <Filter className="w-4 h-4 text-[#eab308]" />
                <span>Filter &amp; Sort Shared Rides</span>
                <span className="font-mono text-neutral-500 dark:text-neutral-400">
                  ({displayedRides.length} found)
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  aria-label="Sort shared rides"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as ShareSortOption)}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white cursor-pointer"
                >
                  <option value="lowest_price">Sort: Lowest Price</option>
                  <option value="departure_time">Sort: Departure Time</option>
                  <option value="available_seats">Sort: Available Seats</option>
                </select>

                <select
                  aria-label="Filter by minimum available seats"
                  value={minSeatsFilter}
                  onChange={(e) => setMinSeatsFilter(Number(e.target.value))}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white cursor-pointer"
                >
                  <option value={1}>Seats: 1+ open</option>
                  {!isBike && (
                    <>
                      <option value={2}>Seats: 2+ open</option>
                      <option value={3}>Seats: 3+ open</option>
                      <option value={4}>Seats: 4+ open</option>
                    </>
                  )}
                </select>

                <select
                  aria-label="Filter by vehicle type"
                  value={vehicleFilter}
                  onChange={(e) => setVehicleFilter(e.target.value as ShareVehicleFilter)}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-neutral-900 dark:text-white cursor-pointer"
                >
                  <option value="all">Vehicle: All Share Modes</option>
                  <option value="bike">Vehicle: Bike</option>
                  <option value="cab">Vehicle: Car</option>
                </select>
              </div>
            </div>

            {/* Loading / Empty / Populated Results */}
            {loading ? (
              <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-10 text-center space-y-3">
                <Loader2 className="w-6 h-6 animate-spin text-[#eab308] mx-auto" />
                <p className="text-sm font-medium text-neutral-600 dark:text-neutral-300">
                  Checking real database for eligible shared journeys...
                </p>
              </div>
            ) : displayedRides.length === 0 ? (
              <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-8 sm:p-10 text-center space-y-4">
                <div className="w-12 h-12 rounded-xl bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-[#F9C935] flex items-center justify-center mx-auto">
                  {isBike ? <Bike className="w-6 h-6" /> : <CarFront className="w-6 h-6" />}
                </div>
                <div className="max-w-md mx-auto space-y-1.5">
                  <h3 className="text-base font-extrabold text-neutral-950 dark:text-white">
                    No matching {isBike ? 'Bike Share' : 'Car Share'} rides live right now
                  </h3>
                  <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
                    Only real rides from verified, online drivers are shown here. Try switching vehicle filter to All Share Modes, clearing route filters, or check back as drivers publish new trips.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-3 pt-1">
                  {vehicleFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setVehicleFilter('all')}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-extrabold cursor-pointer"
                    >
                      Show All Share Vehicles
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigate('find-rides')}
                    className="min-h-[40px] px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                  >
                    Browse Regular Rides
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {displayedRides.map((ride) => {
                  const vType = ride.vehicle?.vehicleType === 'bike' ? 'Bike' : 'Car';
                  const hasRatings = (ride.driver?.ratingCount || 0) > 0;
                  const isVerified =
                    ride.driver?.verifiedStatus === 'approved' || ride.driver?.verifiedStatus === 'verified';

                  return (
                    <article
                      key={ride._id}
                      className="rounded-2xl border-2 border-neutral-200 dark:border-neutral-800 hover:border-neutral-950 dark:hover:border-[#F9C935] bg-white dark:bg-neutral-900 p-5 transition-colors"
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
                        {/* Left: Driver, Vehicle & Route Info */}
                        <div className="space-y-3 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-600 dark:text-neutral-300">
                            <span className="font-extrabold text-neutral-950 dark:text-white text-sm">
                              {ride.driver?.name || 'Verified Driver'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums font-semibold">
                              <Star className="w-3.5 h-3.5 text-[#eab308] fill-[#eab308]" />
                              {hasRatings ? ride.driver!.ratingAverage.toFixed(1) : 'New'}
                            </span>
                            {isVerified && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  Verified
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-neutral-800 dark:text-neutral-200">
                              {vType === 'Bike' ? (
                                <Bike className="w-3.5 h-3.5 text-[#eab308]" />
                              ) : (
                                <CarFront className="w-3.5 h-3.5 text-[#eab308]" />
                              )}
                              {vType}
                              {ride.vehicle?.model ? ` (${ride.vehicle.model})` : ''}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-base font-extrabold text-neutral-950 dark:text-white">
                            <span>{ride.origin.name}</span>
                            <ArrowRight className="w-4 h-4 text-[#eab308] shrink-0" />
                            <span>{ride.destination.name}</span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-neutral-600 dark:text-neutral-300 font-mono tabular-nums">
                            <span className="inline-flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-neutral-400" />
                              {ride.departureDate}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-neutral-400" />
                              {ride.departureTime}
                            </span>
                            <span>Est. ~{ride.estimatedMinutes} min</span>
                            <span>{ride.distanceKm} km</span>
                          </div>
                        </div>

                        {/* Right: Seat Availability, Fare & CTA */}
                        <div className="flex sm:flex-row md:flex-col items-center md:items-end justify-between gap-3 pt-3 md:pt-0 border-t md:border-t-0 border-neutral-100 dark:border-neutral-800 shrink-0">
                          <div className="text-left md:text-right">
                            <span className="block text-[11px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
                              Est. per passenger
                            </span>
                            <span className="text-2xl font-extrabold font-mono tabular-nums text-neutral-950 dark:text-[#F9C935]">
                              ₹{ride.pricePerSeat}
                            </span>
                          </div>

                          <div className="flex flex-col items-end gap-1.5">
                            <div className="flex items-center gap-2">
                              <SeatDotsIndicator available={ride.availableSeats} total={ride.totalSeats} />
                              <span className="text-xs font-mono font-bold text-neutral-800 dark:text-neutral-200 tabular-nums">
                                {ride.availableSeats} / {ride.totalSeats} left
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setPreviewRide(ride)}
                              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-extrabold whitespace-nowrap cursor-pointer"
                            >
                              Request Seat (Phase 4B)
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Honest Phase 4A Preview Modal (No fake booking creation) */}
      {previewRide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 shadow-2xl relative space-y-4">
            <button
              type="button"
              onClick={() => setPreviewRide(null)}
              aria-label="Close preview"
              className="absolute right-4 top-4 p-1 rounded-lg text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-[#F9C935]">
              <CheckCircle2 className="w-4 h-4" />
              <span>Share Seat Preview · Phase 4A</span>
            </div>

            <h3 className="text-lg font-extrabold text-neutral-950 dark:text-white">
              {previewRide.origin.name} → {previewRide.destination.name}
            </h3>

            <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-200 dark:border-neutral-800 space-y-2 text-xs font-mono tabular-nums">
              <div className="flex justify-between">
                <span className="text-neutral-500">Driver</span>
                <span className="font-bold text-neutral-950 dark:text-white">
                  {previewRide.driver?.name || 'Verified Driver'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Departure</span>
                <span className="font-bold text-neutral-950 dark:text-white">
                  {previewRide.departureDate} · {previewRide.departureTime}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Available Seats</span>
                <span className="font-bold text-neutral-950 dark:text-white">
                  {previewRide.availableSeats} of {previewRide.totalSeats}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-500">Est. Fare / Passenger</span>
                <span className="font-extrabold text-neutral-950 dark:text-[#F9C935]">
                  ₹{previewRide.pricePerSeat}
                </span>
              </div>
            </div>

            <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
              Live share-seat booking requests, driver seat approval, and automatic fare splitting are scheduled for{' '}
              <strong>Phase 4B</strong>. No booking has been submitted yet.
            </p>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPreviewRide(null)}
                className="flex-1 min-h-[42px] rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-extrabold cursor-pointer"
              >
                Got It
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewRide(null);
                  onNavigate('find-rides');
                }}
                className="flex-1 min-h-[42px] rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white cursor-pointer"
              >
                Open Find Rides
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function BikeSharePage({ onNavigate }: { onNavigate: (page: PageView) => void }) {
  return <ShareRideSearchView mode="bike" onNavigate={onNavigate} />;
}

export function CarSharePage({ onNavigate }: { onNavigate: (page: PageView) => void }) {
  return <ShareRideSearchView mode="car" onNavigate={onNavigate} />;
}
