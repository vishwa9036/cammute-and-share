import React from 'react';
import { useTranslation } from 'react-i18next';
import { PageView } from '../types';

interface FooterProps {
  onNavigate: (page: PageView) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const { t } = useTranslation();

  const primaryLinks: { id: PageView; label: string }[] = [
    { id: 'home', label: t('nav.home') },
    { id: 'find-rides', label: t('nav.findRides') },
    { id: 'bike-share', label: t('nav.bikeShare') },
    { id: 'car-share', label: t('nav.carShare') },
    { id: 'offer-ride', label: t('nav.offerRide') },
    { id: 'driver-register', label: 'Become a Driver' },
    { id: 'driver-login', label: 'Driver Login' },
  ];

  const supportLinks: { id: PageView; label: string }[] = [
    { id: 'about', label: t('nav.about') },
    { id: 'contact', label: t('nav.contact') },
    { id: 'help', label: t('nav.help') },
    { id: 'terms', label: t('nav.terms') },
    { id: 'admin', label: t('nav.admin') },
  ];

  return (
    <footer className="bg-neutral-950 text-white border-t border-neutral-800 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="grid gap-8 md:grid-cols-12 items-start">
          <div className="md:col-span-5">
            <button
              onClick={() => onNavigate('home')}
              className="text-xl font-extrabold tracking-tight text-white inline-flex items-center gap-2 cursor-pointer"
            >
              <span className="inline-block w-3 h-3 rounded-sm bg-[#F9C935]" aria-hidden="true" />
              <span>{t('brand')}</span>
            </button>
            <p className="text-xs text-neutral-400 mt-3 max-w-sm leading-relaxed">
              Your Ride, Your Way — fast Bike, Auto, and Cab urban matching with live OpenStreetMap tracking, transparent fare estimates, and verified drivers.
            </p>
          </div>

          <div className="md:col-span-7 grid grid-cols-2 gap-6 sm:justify-items-end">
            <div>
              <h3 className="text-xs font-bold text-[#F9C935] mb-3">Ride & Rewards</h3>
              <nav className="flex flex-col gap-2 text-xs text-neutral-300">
                {primaryLinks.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => onNavigate(item.id)}
                    className="text-left hover:text-[#F9C935] transition-colors cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </nav>
            </div>
            <div>
              <h3 className="text-xs font-bold text-[#F9C935] mb-3">Company & Support</h3>
              <nav className="flex flex-col gap-2 text-xs text-neutral-300">
                {supportLinks.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => onNavigate(item.id)}
                    className="text-left hover:text-[#F9C935] transition-colors cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </nav>
            </div>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-neutral-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-neutral-400">
          <span>© {new Date().getFullYear()} CommuteShare · Your Ride, Your Way</span>
          <span>OpenStreetMap · Socket.IO · Multi-Language (EN / KN / HI / TA / TE)</span>
        </div>
      </div>
    </footer>
  );
}
