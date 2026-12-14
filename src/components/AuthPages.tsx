import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { PageView } from '../types';

interface AuthPageProps {
  onNavigate: (page: PageView) => void;
}

function isValidEmail(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
}

function isValidMobile(val: string): boolean {
  const digits = val.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function LoginPage({ onNavigate }: AuthPageProps) {
  const { t } = useTranslation();
  const { setSession } = useAuth();
  const { showToast } = useToast();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanId = identifier.trim();
    if (!cleanId) {
      setError('Please enter your registered mobile number or email address.');
      return;
    }
    if (cleanId.includes('@')) {
      if (!isValidEmail(cleanId)) {
        setError('Please enter a valid email address.');
        return;
      }
    } else if (!isValidMobile(cleanId)) {
      setError('Please enter a valid 10 to 15 digit mobile number or email address.');
      return;
    }

    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: cleanId,
          password,
          rememberMe,
          portal: 'customer',
        }),
      });
      setSession(res);
      showToast(`Welcome back, ${res.user.name}!`, 'success');
      onNavigate('home');
    } catch (err: any) {
      setError(err.message || 'Sign in failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoSession = async (account: 'passenger' | 'driver') => {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/demo-session', {
        method: 'POST',
        body: JSON.stringify({ account }),
      });
      setSession(res);
      showToast(`Signed in as ${res.user.name}`, 'success');
      onNavigate('home');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
      <div className="grid lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Info Panel */}
        <div className="lg:col-span-5 rounded-2xl bg-neutral-950 text-white p-6 sm:p-8 flex flex-col justify-between border border-neutral-800">
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-300 hover:text-[#F9C935] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Homepage
            </button>

            <div className="pt-2">
              <span className="inline-block px-2.5 py-1 rounded-md bg-[#F9C935] text-neutral-950 text-xs font-extrabold">
                Customer Sign In
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-3 leading-tight">
                Your Ride, Your Way
              </h1>
              <p className="text-xs sm:text-sm text-neutral-300 mt-2 leading-relaxed">
                Sign in with your mobile number or email to book Bike, Auto, and Cab rides, track trips live on OpenStreetMap, and manage your profile.
              </p>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-neutral-800 space-y-3 text-xs text-neutral-300">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#F9C935] shrink-0" />
              <span>Bcrypt-hashed passwords &amp; token-verified sessions</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Phone className="w-4 h-4 text-[#F9C935] shrink-0" />
              <span>Sign in with registered mobile number or email</span>
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="lg:col-span-7 rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 sm:p-8 shadow-[6px_6px_0px_0px_#F9C935]">
          <h2 className="text-2xl font-extrabold text-neutral-950 dark:text-white">{t('auth.loginTitle')}</h2>
          <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            Enter your mobile number or email and password to continue.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="login-identifier"
                className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5"
              >
                Mobile Number or Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5 pointer-events-none" />
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="+91 98450 11223 or you@example.com"
                  className="w-full min-h-[46px] pl-10 pr-4 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5"
              >
                {t('auth.password')}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Enter your password"
                  className="w-full min-h-[46px] pl-10 pr-12 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-2 p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1">
              <label className="inline-flex items-center gap-2 font-medium text-neutral-700 dark:text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-neutral-300 accent-[#eab308]"
                />
                <span>Remember me</span>
              </label>

              <button
                type="button"
                onClick={() => onNavigate('forgot-password')}
                className="font-bold text-neutral-950 dark:text-[#F9C935] hover:underline cursor-pointer"
              >
                {t('auth.forgotLink')}
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] py-3 px-6 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{t('auth.loginBtn')}</span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="mt-5 text-center text-xs text-neutral-600 dark:text-neutral-400 space-y-2">
            <div>
              New to CommuteShare?{' '}
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="font-extrabold text-neutral-950 dark:text-[#F9C935] hover:underline cursor-pointer"
              >
                Create new account
              </button>
            </div>
            <div>
              Driving with CommuteShare?{' '}
              <button
                type="button"
                onClick={() => onNavigate('driver-login')}
                className="font-extrabold text-neutral-950 dark:text-[#F9C935] hover:underline cursor-pointer"
              >
                Driver Partner Sign In
              </button>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-neutral-200 dark:border-neutral-800">
            <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mb-2.5">
              Quick Sample Customer Account (Server-Verified Session):
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleDemoSession('passenger')}
                className="min-h-[42px] py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              >
                {t('auth.demoPassenger')}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('driver-register')}
                className="min-h-[42px] py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
              >
                Become a Driver Partner →
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RegisterPage({ onNavigate }: AuthPageProps) {
  const { t } = useTranslation();
  const { setSession } = useAuth();
  const { showToast } = useToast();

  const [role, setRole] = useState<'passenger' | 'driver'>('passenger');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [referralCode, setReferralCode] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [vehicleMake, setVehicleMake] = useState('');
  const [vehicleModel, setVehicleModel] = useState('');
  const [plateNumber, setPlateNumber] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (name.trim().length < 2) {
      errs.name = 'Please enter your full name (at least 2 characters).';
    }
    if (!isValidMobile(phone)) {
      errs.phone = 'Enter a valid 10 to 15 digit mobile number (e.g. +91 98765 43210).';
    }
    if (!isValidEmail(email)) {
      errs.email = 'Enter a valid email address (e.g. name@example.com).';
    }
    if (password.length < 6) {
      errs.password = 'Password must be at least 6 characters.';
    }
    if (!confirmPassword) {
      errs.confirmPassword = 'Please confirm your password.';
    } else if (password !== confirmPassword) {
      errs.confirmPassword = 'Password and confirm password do not match.';
    }
    if (!acceptTerms) {
      errs.acceptTerms = 'You must agree to the Terms and Conditions to create an account.';
    }
    if (role === 'driver') {
      if (!licenseNumber.trim()) errs.licenseNumber = 'Driving license number is required for drivers.';
      if (!vehicleMake.trim()) errs.vehicleMake = 'Vehicle make is required for drivers.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');
    if (!validate()) return;

    setLoading(true);
    try {
      const payload: Record<string, any> = {
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim().toLowerCase(),
        password,
        confirmPassword,
        acceptTerms,
        role,
        referralCode: referralCode.trim() || undefined,
      };
      if (role === 'driver') {
        payload.vehicle = {
          licenseNumber: licenseNumber.trim(),
          make: vehicleMake.trim(),
          model: vehicleModel.trim() || 'Sedan',
          plateNumber: plateNumber.trim(),
        };
      }

      const res = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSession(res);
      showToast('Account created successfully! Welcome to CommuteShare.', 'success');
      onNavigate('home');
    } catch (err: any) {
      setServerError(err.message || 'Could not create account.');
    } finally {
      setLoading(false);
    }
  };

  const clearFieldError = (field: string) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (serverError) setServerError('');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:py-12">
      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Left Info Panel */}
        <div className="lg:col-span-5 rounded-2xl bg-neutral-950 text-white p-6 sm:p-8 border border-neutral-800 space-y-6">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-300 hover:text-[#F9C935] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Homepage
          </button>

          <div>
            <span className="inline-block px-2.5 py-1 rounded-md bg-[#F9C935] text-neutral-950 text-xs font-extrabold">
              Create Customer Account
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-3 leading-tight">
              Join CommuteShare in Seconds
            </h1>
            <p className="text-xs sm:text-sm text-neutral-300 mt-2 leading-relaxed">
              Create your account once to book Bike, Auto, and Cab rides, unlock WELCOME20 savings, and access your personal trip &amp; safety dashboard.
            </p>
          </div>

          <div className="pt-4 border-t border-neutral-800 space-y-3 text-xs text-neutral-300">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#F9C935] shrink-0 mt-0.5" />
              <span>Duplicate email &amp; mobile number protection built in</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#F9C935] shrink-0 mt-0.5" />
              <span>50 welcome reward points + WELCOME20 eligible ride discount</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#F9C935] shrink-0 mt-0.5" />
              <span>Verified driver checks &amp; live OpenStreetMap safety sharing</span>
            </div>
          </div>
        </div>

        {/* Right Signup Form */}
        <div className="lg:col-span-7 rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 sm:p-8 shadow-[6px_6px_0px_0px_#F9C935]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-extrabold text-neutral-950 dark:text-white">Create Account</h2>
              <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-1">
                All fields marked below are validated before account creation.
              </p>
            </div>
          </div>

          {/* Account Type Segmented Selector */}
          <div className="mt-5 grid grid-cols-2 gap-2 p-1 bg-neutral-100 dark:bg-neutral-800 rounded-xl">
            <button
              type="button"
              onClick={() => setRole('passenger')}
              className={`min-h-[40px] py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                role === 'passenger'
                  ? 'bg-[#F9C935] text-neutral-950 shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              Customer / {t('auth.passenger')}
            </button>
            <button
              type="button"
              onClick={() => setRole('driver')}
              className={`min-h-[40px] py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                role === 'driver'
                  ? 'bg-[#F9C935] text-neutral-950 shadow-sm'
                  : 'text-neutral-600 dark:text-neutral-300'
              }`}
            >
              {t('auth.driver')}
            </button>
          </div>

          {serverError && (
            <div
              role="alert"
              className="mt-4 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{serverError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            {/* Full Name */}
            <div>
              <label
                htmlFor="reg-name"
                className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1"
              >
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5 pointer-events-none" />
                <input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    clearFieldError('name');
                  }}
                  placeholder="Enter your full name"
                  className="w-full min-h-[46px] pl-10 pr-4 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
              {fieldErrors.name && <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">{fieldErrors.name}</p>}
            </div>

            {/* Mobile Number + Email Address */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="reg-phone"
                  className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1"
                >
                  Mobile Number
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5 pointer-events-none" />
                  <input
                    id="reg-phone"
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      clearFieldError('phone');
                    }}
                    placeholder="+91 98765 43210"
                    className="w-full min-h-[46px] pl-10 pr-4 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                  />
                </div>
                {fieldErrors.phone && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">{fieldErrors.phone}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5 pointer-events-none" />
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearFieldError('email');
                    }}
                    placeholder="you@example.com"
                    className="w-full min-h-[46px] pl-10 pr-4 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                  />
                </div>
                {fieldErrors.email && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">{fieldErrors.email}</p>
                )}
              </div>
            </div>

            {/* Password + Confirm Password */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="reg-password"
                  className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5 pointer-events-none" />
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearFieldError('password');
                    }}
                    placeholder="Min. 6 characters"
                    className="w-full min-h-[46px] pl-10 pr-11 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-2 p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">{fieldErrors.password}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="reg-confirm-password"
                  className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5 pointer-events-none" />
                  <input
                    id="reg-confirm-password"
                    type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      clearFieldError('confirmPassword');
                    }}
                    placeholder="Re-enter password"
                    className="w-full min-h-[46px] pl-10 pr-11 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((p) => !p)}
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-2 top-2 p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {fieldErrors.confirmPassword && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">{fieldErrors.confirmPassword}</p>
                )}
              </div>
            </div>

            {/* Optional Referral Code */}
            <div>
              <label
                htmlFor="reg-referral"
                className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1"
              >
                {t('auth.referralCode')} (Optional)
              </label>
              <input
                id="reg-referral"
                type="text"
                value={referralCode}
                onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                placeholder="e.g. CS-ARJ101"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono uppercase rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>

            {/* Driver Vehicle Fields if Driver selected */}
            {role === 'driver' && (
              <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
                <p className="text-xs font-bold text-neutral-800 dark:text-neutral-200">Driver &amp; Vehicle Details</p>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <input
                      type="text"
                      value={licenseNumber}
                      onChange={(e) => {
                        setLicenseNumber(e.target.value);
                        clearFieldError('licenseNumber');
                      }}
                      placeholder={t('auth.licenseNumber')}
                      className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                    />
                    {fieldErrors.licenseNumber && (
                      <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">{fieldErrors.licenseNumber}</p>
                    )}
                  </div>
                  <input
                    type="text"
                    value={plateNumber}
                    onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                    placeholder={t('auth.plateNumber')}
                    className="w-full min-h-[42px] px-3 py-2 text-xs font-mono uppercase rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                  />
                  <div>
                    <input
                      type="text"
                      value={vehicleMake}
                      onChange={(e) => {
                        setVehicleMake(e.target.value);
                        clearFieldError('vehicleMake');
                      }}
                      placeholder={t('auth.vehicleMake')}
                      className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                    />
                    {fieldErrors.vehicleMake && (
                      <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">{fieldErrors.vehicleMake}</p>
                    )}
                  </div>
                  <input
                    type="text"
                    value={vehicleModel}
                    onChange={(e) => setVehicleModel(e.target.value)}
                    placeholder={t('auth.vehicleModel')}
                    className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                  />
                </div>
              </div>
            )}

            {/* Terms and Conditions Checkbox */}
            <div>
              <label className="flex items-start gap-2.5 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptTerms}
                  onChange={(e) => {
                    setAcceptTerms(e.target.checked);
                    clearFieldError('acceptTerms');
                  }}
                  className="mt-0.5 w-4 h-4 rounded border-neutral-300 accent-[#eab308]"
                />
                <span>
                  I agree to the{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('terms')}
                    className="font-bold underline text-neutral-950 dark:text-[#F9C935] cursor-pointer"
                  >
                    Terms and Conditions
                  </button>{' '}
                  and community safety guidelines.
                </span>
              </label>
              {fieldErrors.acceptTerms && (
                <p className="text-xs text-rose-600 dark:text-rose-400 mt-1">{fieldErrors.acceptTerms}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] py-3 px-6 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Create Account</span>
            </button>
          </form>

          <div className="mt-5 text-center text-xs text-neutral-600 dark:text-neutral-400">
            Already have an account?{' '}
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="font-extrabold text-neutral-950 dark:text-[#F9C935] hover:underline cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ForgotPasswordPage({ onNavigate }: AuthPageProps) {
  const { showToast } = useToast();

  const [step, setStep] = useState<'request' | 'verify'>('request');
  const [identifier, setIdentifier] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [statusLoading, setStatusLoading] = useState(true);
  const [verificationStatus, setVerificationStatus] = useState<{
    configured: boolean;
    emailConfigured: boolean;
    smsConfigured: boolean;
    missingConfig: string[];
  } | null>(null);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest<{
      configured: boolean;
      emailConfigured: boolean;
      smsConfigured: boolean;
      missingConfig: string[];
    }>('/api/auth/verification-status')
      .then((res) => {
        if (active) setVerificationStatus(res);
      })
      .catch(() => {
        // ignore
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRequestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const cleanId = identifier.trim();
    if (!cleanId) {
      setError('Please enter your registered email address or mobile number.');
      return;
    }
    if (cleanId.includes('@') && !isValidEmail(cleanId)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!cleanId.includes('@') && !isValidMobile(cleanId)) {
      setError('Please enter a valid 10 to 15 digit mobile number or email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ message: string; verificationConfigured?: boolean }>(
        '/api/auth/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ identifier: cleanId }),
        }
      );
      setSuccess(res.message);
      showToast(res.message, 'success');
      setStep('verify');
    } catch (err: any) {
      setError(err.message || 'Could not start password reset verification.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!/^\d{6}$/.test(code.trim())) {
      setError('Please enter the 6-digit verification code sent to your email or mobile.');
      return;
    }
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirm password do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          identifier: identifier.trim(),
          code: code.trim(),
          newPassword,
          confirmPassword,
        }),
      });
      setSuccess(res.message);
      showToast(res.message, 'success');
      setTimeout(() => onNavigate('login'), 1200);
    } catch (err: any) {
      setError(err.message || 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
      <div className="rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 sm:p-8 shadow-[6px_6px_0px_0px_#F9C935]">
        <button
          type="button"
          onClick={() => onNavigate('login')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-600 dark:text-neutral-300 hover:text-neutral-950 dark:hover:text-[#F9C935] cursor-pointer mb-4"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Sign In
        </button>

        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl bg-[#F9C935] text-neutral-950 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-neutral-950 dark:text-white">Reset Password</h1>
            <p className="text-xs text-neutral-600 dark:text-neutral-400">
              Secure account verification via configured delivery provider
            </p>
          </div>
        </div>

        {/* Clear notice when real verification service is not configured */}
        {!statusLoading && verificationStatus && !verificationStatus.configured && (
          <div className="mt-4 p-4 rounded-xl border border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-xs text-neutral-900 dark:text-amber-100 space-y-2">
            <div className="font-bold flex items-center gap-2 text-amber-900 dark:text-[#F9C935]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              Real OTP Delivery Service Not Configured
            </div>
            <p className="leading-relaxed text-neutral-700 dark:text-neutral-300">
              This app does not simulate OTP codes. To enable real password reset verification, configure at least one provider in your environment secrets:
            </p>
            <ul className="list-disc pl-4 space-y-1 font-mono text-[11px] text-neutral-800 dark:text-amber-200">
              {verificationStatus.missingConfig.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="mt-4 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs font-medium text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{success}</span>
          </div>
        )}

        {step === 'request' ? (
          <form onSubmit={handleRequestCode} noValidate className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="forgot-identifier"
                className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5"
              >
                Registered Email Address or Mobile Number
              </label>
              <input
                id="forgot-identifier"
                type="text"
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  if (error) setError('');
                }}
                placeholder="you@example.com or +91 98765 43210"
                className="w-full min-h-[46px] px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] py-3 px-6 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Send Verification Code</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleResetPassword} noValidate className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="reset-code"
                className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5"
              >
                6-Digit Verification Code
              </label>
              <input
                id="reset-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Enter 6-digit code"
                className="w-full min-h-[46px] px-3.5 py-2.5 text-sm font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="reset-new-pw"
                className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5"
              >
                New Password
              </label>
              <div className="relative">
                <input
                  id="reset-new-pw"
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="w-full min-h-[46px] pl-3.5 pr-11 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((p) => !p)}
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-2 p-1.5 rounded-lg text-neutral-500 cursor-pointer"
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="reset-confirm-pw"
                className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5"
              >
                Confirm New Password
              </label>
              <input
                id="reset-confirm-pw"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full min-h-[46px] px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setStep('request')}
                className="px-4 py-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-800 dark:text-neutral-200 cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 min-h-[48px] py-3 px-6 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Update Password</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
