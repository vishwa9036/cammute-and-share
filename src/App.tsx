import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { AboutPage, ContactPage, HelpPage, TermsPage } from './components/AboutContactPage';
import { AdminDashboard } from './components/AdminDashboard';
import { WelcomeCouponModal } from './components/AuthModal';
import { ForgotPasswordPage, LoginPage, RegisterPage } from './components/AuthPages';
import { DashboardPage } from './components/DashboardPage';
import { DriverLoginPage, DriverRegisterPage } from './components/DriverAuthPages';
import { DriverDashboardPage, DriverProfilePage } from './components/DriverDashboardPage';
import { FindRidesPage } from './components/FindRidesPage';
import { Footer } from './components/Footer';
import { HomePage } from './components/HomePage';
import { Navbar } from './components/Navbar';
import { OfferRidePage } from './components/OfferRidePage';
import { OffersPage, RewardsPage } from './components/OffersRewardsPage';
import { ProfileSafetyPage } from './components/ProfileSafetyPage';
import { ShareSeatsEntryPage } from './components/ShareSeatsEntryPage';
import { BikeSharePage, CarSharePage } from './components/ShareRidePages';
import { PageView, ShareVehicleMode, VehicleMode } from './types';

const PROTECTED_CUSTOMER_PAGES: PageView[] = ['dashboard', 'profile', 'rewards'];
const PROTECTED_DRIVER_PAGES: PageView[] = ['driver-dashboard', 'driver-profile', 'offer-ride'];
const ALL_PROTECTED_PAGES: PageView[] = [...PROTECTED_CUSTOMER_PAGES, ...PROTECTED_DRIVER_PAGES];

function CommuteShareShell() {
  const { user, authLoading } = useAuth();
  const { showToast } = useToast();

  const [currentPage, setCurrentPage] = useState<PageView>('home');
  const [shareSeatMode, setShareSeatMode] = useState<ShareVehicleMode>('all');
  const [quickSearchQuery, setQuickSearchQuery] = useState<{
    pickup: string;
    destination: string;
    date: string;
    passengers: number;
    vehicleMode?: VehicleMode;
  } | null>(null);

  const navigate = (page: PageView) => {
    if (page === 'share-seats') {
      setShareSeatMode('all');
    }
    if (ALL_PROTECTED_PAGES.includes(page) && !authLoading && !user) {
      showToast('Please sign in to access this page.', 'info');
      setCurrentPage(PROTECTED_DRIVER_PAGES.includes(page) ? 'driver-login' : 'login');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Enforce clean Customer vs Driver page routing when signed in
    if (user?.role === 'driver') {
      if (page === 'dashboard') {
        setCurrentPage('driver-dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (page === 'profile') {
        setCurrentPage('driver-profile');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }

    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Redirect to appropriate login if session ends while on a protected route
  useEffect(() => {
    if (!authLoading && !user && ALL_PROTECTED_PAGES.includes(currentPage)) {
      setCurrentPage(PROTECTED_DRIVER_PAGES.includes(currentPage) ? 'driver-login' : 'login');
    }
  }, [authLoading, user, currentPage]);

  const openAuth = (mode: 'login' | 'register' = 'login') => {
    navigate(mode);
  };

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-neutral-950 text-neutral-950 dark:text-neutral-100">
      <Navbar currentPage={currentPage} onNavigate={navigate} onOpenAuth={openAuth} />

      <main className="flex-1">
        {currentPage === 'home' && (
          <HomePage
            onNavigate={navigate}
            onOpenShareSeat={(mode) => {
              setShareSeatMode(mode);
              setCurrentPage('share-seats');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onQuickSearch={(q) => {
              setQuickSearchQuery(q);
              navigate('find-rides');
            }}
          />
        )}
        {currentPage === 'share-seats' && (
          <ShareSeatsEntryPage
            key={shareSeatMode}
            initialMode={shareSeatMode}
            onNavigate={navigate}
            onBrowseRides={(vehicleMode) => {
              setQuickSearchQuery(
                vehicleMode
                  ? { pickup: '', destination: '', date: '', passengers: 1, vehicleMode }
                  : null
              );
              navigate('find-rides');
            }}
          />
        )}
        {currentPage === 'bike-share' && <BikeSharePage onNavigate={navigate} />}
        {currentPage === 'car-share' && <CarSharePage onNavigate={navigate} />}
        {currentPage === 'login' && <LoginPage onNavigate={navigate} />}
        {currentPage === 'register' && <RegisterPage onNavigate={navigate} />}
        {currentPage === 'forgot-password' && <ForgotPasswordPage onNavigate={navigate} />}
        {currentPage === 'driver-register' && <DriverRegisterPage onNavigate={navigate} />}
        {currentPage === 'driver-login' && <DriverLoginPage onNavigate={navigate} />}
        {currentPage === 'driver-dashboard' && <DriverDashboardPage onNavigate={navigate} />}
        {currentPage === 'driver-profile' && <DriverProfilePage onNavigate={navigate} />}
        {currentPage === 'find-rides' && (
          <FindRidesPage
            initialQuery={quickSearchQuery}
            onRequireAuth={() => openAuth('login')}
            onBookingCreated={() => navigate('dashboard')}
          />
        )}
        {currentPage === 'offer-ride' && (
          <OfferRidePage
            onRequireAuth={(mode) => navigate(mode === 'register' ? 'driver-register' : 'driver-login')}
            onRidePublished={() => navigate('driver-dashboard')}
          />
        )}
        {currentPage === 'dashboard' && (
          <DashboardPage
            onRequireAuth={() => openAuth('login')}
            onNavigateFind={() => navigate('find-rides')}
            onNavigateOffer={() => navigate('offer-ride')}
            onNavigate={navigate}
          />
        )}
        {currentPage === 'offers' && <OffersPage onUseOffer={() => navigate('find-rides')} />}
        {currentPage === 'rewards' && <RewardsPage onRequireAuth={() => openAuth('login')} />}
        {currentPage === 'profile' && (
          <ProfileSafetyPage onRequireAuth={() => openAuth('login')} onNavigate={navigate} />
        )}
        {currentPage === 'about' && <AboutPage onNavigateContact={() => navigate('contact')} />}
        {currentPage === 'contact' && <ContactPage />}
        {currentPage === 'help' && (
          <HelpPage
            onNavigateContact={() => navigate('contact')}
            onNavigateFindRides={() => navigate('find-rides')}
          />
        )}
        {currentPage === 'terms' && <TermsPage onNavigateHome={() => navigate('home')} />}
        {currentPage === 'admin' && <AdminDashboard />}
      </main>

      <Footer onNavigate={navigate} />

      <WelcomeCouponModal onExplore={() => navigate('find-rides')} />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <CommuteShareShell />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
