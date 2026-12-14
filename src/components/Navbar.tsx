import React, { useState } from 'react';
import {
  Bell,
  ChevronDown,
  Globe,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { LANGUAGES } from '../i18n/translations';
import { LangCode, PageView } from '../types';
import { PrivateAvatar } from './PrivateMedia';

interface NavbarProps {
  currentPage: PageView;
  onNavigate: (page: PageView) => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
}

export function Navbar({ currentPage, onNavigate, onOpenAuth }: NavbarProps) {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const {
    user,
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    updateLanguagePreference,
    updateThemePreference,
    logout,
  } = useAuth();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const handleNav = (page: PageView) => {
    onNavigate(page);
    setMobileOpen(false);
    setNotifOpen(false);
    setAccountMenuOpen(false);
  };

  const primaryLinks: { id: PageView; label: string }[] = [
    { id: 'find-rides', label: t('nav.findRides') },
    { id: 'share-seats', label: t('nav.shareSeats') },
    { id: 'offer-ride', label: t('nav.offerRide') },
    { id: 'offers', label: t('nav.offers') },
    { id: 'rewards', label: t('nav.rewards') },
    { id: 'about', label: t('nav.about') },
  ];

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-neutral-950/95 backdrop-blur-md border-b border-neutral-200 dark:border-neutral-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          onClick={() => handleNav('home')}
          className="text-xl font-extrabold tracking-tight text-neutral-950 dark:text-white whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2"
        >
          <span className="inline-block w-3 h-3 rounded-sm bg-[#F9C935] border border-neutral-950 dark:border-[#F9C935]" aria-hidden="true" />
          <span>{t('brand')}</span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden lg:flex items-center gap-5 xl:gap-6 text-sm font-medium text-neutral-600 dark:text-neutral-300">
          {primaryLinks.map((item) => {
            const active =
              currentPage === item.id ||
              (item.id === 'share-seats' && (currentPage === 'bike-share' || currentPage === 'car-share'));
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#F9C935] text-neutral-950 dark:text-white font-bold'
                    : 'border-transparent hover:text-neutral-950 dark:hover:text-white hover:border-neutral-300 dark:hover:border-neutral-700'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Language, Theme, Notifications & Primary Action */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Language Selector */}
          <div className="relative flex items-center">
            <Globe className="w-4 h-4 text-neutral-500 dark:text-neutral-400 pointer-events-none absolute left-2.5" />
            <select
              aria-label={t('common.language')}
              value={i18n.language}
              onChange={(e) => updateLanguagePreference(e.target.value as LangCode)}
              className="pl-8 pr-6 py-1.5 text-xs font-medium rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 cursor-pointer"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.native}
                </option>
              ))}
            </select>
          </div>

          {/* Theme Toggle */}
          <button
            onClick={() => updateThemePreference(theme === 'dark' ? 'light' : 'dark')}
            aria-label={theme === 'dark' ? t('common.themeLight') : t('common.themeDark')}
            title={theme === 'dark' ? t('common.themeLight') : t('common.themeDark')}
            className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-[#F9C935]" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Real-time Notifications (when signed in) */}
          {user && (
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((p) => !p);
                  setAccountMenuOpen(false);
                }}
                aria-label={t('notifications.title')}
                className="relative p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F9C935] text-neutral-950 text-[10px] font-mono font-bold flex items-center justify-center border border-neutral-950">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
                    <span className="text-sm font-semibold text-neutral-950 dark:text-white">
                      {t('notifications.title')}
                    </span>
                    {unreadCount > 0 && (
                      <button
                        onClick={markAllNotificationsRead}
                        className="text-xs font-semibold text-amber-700 dark:text-[#F9C935] hover:underline cursor-pointer"
                      >
                        {t('notifications.markAll')}
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800">
                    {notifications.length === 0 ? (
                      <p className="p-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
                        {t('notifications.empty')}
                      </p>
                    ) : (
                      notifications.slice(0, 15).map((n) => (
                        <button
                          key={n._id}
                          onClick={() => markNotificationRead(n._id)}
                          className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                            n.isRead
                              ? 'bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400'
                              : 'bg-amber-50/70 dark:bg-amber-950/30 text-neutral-950 dark:text-neutral-100'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold truncate">{n.title}</span>
                            <span className="text-[11px] font-mono text-neutral-400 shrink-0">
                              {new Date(n.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="text-xs mt-1 leading-relaxed text-neutral-600 dark:text-neutral-300">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Primary Account / Sign In CTA */}
          {!user ? (
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <button
                onClick={() => handleNav('driver-login')}
                className="px-3 py-2 text-xs font-bold text-neutral-800 dark:text-neutral-200 hover:text-neutral-950 dark:hover:text-[#F9C935] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Driver Login
              </button>
              <button
                onClick={() => handleNav('register')}
                className="px-3 py-2 text-xs font-bold text-neutral-800 dark:text-neutral-200 hover:text-neutral-950 dark:hover:text-[#F9C935] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign Up
              </button>
              <button
                onClick={() => onOpenAuth('login')}
                className="inline-flex items-center px-4 py-2 text-xs font-bold rounded-lg bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t('nav.login')}
              </button>
            </div>
          ) : (
            <div className="relative hidden sm:block">
              <button
                onClick={() => {
                  setAccountMenuOpen((p) => !p);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-950 dark:bg-[#F9C935] text-white dark:text-neutral-950 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {user.avatarUrl ? (
                  <PrivateAvatar src={user.avatarUrl} name={user.name} sizeClass="w-5 h-5" />
                ) : (
                  <User className="w-3.5 h-3.5" />
                )}
                <span className="max-w-[110px] truncate">{user.name.split(' ')[0]}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-80" />
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 shadow-xl z-50 py-1.5">
                  <div className="px-4 py-2 border-b border-neutral-100 dark:border-neutral-800">
                    <p className="text-xs font-semibold text-neutral-950 dark:text-white truncate">{user.name}</p>
                    <p className="text-[11px] text-neutral-500 dark:text-neutral-400 capitalize">
                      {user.role} · <span className="font-mono">{user.rewardPoints} pts</span>
                    </p>
                  </div>
                  {user.role === 'driver' ? (
                    <>
                      <button
                        onClick={() => handleNav('driver-dashboard')}
                        className="w-full text-left px-4 py-2 text-xs font-semibold text-neutral-800 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                      >
                        Driver Dashboard
                      </button>
                      <button
                        onClick={() => handleNav('driver-profile')}
                        className="w-full text-left px-4 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                      >
                        Driver Profile &amp; Docs
                      </button>
                      <button
                        onClick={() => handleNav('offer-ride')}
                        className="w-full text-left px-4 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                      >
                        {t('nav.offerRide')}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() => handleNav('profile')}
                        className="w-full text-left px-4 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                      >
                        {t('nav.profile')}
                      </button>
                      <button
                        onClick={() => handleNav('dashboard')}
                        className="w-full text-left px-4 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                      >
                        {t('nav.myBookings')} / {t('nav.dashboard')}
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => handleNav('contact')}
                    className="w-full text-left px-4 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                  >
                    {t('nav.contact')}
                  </button>
                  <button
                    onClick={() => handleNav('admin')}
                    className="w-full text-left px-4 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 flex items-center gap-2 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-[#F9C935]" />
                    {t('nav.admin')}
                  </button>
                  <div className="my-1 border-t border-neutral-100 dark:border-neutral-800" />
                  <button
                    onClick={async () => {
                      await logout();
                      handleNav('home');
                    }}
                    className="w-full text-left px-4 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {t('nav.logout')}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Mobile Menu Toggle */}
          <button
            onClick={() => setMobileOpen((p) => !p)}
            aria-label="Menu"
            className="lg:hidden p-2 rounded-lg border border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 px-4 py-4 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['home', t('nav.home')],
                ['find-rides', t('nav.findRides')],
                ['share-seats', t('nav.shareSeats')],
                ['bike-share', t('nav.bikeShare')],
                ['car-share', t('nav.carShare')],
                ['offer-ride', t('nav.offerRide')],
                [user?.role === 'driver' ? 'driver-dashboard' : 'dashboard', user?.role === 'driver' ? 'Driver Dashboard' : t('nav.myBookings')],
                ['offers', t('nav.offers')],
                ['rewards', t('nav.rewards')],
                [user?.role === 'driver' ? 'driver-profile' : 'profile', user?.role === 'driver' ? 'Driver Profile' : t('nav.profile')],
                ['about', t('nav.about')],
                ['contact', t('nav.contact')],
                ['help', t('nav.help')],
                ['terms', t('nav.terms')],
                ['admin', t('nav.admin')],
              ] as [PageView, string][]
            ).map(([pageId, label]) => (
              <button
                key={pageId}
                onClick={() => handleNav(pageId)}
                className={`text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                  currentPage === pageId
                    ? 'bg-[#F9C935] text-neutral-950 font-bold'
                    : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800">
            {!user ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenAuth('login');
                  }}
                  className="w-full py-3 rounded-lg bg-[#F9C935] text-neutral-950 text-sm font-bold"
                >
                  {t('nav.login')}
                </button>
                <button
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenAuth('register');
                  }}
                  className="w-full py-3 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white text-sm font-bold"
                >
                  Customer Sign Up
                </button>
                <button
                  onClick={() => handleNav('driver-login')}
                  className="w-full py-2.5 rounded-lg bg-neutral-950 dark:bg-neutral-800 text-white text-xs font-bold"
                >
                  Driver Login
                </button>
                <button
                  onClick={() => handleNav('driver-register')}
                  className="w-full py-2.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white text-xs font-bold"
                >
                  Driver Registration
                </button>
              </div>
            ) : (
              <button
                onClick={async () => {
                  await logout();
                  handleNav('home');
                }}
                className="w-full py-2.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-sm font-semibold"
              >
                {t('nav.logout')} ({user.name})
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
