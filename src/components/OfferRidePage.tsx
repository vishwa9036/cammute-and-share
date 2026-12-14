import React, { useMemo, useState } from 'react';
import { Car, Loader2, MapPin } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { PRESET_HUBS } from '../lib/hubs';
import { GeoPoint } from '../types';
import { LiveMap } from './LiveMap';

interface OfferRidePageProps {
  onRequireAuth: (mode?: 'login' | 'register') => void;
  onRidePublished: () => void;
}

function calcKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)) * 10) / 10;
}

export function OfferRidePage({ onRequireAuth, onRidePublished }: OfferRidePageProps) {
  const { t } = useTranslation();
  const { user, driver, vehicles } = useAuth();
  const { showToast } = useToast();

  const [origin, setOrigin] = useState<GeoPoint>(PRESET_HUBS[0]);
  const [destination, setDestination] = useState<GeoPoint>(PRESET_HUBS[1]);
  const [pickStage, setPickStage] = useState<'origin' | 'destination'>('origin');
  const [departureDate, setDepartureDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [departureTime, setDepartureTime] = useState('09:00');
  const [totalSeats, setTotalSeats] = useState(3);
  const [pricePerSeat, setPricePerSeat] = useState(120);
  const [vehicleId, setVehicleId] = useState(vehicles[0]?._id || '');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const previewStats = useMemo(() => {
    const km = calcKm(origin, destination);
    const mins = Math.max(10, Math.round((km / 28) * 60 + 5));
    const co2 = Math.round(km * 0.17 * totalSeats * 10) / 10;
    return { km, mins, co2 };
  }, [origin, destination, totalSeats]);

  if (!user || (user.role !== 'driver' && user.role !== 'admin')) {
    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-16 text-center">
        <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <Car className="w-10 h-10 text-teal-600 dark:text-teal-400 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('offerRide.driverOnlyTitle')}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{t('offerRide.driverOnlyDesc')}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              onClick={() => onRequireAuth('register')}
              className="px-5 py-2.5 rounded-lg bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-sm font-extrabold cursor-pointer"
            >
              Register as Driver
            </button>
            <button
              onClick={() => onRequireAuth('login')}
              className="px-5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Driver Login
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleMapPick = (lat: number, lng: number) => {
    if (pickStage === 'origin') {
      setOrigin({ name: `Custom Pickup (${lat.toFixed(3)}, ${lng.toFixed(3)})`, lat, lng });
      setPickStage('destination');
      showToast('Starting pin updated. Click map again for destination.', 'info');
    } else {
      setDestination({ name: `Custom Drop (${lat.toFixed(3)}, ${lng.toFixed(3)})`, lat, lng });
      setPickStage('origin');
      showToast('Destination pin updated.', 'success');
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiRequest('/api/rides', {
        method: 'POST',
        body: JSON.stringify({
          origin,
          destination,
          departureDate,
          departureTime,
          totalSeats,
          pricePerSeat,
          vehicleId: vehicleId || undefined,
          notes,
        }),
      });
      showToast('Ride published! Passengers can now match and book seats.', 'success');
      onRidePublished();
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const isApproved =
    user.role === 'admin' || driver?.verifiedStatus === 'approved' || driver?.verifiedStatus === 'verified';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t('offerRide.title')}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('offerRide.subtitle')}</p>
        {!isApproved && (
          <div className="mt-3 p-3.5 rounded-xl border border-amber-400 bg-amber-50 dark:bg-amber-950/30 text-xs font-semibold text-neutral-900 dark:text-amber-100">
            Account Verification {driver?.verifiedStatus || 'pending'}: Your driver documents must be approved by an Admin before you can publish live rides.
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handlePublish}
          className="lg:col-span-6 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('offerRide.selectOrigin')}
            </label>
            <input
              type="text"
              required
              value={origin.name}
              onChange={(e) => setOrigin({ ...origin, name: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('offerRide.selectDest')}
            </label>
            <input
              type="text"
              required
              value={destination.name}
              onChange={(e) => setDestination({ ...destination, name: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('offerRide.date')}
              </label>
              <input
                type="date"
                required
                value={departureDate}
                onChange={(e) => setDepartureDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('offerRide.time')}
              </label>
              <input
                type="time"
                required
                value={departureTime}
                onChange={(e) => setDepartureTime(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('offerRide.seats')}
              </label>
              <select
                value={totalSeats}
                onChange={(e) => setTotalSeats(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} seats
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('offerRide.price')}
              </label>
              <input
                type="number"
                required
                min={10}
                value={pricePerSeat}
                onChange={(e) => setPricePerSeat(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {vehicles.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('offerRide.vehicle')}
              </label>
              <select
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                {vehicles.map((v) => (
                  <option key={v._id} value={v._id}>
                    {v.make} {v.model} ({v.plateNumber})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('offerRide.notes')}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('offerRide.notesPlaceholder')}
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 grid grid-cols-3 gap-2 text-center font-mono tabular-nums">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{t('offerRide.estimatedDist')}</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">{previewStats.km} km</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{t('offerRide.estimatedTime')}</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white">~{previewStats.mins} min</div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{t('offerRide.estimatedCo2')}</div>
              <div className="text-sm font-bold text-teal-700 dark:text-teal-400">{previewStats.co2} kg</div>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            {t('offerRide.publishBtn')}
          </button>
        </form>

        <div className="lg:col-span-6 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              {t('offerRide.mapHint')}
            </span>
            <div className="flex gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setPickStage('origin')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  pickStage === 'origin' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'
                }`}
              >
                Pin A (Start)
              </button>
              <button
                type="button"
                onClick={() => setPickStage('destination')}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                  pickStage === 'destination'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                Pin B (End)
              </button>
            </div>
          </div>

          <LiveMap
            heightClass="h-96"
            origin={origin}
            destination={destination}
            interactivePick
            onMapPick={handleMapPick}
          />

          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
              Quick Corridor Hubs ({pickStage === 'origin' ? 'Sets Start A' : 'Sets End B'}):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_HUBS.map((hub) => (
                <button
                  key={hub.name}
                  type="button"
                  onClick={() => {
                    if (pickStage === 'origin') {
                      setOrigin(hub);
                      setPickStage('destination');
                    } else {
                      setDestination(hub);
                      setPickStage('origin');
                    }
                  }}
                  className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-teal-500 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  {hub.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
