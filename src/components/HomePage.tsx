import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpDown,
  Bike,
  Calendar,
  CalendarClock,
  CarFront,
  Check,
  Clock,
  Compass,
  MapPin,
  Navigation,
  PhoneCall,
  Route,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { PRESET_HUBS } from '../lib/hubs';
import { GeoPoint, PageView, Ride, ShareVehicleMode, VehicleMode } from '../types';
import { LiveMap } from './LiveMap';

interface HomePageProps {
  onNavigate: (page: PageView) => void;
  onOpenShareSeat?: (mode: ShareVehicleMode) => void;
  onQuickSearch: (params: {
    pickup: string;
    destination: string;
    date: string;
    passengers: number;
    vehicleMode: VehicleMode;
  }) => void;
}

interface VehicleOptionSpec {
  id: VehicleMode;
  image: string;
  alt: string;
  maxSeats: number;
  baseFare: number;
  perKmRate: number;
  placeholderRange: string;
}

const VEHICLE_OPTIONS: VehicleOptionSpec[] = [
  {
    id: 'bike',
    image: '/src/assets/images/vehicle_bike_card_1797254522579.jpg',
    alt: 'Yellow and black commuter motorcycle illustration',
    maxSeats: 1,
    baseFare: 20,
    perKmRate: 6,
    placeholderRange: '₹35–₹65',
  },
  {
    id: 'auto',
    image: '/src/assets/images/vehicle_auto_card_1797254523571.jpg',
    alt: 'Yellow and black electric auto-rickshaw illustration',
    maxSeats: 3,
    baseFare: 30,
    perKmRate: 11,
    placeholderRange: '₹65–₹120',
  },
  {
    id: 'cab',
    image: '/src/assets/images/vehicle_cab_card_1797254522586.jpg',
    alt: 'Black and yellow compact sedan cab illustration',
    maxSeats: 4,
    baseFare: 50,
    perKmRate: 15,
    placeholderRange: '₹120–₹210',
  },
];

function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return Math.round(2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)) * 10) / 10;
}

function findMatchingHub(query: string): GeoPoint | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  return (
    PRESET_HUBS.find(
      (h) => h.name.toLowerCase().includes(q) || q.includes(h.name.toLowerCase().split(' ')[0])
    ) || null
  );
}

export function HomePage({ onNavigate, onOpenShareSeat, onQuickSearch }: HomePageProps) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const pickupInputRef = useRef<HTMLInputElement | null>(null);
  const destInputRef = useRef<HTMLInputElement | null>(null);
  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const bookingSectionRef = useRef<HTMLElement | null>(null);

  const [pickup, setPickup] = useState('');
  const [destination, setDestination] = useState('');
  const [date, setDate] = useState('');
  const [passengers, setPassengers] = useState(1);
  const [vehicleMode, setVehicleMode] = useState<VehicleMode>('auto');
  const [formError, setFormError] = useState<string | null>(null);

  const [pickupPoint, setPickupPoint] = useState<GeoPoint | null>(null);
  const [destPoint, setDestPoint] = useState<GeoPoint | null>(null);
  const [mapPickStage, setMapPickStage] = useState<'pickup' | 'dest'>('pickup');
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [failedVehicleImgs, setFailedVehicleImgs] = useState<Record<string, boolean>>({});

  const [availableRides, setAvailableRides] = useState<Ride[]>([]);
  const [selectedRideId, setSelectedRideId] = useState<string | null>(null);
  const [ridesLoaded, setRidesLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<{ rides: Ride[] }>('/api/rides')
      .then((res) => {
        if (!active) return;
        const list = res.rides || [];
        setAvailableRides(list);
        if (list.length > 0) setSelectedRideId(list[0]._id);
      })
      .catch(() => {
        // Keep empty if backend unavailable
      })
      .finally(() => {
        if (active) setRidesLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const resolvedPickup = useMemo(
    () => pickupPoint || findMatchingHub(pickup),
    [pickupPoint, pickup]
  );
  const resolvedDest = useMemo(
    () => destPoint || findMatchingHub(destination),
    [destPoint, destination]
  );

  const corridorDistanceKm = useMemo(() => {
    if (!resolvedPickup || !resolvedDest) return null;
    const km = haversineKm(resolvedPickup, resolvedDest);
    return km > 0 ? km : null;
  }, [resolvedPickup, resolvedDest]);

  const matchingRealRide = useMemo(() => {
    if (!ridesLoaded || availableRides.length === 0) return null;
    const pLower = pickup.trim().toLowerCase();
    const dLower = destination.trim().toLowerCase();
    if (!pLower && !dLower) return null;

    return (
      availableRides.find((ride) => {
        const originText = `${ride.origin.name} ${ride.origin.address || ''}`.toLowerCase();
        const destText = `${ride.destination.name} ${ride.destination.address || ''}`.toLowerCase();
        const matchesPickup = !pLower || originText.includes(pLower) || pLower.includes(ride.origin.name.toLowerCase().split(' ')[0]);
        const matchesDest = !dLower || destText.includes(dLower) || dLower.includes(ride.destination.name.toLowerCase().split(' ')[0]);
        return matchesPickup && matchesDest;
      }) || null
    );
  }, [availableRides, pickup, destination, ridesLoaded]);

  const handleVehicleSelect = (mode: VehicleMode) => {
    setVehicleMode(mode);
    const spec = VEHICLE_OPTIONS.find((v) => v.id === mode);
    if (spec && passengers > spec.maxSeats) {
      setPassengers(spec.maxSeats);
    }
  };

  const handleSwapLocations = () => {
    setPickup(destination);
    setDestination(pickup);
    setPickupPoint(destPoint);
    setDestPoint(pickupPoint);
    setFormError(null);
  };

  const handleMapPick = (lat: number, lng: number) => {
    const label = `Map Pin (${lat.toFixed(3)}, ${lng.toFixed(3)})`;
    setFormError(null);
    if (mapPickStage === 'pickup') {
      setPickupPoint({ name: label, lat, lng });
      setPickup(label);
      setMapPickStage('dest');
      showToast('Pickup pin set on map. Tap map again to set Destination.', 'info');
    } else {
      setDestPoint({ name: label, lat, lng });
      setDestination(label);
      setMapPickStage('pickup');
      showToast('Destination pin updated on live map preview.', 'success');
    }
  };

  const handlePopularHubClick = (hub: GeoPoint) => {
    setFormError(null);
    if (!pickup.trim()) {
      const defaultPickup = PRESET_HUBS.find((h) => h.name !== hub.name) || PRESET_HUBS[0];
      setPickup(defaultPickup.name);
      setPickupPoint(defaultPickup);
    }
    setDestination(hub.name);
    setDestPoint(hub);
    bookingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast(`Destination set to ${hub.name}`, 'info');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPickup = pickup.trim();
    const cleanDest = destination.trim();

    if (!cleanPickup) {
      const msg = 'Please enter a pickup location before booking.';
      setFormError(msg);
      showToast(msg, 'error');
      pickupInputRef.current?.focus();
      return;
    }

    if (!cleanDest) {
      const msg = 'Please enter a destination before booking.';
      setFormError(msg);
      showToast(msg, 'error');
      destInputRef.current?.focus();
      return;
    }

    if (cleanPickup.toLowerCase() === cleanDest.toLowerCase()) {
      const msg = 'Pickup location and destination must be different.';
      setFormError(msg);
      showToast(msg, 'error');
      destInputRef.current?.focus();
      return;
    }

    setFormError(null);
    onQuickSearch({
      pickup: cleanPickup,
      destination: cleanDest,
      date,
      passengers,
      vehicleMode,
    });
  };

  const renderVehicleIcon = (mode: VehicleMode) => {
    if (mode === 'bike') return <Bike className="w-4 h-4 shrink-0" />;
    if (mode === 'auto') return <Navigation className="w-4 h-4 shrink-0" />;
    return <CarFront className="w-4 h-4 shrink-0" />;
  };

  const computeEstimatedFare = (spec: VehicleOptionSpec): string => {
    if (!corridorDistanceKm) return spec.placeholderRange;
    const est = Math.round(spec.baseFare + corridorDistanceKm * spec.perKmRate);
    return `~₹${est}`;
  };

  return (
    <div className="bg-white dark:bg-neutral-950">
      {/* 1. Hero Section + Rapido-Inspired Booking Console */}
      <section
        ref={bookingSectionRef}
        className="relative border-b border-neutral-200 dark:border-neutral-800 bg-gradient-to-b from-amber-50/60 via-white to-white dark:from-neutral-900 dark:via-neutral-950 dark:to-neutral-950"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-12 lg:pt-12 lg:pb-16">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Column: Heading + Interactive Booking Form */}
            <div className="lg:col-span-6 space-y-6">
              <div>
                <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-950 dark:text-[#F9C935] mb-2">
                  <span className="w-2 h-2 bg-[#F9C935] inline-block" aria-hidden="true" />
                  {t('hero.eyebrow')}
                </p>
                <h1
                  className="text-3xl sm:text-5xl font-extrabold tracking-tight text-neutral-950 dark:text-white leading-[1.08]"
                  style={{ textWrap: 'balance' } as React.CSSProperties}
                >
                  {t('hero.title')}
                </h1>
                <p className="mt-3 text-sm sm:text-base text-neutral-600 dark:text-neutral-300 leading-relaxed max-w-xl">
                  {t('hero.subtitle')}
                </p>
              </div>

              {/* Booking Form Card */}
              <form
                onSubmit={handleSubmit}
                noValidate
                className="p-4 sm:p-6 rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-[6px_6px_0px_0px_#F9C935] space-y-4"
              >
                {/* Bike / Auto / Cab Quick Selector */}
                <div>
                  <span className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-2">
                    {t('vehicles.sectionTitle')}
                  </span>
                  <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('vehicles.sectionTitle')}>
                    {VEHICLE_OPTIONS.map((opt) => {
                      const active = vehicleMode === opt.id;
                      const label =
                        opt.id === 'bike'
                          ? t('vehicles.bikeName')
                          : opt.id === 'auto'
                            ? t('vehicles.autoName')
                            : t('vehicles.cabName');
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => handleVehicleSelect(opt.id)}
                          className={`min-h-[44px] px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                            active
                              ? 'bg-[#F9C935] border-neutral-950 text-neutral-950 shadow-sm'
                              : 'bg-neutral-50 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200 hover:border-neutral-400 dark:hover:border-neutral-500'
                          }`}
                        >
                          {renderVehicleIcon(opt.id)}
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Pickup & Destination Inputs with Swap */}
                <div className="space-y-3 relative">
                  <div>
                    <label
                      htmlFor="hero-pickup"
                      className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1"
                    >
                      {t('rides.pickup')}
                    </label>
                    <div className="relative flex items-center">
                      <MapPin className="w-4 h-4 text-neutral-950 dark:text-[#F9C935] absolute left-3.5 pointer-events-none" />
                      <input
                        ref={pickupInputRef}
                        id="hero-pickup"
                        type="text"
                        list="commute-hubs-list"
                        value={pickup}
                        onChange={(e) => {
                          setPickup(e.target.value);
                          setPickupPoint(null);
                          if (formError) setFormError(null);
                        }}
                        placeholder={t('hero.pickupPlaceholder')}
                        className="w-full min-h-[46px] pl-10 pr-12 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white placeholder:text-neutral-400"
                      />
                      <button
                        type="button"
                        onClick={handleSwapLocations}
                        aria-label="Swap pickup and destination"
                        title="Swap pickup and destination"
                        className="absolute right-2 p-2 rounded-lg text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-700 transition-colors cursor-pointer"
                      >
                        <ArrowUpDown className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="hero-destination"
                      className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1"
                    >
                      {t('rides.destination')}
                    </label>
                    <div className="relative flex items-center">
                      <Compass className="w-4 h-4 text-amber-600 dark:text-[#F9C935] absolute left-3.5 pointer-events-none" />
                      <input
                        ref={destInputRef}
                        id="hero-destination"
                        type="text"
                        list="commute-hubs-list"
                        value={destination}
                        onChange={(e) => {
                          setDestination(e.target.value);
                          setDestPoint(null);
                          if (formError) setFormError(null);
                        }}
                        placeholder={t('hero.destPlaceholder')}
                        className="w-full min-h-[46px] pl-10 pr-4 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white placeholder:text-neutral-400"
                      />
                    </div>
                  </div>

                  <datalist id="commute-hubs-list">
                    {PRESET_HUBS.map((hub) => (
                      <option key={hub.name} value={hub.name} />
                    ))}
                  </datalist>
                </div>

                {/* Date & Seats Row */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="hero-date"
                      className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1"
                    >
                      {t('hero.dateLabel')}
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-neutral-500 absolute left-3 top-3.5 pointer-events-none" />
                      <input
                        ref={dateInputRef}
                        id="hero-date"
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full min-h-[44px] pl-9 pr-2 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="hero-seats"
                      className="block text-xs font-semibold text-neutral-700 dark:text-neutral-300 mb-1"
                    >
                      {t('hero.seatsLabel')}
                    </label>
                    <div className="relative">
                      <Users className="w-4 h-4 text-neutral-500 absolute left-3 top-3.5 pointer-events-none" />
                      <select
                        id="hero-seats"
                        value={passengers}
                        onChange={(e) => setPassengers(Number(e.target.value))}
                        className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                      >
                        {Array.from(
                          { length: VEHICLE_OPTIONS.find((v) => v.id === vehicleMode)?.maxSeats || 4 },
                          (_, i) => i + 1
                        ).map((n) => (
                          <option key={n} value={n}>
                            {n} {n === 1 ? 'Seat' : 'Seats'}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Inline Validation Error */}
                {formError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Real Corridor Match Notice (only when real API ride data matches) */}
                {matchingRealRide && (
                  <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/30 text-xs text-neutral-900 dark:text-amber-100 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-700 dark:text-[#F9C935]" />
                      Real ride scheduled: Departs {matchingRealRide.departureTime} (~{matchingRealRide.estimatedMinutes} min trip)
                    </span>
                    <span className="font-mono font-bold">₹{matchingRealRide.pricePerSeat}/seat</span>
                  </div>
                )}

                {/* Primary CTA + Secondary Offer Ride */}
                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <button
                    type="submit"
                    className="flex-1 min-h-[48px] px-6 py-3 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-sm sm:text-base font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <span>{t('hero.searchBtn')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('offer-ride')}
                    className="min-h-[48px] px-5 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-950 dark:bg-neutral-800 hover:bg-neutral-800 dark:hover:bg-neutral-700 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {t('hero.ctaSecondary')}
                  </button>
                </div>
              </form>
            </div>

            {/* Right Column: Rapido-Inspired Hero Artwork */}
            <div className="lg:col-span-6">
              <div className="relative h-64 sm:h-80 lg:h-[520px] rounded-2xl overflow-hidden border-2 border-neutral-950 dark:border-neutral-800 bg-neutral-950">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_rapido_ride_1797254523486.jpg"
                    alt="Yellow and black motorbike taxi and cab commuting along a bright urban corridor"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-neutral-950 via-neutral-900 to-amber-950/60">
                    <div className="w-14 h-14 rounded-xl bg-[#F9C935] text-neutral-950 flex items-center justify-center mb-3">
                      <Route className="w-7 h-7" />
                    </div>
                    <p className="text-lg font-extrabold text-white">{t('hero.title')}</p>
                    <p className="text-xs text-neutral-300 mt-1">Bike · Auto · Cab Urban Corridor Matching</p>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-neutral-950/85 via-neutral-950/20 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-3 text-white">
                  <div>
                    <p className="text-xs font-bold text-[#F9C935]">Bike · Auto · Cab</p>
                    <p className="text-sm sm:text-base font-bold mt-0.5">
                      {corridorDistanceKm
                        ? `Selected corridor: ${corridorDistanceKm} km`
                        : 'City & Campus Corridors · OpenStreetMap Live'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('find-rides')}
                    className="px-3.5 py-2 rounded-lg bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-bold transition-colors cursor-pointer"
                  >
                    {t('nav.findRides')} →
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Bike, Auto & Cab Cards with Clear Fare Estimates & Real Data Timing */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-950 dark:text-white">
              {t('vehicles.sectionTitle')}
            </h2>
            <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
              {t('vehicles.sectionSubtitle')}
            </p>
          </div>
          {corridorDistanceKm && (
            <span className="text-xs font-mono font-semibold text-neutral-950 dark:text-[#F9C935]">
              Route distance: {corridorDistanceKm} km
            </span>
          )}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {VEHICLE_OPTIONS.map((spec) => {
            const isSelected = vehicleMode === spec.id;
            const title =
              spec.id === 'bike'
                ? t('vehicles.bikeName')
                : spec.id === 'auto'
                  ? t('vehicles.autoName')
                  : t('vehicles.cabName');
            const tagline =
              spec.id === 'bike'
                ? t('vehicles.bikeTag')
                : spec.id === 'auto'
                  ? t('vehicles.autoTag')
                  : t('vehicles.cabTag');

            // Real trip/arrival timing only when real ride data matches
            const realMatchText = matchingRealRide
              ? `Real departure ${matchingRealRide.departureTime} · ~${matchingRealRide.estimatedMinutes} min`
              : availableRides.length > 0 && !pickup.trim() && !destination.trim()
                ? `${availableRides.length} real rides active today`
                : 'Enter pickup & drop to check live trip times';

            return (
              <div
                key={spec.id}
                onClick={() => handleVehicleSelect(spec.id)}
                className={`group rounded-2xl border-2 overflow-hidden transition-all cursor-pointer flex flex-col justify-between bg-white dark:bg-neutral-900 ${
                  isSelected
                    ? 'border-neutral-950 dark:border-[#F9C935] shadow-[5px_5px_0px_0px_#F9C935]'
                    : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-600'
                }`}
              >
                <div>
                  <div className="h-44 bg-neutral-100 dark:bg-neutral-800 overflow-hidden relative border-b border-neutral-200 dark:border-neutral-800">
                    {!failedVehicleImgs[spec.id] ? (
                      <img
                        src={spec.image}
                        alt={spec.alt}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedVehicleImgs((prev) => ({ ...prev, [spec.id]: true }))}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-200">
                        {renderVehicleIcon(spec.id)}
                      </div>
                    )}
                    {isSelected && (
                      <span className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-[#F9C935] text-neutral-950 text-[11px] font-bold inline-flex items-center gap-1 border border-neutral-950">
                        <Check className="w-3 h-3" />
                        {t('vehicles.selectOption')}
                      </span>
                    )}
                  </div>

                  <div className="p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xl font-extrabold text-neutral-950 dark:text-white flex items-center gap-2">
                        {renderVehicleIcon(spec.id)}
                        <span>{title}</span>
                      </h3>
                      <div className="text-right">
                        <span className="block text-[11px] font-semibold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
                          {t('vehicles.estLabel')}
                        </span>
                        <span className="text-lg font-extrabold font-mono tabular-nums text-neutral-950 dark:text-[#F9C935]">
                          {computeEstimatedFare(spec)}
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-2">{tagline}</p>

                    <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300">
                      <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-[#F9C935] shrink-0" />
                      <span>{realMatchText}</span>
                    </div>
                  </div>
                </div>

                <div className="px-5 pb-5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleVehicleSelect(spec.id);
                      bookingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className={`w-full min-h-[42px] py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-neutral-950 dark:bg-[#F9C935] text-white dark:text-neutral-950'
                        : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white hover:bg-[#F9C935] hover:text-neutral-950'
                    }`}
                  >
                    {isSelected ? `${title} ${t('vehicles.selectOption')}` : `${t('vehicles.chooseOption')} ${title}`}
                  </button>
                </div>
              </div>
            );
          })}

          {/* Preserved Existing Service: Schedule Ride */}
          <div
            onClick={() => {
              bookingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              setTimeout(() => dateInputRef.current?.focus(), 250);
              showToast('Pick your travel date in the booking panel to schedule a ride.', 'info');
            }}
            className="group rounded-2xl border-2 border-neutral-200 dark:border-neutral-800 hover:border-neutral-950 dark:hover:border-[#F9C935] overflow-hidden transition-all cursor-pointer flex flex-col justify-between bg-white dark:bg-neutral-900"
          >
            <div>
              <div className="h-44 bg-neutral-950 overflow-hidden relative border-b border-neutral-200 dark:border-neutral-800 flex flex-col items-center justify-center p-5 text-center">
                <div className="w-12 h-12 rounded-xl bg-[#F9C935] text-neutral-950 flex items-center justify-center mb-3 group-hover:scale-105 transition-transform">
                  <CalendarClock className="w-6 h-6" />
                </div>
                <p className="text-xs font-bold text-[#F9C935] uppercase tracking-wider">Advance Commute</p>
                <p className="text-sm font-bold text-white mt-1">Morning · Evening · Campus</p>
              </div>

              <div className="p-5">
                <h3 className="text-xl font-extrabold text-neutral-950 dark:text-white flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 shrink-0 text-amber-600 dark:text-[#F9C935]" />
                  <span>{t('vehicles.scheduleName')}</span>
                </h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-2">
                  {t('vehicles.scheduleTag')}
                </p>

                <div className="mt-4 pt-3 border-t border-neutral-100 dark:border-neutral-800 flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300">
                  <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-[#F9C935] shrink-0" />
                  <span>{date ? `Selected date: ${date}` : 'Select date in booking form'}</span>
                </div>
              </div>
            </div>

            <div className="px-5 pb-5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  bookingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  setTimeout(() => dateInputRef.current?.focus(), 250);
                }}
                className="w-full min-h-[42px] py-2 rounded-xl text-xs font-bold bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white hover:bg-[#F9C935] hover:text-neutral-950 transition-colors cursor-pointer"
              >
                {t('vehicles.scheduleBtn')}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2B. Dedicated Share Seat Section: Bike Share & Car Share */}
      <section
        aria-labelledby="share-seat-heading"
        className="border-t border-neutral-200 dark:border-neutral-800 bg-amber-50/40 dark:bg-neutral-900/40 py-12"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-950 dark:text-[#F9C935] mb-2">
                <span className="w-2 h-2 bg-[#F9C935] inline-block" aria-hidden="true" />
                {t('shareSeat.eyebrow')}
              </p>
              <h2
                id="share-seat-heading"
                className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-950 dark:text-white"
                style={{ textWrap: 'balance' } as React.CSSProperties}
              >
                {t('shareSeat.sectionTitle')}
              </h2>
              <p className="text-sm text-neutral-600 dark:text-neutral-300 mt-1.5 leading-relaxed">
                {t('shareSeat.sectionSubtitle')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('offer-ride')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-neutral-950 dark:bg-[#F9C935] hover:bg-neutral-800 dark:hover:bg-[#eab308] text-white dark:text-neutral-950 text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 self-start md:self-auto transition-colors cursor-pointer"
            >
              <span>{t('shareSeat.driverOfferCta')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {/* Bike Share Card */}
            <article
              onClick={() => onNavigate('bike-share')}
              className="group rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden shadow-[6px_6px_0px_0px_#F9C935] hover:-translate-y-0.5 transition-transform cursor-pointer flex flex-col justify-between"
            >
              <div className="grid sm:grid-cols-12 items-stretch flex-1">
                <div className="sm:col-span-5 min-h-[180px] bg-neutral-100 dark:bg-neutral-800 overflow-hidden relative border-b sm:border-b-0 sm:border-r border-neutral-200 dark:border-neutral-800">
                  {!failedVehicleImgs['share-bike'] ? (
                    <img
                      src="/src/assets/images/vehicle_bike_card_1797254522579.jpg"
                      alt="Yellow and black commuter motorcycle for Bike Share"
                      referrerPolicy="no-referrer"
                      onError={() => setFailedVehicleImgs((prev) => ({ ...prev, 'share-bike': true }))}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-neutral-950 text-[#F9C935]">
                      <Bike className="w-10 h-10" />
                    </div>
                  )}
                </div>

                <div className="sm:col-span-7 p-6 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                      {t('shareSeat.bikeMeta')}
                    </p>
                    <h3 className="text-xl font-extrabold text-neutral-950 dark:text-white mt-1 flex items-center gap-2">
                      <Bike className="w-5 h-5 text-amber-600 dark:text-[#F9C935] shrink-0" />
                      <span>{t('shareSeat.bikeTitle')}</span>
                    </h3>
                    <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-300 mt-2.5 leading-relaxed">
                      {t('shareSeat.bikeDesc')}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-3">
                    <span className="text-xs font-mono font-bold text-neutral-950 dark:text-[#F9C935]">
                      1 Pillion Seat
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onNavigate('bike-share');
                      }}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                    >
                      <span>{t('shareSeat.bikeCta')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </article>

            {/* Car Share Card */}
            <article
              onClick={() => onNavigate('car-share')}
              className="group rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden shadow-[6px_6px_0px_0px_#F9C935] hover:-translate-y-0.5 transition-transform cursor-pointer flex flex-col justify-between"
            >
              <div className="grid sm:grid-cols-12 items-stretch flex-1">
                <div className="sm:col-span-5 min-h-[180px] bg-neutral-100 dark:bg-neutral-800 overflow-hidden relative border-b sm:border-b-0 sm:border-r border-neutral-200 dark:border-neutral-800">
                  {!failedVehicleImgs['share-car'] ? (
                    <img
                      src="/src/assets/images/hero_commute_carpool_1797252126399.jpg"
                      alt="Commuter carpool sharing empty passenger seats along a city corridor"
                      referrerPolicy="no-referrer"
                      onError={() => setFailedVehicleImgs((prev) => ({ ...prev, 'share-car': true }))}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-neutral-950 text-[#F9C935]">
                      <CarFront className="w-10 h-10" />
                    </div>
                  )}
                </div>

                <div className="sm:col-span-7 p-6 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                      {t('shareSeat.carMeta')}
                    </p>
                    <h3 className="text-xl font-extrabold text-neutral-950 dark:text-white mt-1 flex items-center gap-2">
                      <CarFront className="w-5 h-5 text-amber-600 dark:text-[#F9C935] shrink-0" />
                      <span>{t('shareSeat.carTitle')}</span>
                    </h3>
                    <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-300 mt-2.5 leading-relaxed">
                      {t('shareSeat.carDesc')}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 flex items-center justify-between gap-3">
                    <span className="text-xs font-mono font-bold text-neutral-950 dark:text-[#F9C935] inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      Multi-Seat Split
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onNavigate('car-share');
                      }}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                    >
                      <span>{t('shareSeat.carCta')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 3. Interactive Map Preview Section */}
      <section className="bg-neutral-50 dark:bg-neutral-900/50 border-y border-neutral-200 dark:border-neutral-800 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-950 dark:text-white">
                {t('homeSections.mapTitle')}
              </h2>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                {t('homeSections.mapSubtitle')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMapPickStage('pickup')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  mapPickStage === 'pickup'
                    ? 'bg-[#F9C935] border-neutral-950 text-neutral-950'
                    : 'bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                }`}
              >
                Click Map: Pickup (A)
              </button>
              <button
                type="button"
                onClick={() => setMapPickStage('dest')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                  mapPickStage === 'dest'
                    ? 'bg-[#F9C935] border-neutral-950 text-neutral-950'
                    : 'bg-white dark:bg-neutral-900 border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                }`}
              >
                Click Map: Drop (B)
              </button>
              {(pickupPoint || destPoint) && (
                <button
                  type="button"
                  onClick={() => {
                    setPickupPoint(null);
                    setDestPoint(null);
                    setPickup('');
                    setDestination('');
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  Clear Pins
                </button>
              )}
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8">
              <LiveMap
                heightClass="h-72 sm:h-96"
                origin={resolvedPickup}
                destination={resolvedDest}
                rides={availableRides.slice(0, 6)}
                selectedRideId={selectedRideId}
                interactivePick
                onMapPick={handleMapPick}
                onSelectRide={(id) => setSelectedRideId(id)}
              />
            </div>

            <div className="lg:col-span-4 p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-neutral-950 dark:text-white">
                  Live Active Rides
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigate('find-rides')}
                  className="text-xs font-bold text-amber-700 dark:text-[#F9C935] hover:underline cursor-pointer"
                >
                  View all →
                </button>
              </div>

              {availableRides.length === 0 ? (
                <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                  {ridesLoaded
                    ? 'No scheduled corridor rides loaded yet. Use Find Rides or Offer a Ride to create one.'
                    : 'Loading real corridor rides...'}
                </p>
              ) : (
                <div className="space-y-3">
                  {availableRides.slice(0, 3).map((ride) => (
                    <button
                      key={ride._id}
                      type="button"
                      onClick={() => setSelectedRideId(ride._id)}
                      className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                        selectedRideId === ride._id
                          ? 'border-neutral-950 dark:border-[#F9C935] bg-amber-50/70 dark:bg-neutral-800'
                          : 'border-neutral-200 dark:border-neutral-800 hover:border-neutral-400 dark:hover:border-neutral-700'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                        <span>{ride.departureDate} · {ride.departureTime}</span>
                        <span>~{ride.estimatedMinutes} min</span>
                      </div>
                      <p className="text-xs font-bold text-neutral-950 dark:text-white mt-1">
                        {ride.origin.name} → {ride.destination.name}
                      </p>
                      <div className="mt-1.5 flex items-center justify-between text-xs">
                        <span className="text-neutral-600 dark:text-neutral-300">
                          {ride.availableSeats} {t('rides.seatsLeft')}
                        </span>
                        <span className="font-mono font-extrabold text-neutral-950 dark:text-[#F9C935]">
                          ₹{ride.pricePerSeat}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Popular Destinations Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="mb-6">
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-950 dark:text-white">
            {t('homeSections.popularTitle')}
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            {t('homeSections.popularSubtitle')}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PRESET_HUBS.slice(0, 8).map((hub) => {
            const isActiveDest = destination.toLowerCase() === hub.name.toLowerCase();
            return (
              <button
                key={hub.name}
                type="button"
                onClick={() => handlePopularHubClick(hub)}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                  isActiveDest
                    ? 'border-neutral-950 dark:border-[#F9C935] bg-[#F9C935]/15'
                    : 'border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 hover:border-neutral-950 dark:hover:border-[#F9C935]'
                }`}
              >
                <div>
                  <h3 className="text-sm font-bold text-neutral-950 dark:text-white">{hub.name}</h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">{hub.address}</p>
                </div>
                <MapPin className="w-4 h-4 text-amber-600 dark:text-[#F9C935] shrink-0 mt-0.5" />
              </button>
            );
          })}
        </div>
      </section>

      {/* 5. How It Works Section */}
      <section className="bg-neutral-950 text-white py-12 border-y border-neutral-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-8">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              {t('homeSections.howTitle')}
            </h2>
            <p className="text-sm text-neutral-400 mt-1.5">{t('homeSections.howSubtitle')}</p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl border border-neutral-800 bg-neutral-900">
              <div className="w-9 h-9 rounded-lg bg-[#F9C935] text-neutral-950 font-mono font-extrabold text-sm flex items-center justify-center mb-4">
                01
              </div>
              <h3 className="text-base font-bold text-white">{t('homeSections.step1Title')}</h3>
              <p className="text-xs sm:text-sm text-neutral-300 mt-2 leading-relaxed">
                {t('homeSections.step1Desc')}
              </p>
            </div>

            <div className="p-6 rounded-2xl border border-neutral-800 bg-neutral-900">
              <div className="w-9 h-9 rounded-lg bg-[#F9C935] text-neutral-950 font-mono font-extrabold text-sm flex items-center justify-center mb-4">
                02
              </div>
              <h3 className="text-base font-bold text-white">{t('homeSections.step2Title')}</h3>
              <p className="text-xs sm:text-sm text-neutral-300 mt-2 leading-relaxed">
                {t('homeSections.step2Desc')}
              </p>
            </div>

            <div className="p-6 rounded-2xl border border-neutral-800 bg-neutral-900">
              <div className="w-9 h-9 rounded-lg bg-[#F9C935] text-neutral-950 font-mono font-extrabold text-sm flex items-center justify-center mb-4">
                03
              </div>
              <h3 className="text-base font-bold text-white">{t('homeSections.step3Title')}</h3>
              <p className="text-xs sm:text-sm text-neutral-300 mt-2 leading-relaxed">
                {t('homeSections.step3Desc')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Safety Features Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-4">
        <div className="p-6 sm:p-8 rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight text-neutral-950 dark:text-white">
                {t('homeSections.safetyTitle')}
              </h2>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                {t('homeSections.safetySubtitle')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="px-5 py-2.5 rounded-xl bg-neutral-950 dark:bg-[#F9C935] hover:bg-neutral-800 dark:hover:bg-[#eab308] text-white dark:text-neutral-950 text-xs sm:text-sm font-bold whitespace-nowrap self-start md:self-auto cursor-pointer"
            >
              {t('homeSections.safetyCta')}
            </button>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-200 dark:border-neutral-800">
              <UserCheck className="w-5 h-5 text-amber-600 dark:text-[#F9C935] mb-2.5" />
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white">Verified Drivers</h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 leading-relaxed">
                Driver license and vehicle registration checks with transparent community ratings.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-200 dark:border-neutral-800">
              <Navigation className="w-5 h-5 text-amber-600 dark:text-[#F9C935] mb-2.5" />
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white">Live GPS Sharing</h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 leading-relaxed">
                Real-time Socket.IO and OpenStreetMap route tracking during every active ride.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-200 dark:border-neutral-800">
              <PhoneCall className="w-5 h-5 text-amber-600 dark:text-[#F9C935] mb-2.5" />
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white">Emergency SOS</h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 leading-relaxed">
                Save trusted emergency contacts and prepare instant trip summaries when needed.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-neutral-50 dark:bg-neutral-800/70 border border-neutral-200 dark:border-neutral-800">
              <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-[#F9C935] mb-2.5" />
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white">Safety Reporting</h3>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1 leading-relaxed">
                Dedicated safety moderation and incident reporting directly from your profile.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
