import React, { useState } from 'react';
import {
  ArrowRight,
  Bike,
  CarFront,
  CheckCircle2,
  Route,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { PageView, ShareVehicleMode } from '../types';

interface ShareSeatsEntryPageProps {
  initialMode?: ShareVehicleMode;
  onNavigate: (page: PageView) => void;
  onBrowseRides?: (vehicleMode?: 'bike' | 'cab') => void;
}

export function ShareSeatsEntryPage({
  initialMode = 'all',
  onNavigate,
  onBrowseRides,
}: ShareSeatsEntryPageProps) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [selectedMode, setSelectedMode] = useState<ShareVehicleMode>(initialMode);
  const [bikeImgError, setBikeImgError] = useState(false);
  const [carImgError, setCarImgError] = useState(false);

  const showBike = selectedMode === 'all' || selectedMode === 'bike';
  const showCar = selectedMode === 'all' || selectedMode === 'car';

  const handleDriverAction = () => {
    if (user?.role === 'driver') {
      onNavigate('offer-ride');
    } else {
      onNavigate('driver-login');
    }
  };

  return (
    <div className="bg-white dark:bg-neutral-950 py-10 sm:py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
        {/* Header & Interactive Mode Filter */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-neutral-200 dark:border-neutral-800 pb-8">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-950 dark:text-[#F9C935] mb-2">
              <span className="w-2 h-2 bg-[#F9C935] inline-block" aria-hidden="true" />
              {t('shareSeat.eyebrow')}
            </p>
            <h1
              className="text-3xl sm:text-4xl font-extrabold tracking-tight text-neutral-950 dark:text-white"
              style={{ textWrap: 'balance' } as React.CSSProperties}
            >
              {t('shareSeat.pageTitle')}
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-neutral-600 dark:text-neutral-300 leading-relaxed">
              {t('shareSeat.pageSubtitle')}
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 self-start"
            role="tablist"
            aria-label="Share seat vehicle modes"
          >
            {(
              [
                ['all', t('shareSeat.filterAll')],
                ['bike', t('shareSeat.filterBike')],
                ['car', t('shareSeat.filterCar')],
              ] as [ShareVehicleMode, string][]
            ).map(([mode, label]) => {
              const active = selectedMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedMode(mode)}
                  className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#F9C935] text-neutral-950 shadow-sm'
                      : 'text-neutral-700 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bike Share & Car Share Cards */}
        <div className={`grid gap-6 ${showBike && showCar ? 'lg:grid-cols-2' : 'max-w-3xl'}`}>
          {showBike && (
            <article className="rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden shadow-[6px_6px_0px_0px_#F9C935] flex flex-col justify-between">
              <div>
                <div className="h-52 bg-neutral-100 dark:bg-neutral-800 overflow-hidden border-b border-neutral-200 dark:border-neutral-800 relative">
                  {!bikeImgError ? (
                    <img
                      src="/src/assets/images/vehicle_bike_card_1797254522579.jpg"
                      alt="Yellow and black commuter motorbike for single pillion seat sharing"
                      referrerPolicy="no-referrer"
                      onError={() => setBikeImgError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-neutral-950 text-[#F9C935]">
                      <Bike className="w-12 h-12" />
                    </div>
                  )}
                </div>

                <div className="p-6 space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                        {t('shareSeat.bikeMeta')}
                      </p>
                      <h2 className="text-2xl font-extrabold text-neutral-950 dark:text-white mt-1 flex items-center gap-2.5">
                        <Bike className="w-6 h-6 text-amber-600 dark:text-[#F9C935] shrink-0" />
                        <span>{t('shareSeat.bikeTitle')}</span>
                      </h2>
                    </div>
                    <span className="text-xs font-mono font-bold text-neutral-950 dark:text-[#F9C935] whitespace-nowrap">
                      1 Seat Max
                    </span>
                  </div>

                  <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
                    {t('shareSeat.bikeDesc')}
                  </p>

                  <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
                    <p className="text-xs font-bold text-neutral-950 dark:text-white">
                      {t('shareSeat.rulesHeading')}
                    </p>
                    <ul className="space-y-1.5 text-xs text-neutral-600 dark:text-neutral-300">
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-[#F9C935] shrink-0 mt-0.5" />
                        <span>{t('shareSeat.bikeRule1')}</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-[#F9C935] shrink-0 mt-0.5" />
                        <span>{t('shareSeat.bikeRule2')}</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-[#F9C935] shrink-0 mt-0.5" />
                        <span>{t('shareSeat.bikeRule3')}</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              <div className="px-6 pb-6 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('bike-share')}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>{t('shareSeat.bikeCta')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleDriverAction}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-neutral-950 dark:bg-neutral-800 hover:bg-neutral-800 dark:hover:bg-neutral-700 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t('shareSeat.driverCta')}
                </button>
              </div>
            </article>
          )}

          {showCar && (
            <article className="rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 overflow-hidden shadow-[6px_6px_0px_0px_#F9C935] flex flex-col justify-between">
              <div>
                <div className="h-52 bg-neutral-100 dark:bg-neutral-800 overflow-hidden border-b border-neutral-200 dark:border-neutral-800 relative">
                  {!carImgError ? (
                    <img
                      src="/src/assets/images/hero_commute_carpool_1797252126399.jpg"
                      alt="Commuter sedan carpool sharing multiple passenger seats on a city route"
                      referrerPolicy="no-referrer"
                      onError={() => setCarImgError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-neutral-950 text-[#F9C935]">
                      <CarFront className="w-12 h-12" />
                    </div>
                  )}
                </div>

                <div className="p-6 space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
                        {t('shareSeat.carMeta')}
                      </p>
                      <h2 className="text-2xl font-extrabold text-neutral-950 dark:text-white mt-1 flex items-center gap-2.5">
                        <CarFront className="w-6 h-6 text-amber-600 dark:text-[#F9C935] shrink-0" />
                        <span>{t('shareSeat.carTitle')}</span>
                      </h2>
                    </div>
                    <span className="text-xs font-mono font-bold text-neutral-950 dark:text-[#F9C935] whitespace-nowrap inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      Multi-Seat
                    </span>
                  </div>

                  <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
                    {t('shareSeat.carDesc')}
                  </p>

                  <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
                    <p className="text-xs font-bold text-neutral-950 dark:text-white">
                      {t('shareSeat.rulesHeading')}
                    </p>
                    <ul className="space-y-1.5 text-xs text-neutral-600 dark:text-neutral-300">
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-[#F9C935] shrink-0 mt-0.5" />
                        <span>{t('shareSeat.carRule1')}</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-[#F9C935] shrink-0 mt-0.5" />
                        <span>{t('shareSeat.carRule2')}</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-[#F9C935] shrink-0 mt-0.5" />
                        <span>{t('shareSeat.carRule3')}</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>

              <div className="px-6 pb-6 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('car-share')}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>{t('shareSeat.carCta')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleDriverAction}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-neutral-950 dark:bg-neutral-800 hover:bg-neutral-800 dark:hover:bg-neutral-700 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {t('shareSeat.driverCta')}
                </button>
              </div>
            </article>
          )}
        </div>

        {/* Verified Driver & Passenger Integration Strip */}
        <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-[#F9C935]">
              <ShieldCheck className="w-4 h-4" />
              <span>Driver &amp; Customer Verification Active</span>
            </div>
            <h3 className="text-lg font-extrabold text-neutral-950 dark:text-white">
              Ready to ride or share empty seats on your daily route?
            </h3>
            <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed">
              Use Find Rides to search active corridor trips immediately, or register as a verified driver to prepare your vehicle documents and publish rides.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('find-rides')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Route className="w-4 h-4" />
              <span>{t('nav.findRides')}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('driver-register')}
              className="min-h-[44px] px-5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-800 hover:bg-neutral-100 dark:hover:bg-neutral-700 text-neutral-950 dark:text-white text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              Become a Driver
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
