import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bike,
  Calendar,
  Car,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Upload,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest, fileToUploadPayload, FileUploadPayload } from '../lib/api';
import { PageView, VehicleMode } from '../types';

interface DriverAuthProps {
  onNavigate: (page: PageView) => void;
}

function isValidEmail(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
}

function isValidMobile(val: string): boolean {
  const digits = val.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

function isAdultDob(dobStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) return false;
  const dob = new Date(`${dobStr}T00:00:00Z`);
  if (Number.isNaN(dob.getTime())) return false;
  const now = new Date();
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) age--;
  return age >= 18 && age <= 100;
}

export function DriverLoginPage({ onNavigate }: DriverAuthProps) {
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
      const res = await apiRequest('/api/driver/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier: cleanId,
          password,
          rememberMe,
        }),
      });
      setSession(res);
      showToast(`Welcome back, Captain ${res.user.name}!`, 'success');
      onNavigate('driver-dashboard');
    } catch (err: any) {
      setError(err.message || 'Driver sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSampleDriver = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/demo-session', {
        method: 'POST',
        body: JSON.stringify({ account: 'driver' }),
      });
      setSession(res);
      showToast(`Signed in as approved partner ${res.user.name}`, 'success');
      onNavigate('driver-dashboard');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
      <div className="grid lg:grid-cols-12 gap-8 items-stretch">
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
                Driver Partner Portal
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-3 leading-tight">
                Drive, Earn &amp; Control Your Schedule
              </h1>
              <p className="text-xs sm:text-sm text-neutral-300 mt-2 leading-relaxed">
                Sign in to manage your Online / Offline availability, accept verified passenger requests, publish Bike, Auto, or Cab rides, and track earnings.
              </p>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-neutral-800 space-y-3 text-xs text-neutral-300">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#F9C935] shrink-0" />
              <span>Private document verification &amp; role-protected dashboard</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Car className="w-4 h-4 text-[#F9C935] shrink-0" />
              <span>Dedicated portal for Bike, Auto, and Cab partners</span>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="text-xs font-bold text-[#F9C935] hover:underline cursor-pointer"
              >
                Looking to book a ride? Customer Sign In →
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 sm:p-8 shadow-[6px_6px_0px_0px_#F9C935]">
          <h2 className="text-2xl font-extrabold text-neutral-950 dark:text-white">Driver Sign In</h2>
          <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            Enter your registered mobile number or email and driver password.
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
                htmlFor="driver-login-id"
                className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5"
              >
                Mobile Number or Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5 pointer-events-none" />
                <input
                  id="driver-login-id"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="+91 98450 11223 or driver@example.com"
                  className="w-full min-h-[46px] pl-10 pr-4 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="driver-login-pw"
                className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5 pointer-events-none" />
                <input
                  id="driver-login-pw"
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
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] py-3 px-6 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Sign In to Driver Dashboard</span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          <div className="mt-5 text-center text-xs text-neutral-600 dark:text-neutral-400">
            New driver partner?{' '}
            <button
              type="button"
              onClick={() => onNavigate('driver-register')}
              className="font-extrabold text-neutral-950 dark:text-[#F9C935] hover:underline cursor-pointer"
            >
              Register as a Driver
            </button>
          </div>

          <div className="mt-6 pt-5 border-t border-neutral-200 dark:border-neutral-800">
            <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mb-2">
              Explore Approved Driver Partner View:
            </p>
            <button
              type="button"
              disabled={loading}
              onClick={handleSampleDriver}
              className="w-full min-h-[42px] py-2 px-3 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-semibold text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              Sign in as Demo Driver (Arjun Mehta · Approved)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DriverRegisterPage({ onNavigate }: DriverAuthProps) {
  const { setSession } = useAuth();
  const { showToast } = useToast();

  // Personal fields
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [address, setAddress] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);

  // Vehicle fields
  const [vehicleType, setVehicleType] = useState<VehicleMode>('bike');
  const [plateNumber, setPlateNumber] = useState('');
  const [model, setModel] = useState('');
  const [color, setColor] = useState('');
  const [seatsCapacity, setSeatsCapacity] = useState(1);
  const [fuelType, setFuelType] = useState<'petrol' | 'diesel' | 'ev' | 'hybrid' | 'cng'>('petrol');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [rcNumber, setRcNumber] = useState('');
  const [rcDetails, setRcDetails] = useState('');
  const [insuranceNumber, setInsuranceNumber] = useState('');
  const [insuranceExpiry, setInsuranceExpiry] = useState('');
  const [insuranceDetails, setInsuranceDetails] = useState('');

  // Private Uploads
  const [profilePhoto, setProfilePhoto] = useState<FileUploadPayload | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('');
  const [licenseDoc, setLicenseDoc] = useState<FileUploadPayload | null>(null);
  const [rcDoc, setRcDoc] = useState<FileUploadPayload | null>(null);
  const [insuranceDoc, setInsuranceDoc] = useState<FileUploadPayload | null>(null);

  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState('');

  const handleVehicleModeChange = (mode: VehicleMode) => {
    setVehicleType(mode);
    if (mode === 'bike') setSeatsCapacity(1);
    else if (mode === 'auto') setSeatsCapacity(3);
    else setSeatsCapacity(4);
  };

  const handleFileSelect = async (
    file: File | undefined,
    kind: 'profile_photo' | 'license' | 'rc' | 'insurance'
  ) => {
    if (!file) return;
    try {
      const payload = await fileToUploadPayload(file, kind !== 'profile_photo');
      if (kind === 'profile_photo') {
        setProfilePhoto(payload);
        setPhotoPreviewUrl(payload.dataBase64);
      } else if (kind === 'license') {
        setLicenseDoc(payload);
      } else if (kind === 'rc') {
        setRcDoc(payload);
      } else {
        setInsuranceDoc(payload);
      }
      setFieldErrors((prev) => ({ ...prev, [kind]: '' }));
    } catch (err: any) {
      showToast(err.message || 'Invalid file', 'error');
    }
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (name.trim().length < 2) errs.name = 'Full name must be at least 2 characters.';
    if (!isValidMobile(phone)) errs.phone = 'Enter a valid 10 to 15 digit mobile number.';
    if (!isValidEmail(email)) errs.email = 'Enter a valid email address.';
    if (!isAdultDob(dateOfBirth)) errs.dateOfBirth = 'Driver must be at least 18 years old.';
    if (address.trim().length < 5) errs.address = 'Enter your full residential address.';
    if (password.length < 6) errs.password = 'Password must be at least 6 characters.';
    if (confirmPassword !== password) errs.confirmPassword = 'Passwords do not match.';
    if (!profilePhoto) errs.profile_photo = 'Please upload your profile photo.';
    if (plateNumber.trim().replace(/\s+/g, '').length < 5) {
      errs.plateNumber = 'Enter a valid vehicle registration number.';
    }
    if (!model.trim()) errs.model = 'Enter your vehicle model.';
    if (!color.trim()) errs.color = 'Enter your vehicle colour.';
    if (licenseNumber.trim().length < 5) errs.licenseNumber = 'Enter a valid driving licence number.';
    if (!rcNumber.trim()) errs.rcNumber = 'Enter your RC number.';
    if (!insuranceNumber.trim()) errs.insuranceNumber = 'Enter your insurance policy number.';
    if (!licenseDoc) errs.license = 'Upload your Driving Licence image or PDF.';
    if (!rcDoc) errs.rc = 'Upload your Vehicle RC image or PDF.';
    if (!insuranceDoc) errs.insurance = 'Upload your Vehicle Insurance image or PDF.';
    if (!acceptTerms) errs.acceptTerms = 'Please accept the Driver Partner Terms & Conditions.';

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');
    if (!validate()) {
      setServerError('Please review the highlighted fields before submitting.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest('/api/driver/register', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          dateOfBirth,
          address: address.trim(),
          password,
          confirmPassword,
          acceptTerms,
          vehicleType,
          plateNumber: plateNumber.trim().toUpperCase(),
          model: model.trim(),
          color: color.trim(),
          seatsCapacity,
          fuelType,
          licenseNumber: licenseNumber.trim().toUpperCase(),
          rcNumber: rcNumber.trim().toUpperCase(),
          rcDetails: rcDetails.trim(),
          insuranceNumber: insuranceNumber.trim().toUpperCase(),
          insuranceExpiry,
          insuranceDetails: insuranceDetails.trim(),
          profilePhoto,
          documents: {
            license: licenseDoc,
            rc: rcDoc,
            insurance: insuranceDoc,
          },
        }),
      });
      setSession(res);
      showToast('Driver registration complete! Documents submitted for verification.', 'success');
      onNavigate('driver-dashboard');
    } catch (err: any) {
      setServerError(err.message || 'Driver registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-[#F9C935] cursor-pointer mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Homepage
          </button>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-950 dark:text-white">
            Driver Partner Registration
          </h1>
          <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-1">
            Register your Bike, Auto, or Cab and securely upload verification documents. All files are stored privately.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('driver-login')}
          className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
        >
          Already registered? Driver Login
        </button>
      </div>

      {serverError && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{serverError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {/* Section 1: Personal Details */}
        <section className="rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 sm:p-7 space-y-5 shadow-[5px_5px_0px_0px_#F9C935]">
          <div className="flex items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-amber-700 dark:text-[#F9C935] font-bold">
                Step 1 of 3
              </span>
              <h2 className="text-lg font-extrabold text-neutral-950 dark:text-white">Personal Details &amp; Photo</h2>
            </div>
            <User className="w-5 h-5 text-neutral-400" />
          </div>

          {/* Profile Photo Picker */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800">
            <div className="w-16 h-16 rounded-xl overflow-hidden bg-[#F9C935] text-neutral-950 flex items-center justify-center shrink-0 border border-neutral-300 dark:border-neutral-700">
              {photoPreviewUrl ? (
                <img src={photoPreviewUrl} alt="Profile preview" className="w-full h-full object-cover" />
              ) : (
                <User className="w-7 h-7" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <label className="block text-xs font-bold text-neutral-900 dark:text-white">
                Driver Profile Photo *
              </label>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                Clear portrait photo (JPG, PNG, or WebP, max 5 MB). Stored in private server storage.
              </p>
              <label className="mt-2 inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-neutral-950 dark:bg-[#F9C935] text-white dark:text-neutral-950 text-xs font-bold cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{profilePhoto ? 'Change Photo' : 'Upload Profile Photo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => handleFileSelect(e.target.files?.[0], 'profile_photo')}
                />
              </label>
              {profilePhoto && (
                <span className="ml-3 text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
                  {profilePhoto.fileName} ({Math.round(profilePhoto.sizeBytes / 1024)} KB)
                </span>
              )}
              {fieldErrors.profile_photo && (
                <p className="text-[11px] text-rose-600 mt-1 font-medium">{fieldErrors.profile_photo}</p>
              )}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Karthik Shetty"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
              {fieldErrors.name && <p className="text-[11px] text-rose-600 mt-1">{fieldErrors.name}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Mobile Number *
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5 pointer-events-none" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
              {fieldErrors.phone && <p className="text-[11px] text-rose-600 mt-1">{fieldErrors.phone}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Email Address *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5 pointer-events-none" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="driver@example.com"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
              {fieldErrors.email && <p className="text-[11px] text-rose-600 mt-1">{fieldErrors.email}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Date of Birth * (18+ years)
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5 pointer-events-none" />
                <input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
              {fieldErrors.dateOfBirth && <p className="text-[11px] text-rose-600 mt-1">{fieldErrors.dateOfBirth}</p>}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Residential Address *
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 text-neutral-400 absolute left-3.5 top-3.5 pointer-events-none" />
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House/Flat No., Street, Area, City, PIN"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
              {fieldErrors.address && <p className="text-[11px] text-rose-600 mt-1">{fieldErrors.address}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Password *
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="w-full min-h-[44px] pl-3.5 pr-11 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label="Toggle password visibility"
                  className="absolute right-2 top-2 p-1.5 text-neutral-500 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.password && <p className="text-[11px] text-rose-600 mt-1">{fieldErrors.password}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Confirm Password *
              </label>
              <div className="relative">
                <input
                  type={showConfirm ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full min-h-[44px] pl-3.5 pr-11 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((p) => !p)}
                  aria-label="Toggle confirm password visibility"
                  className="absolute right-2 top-2 p-1.5 text-neutral-500 cursor-pointer"
                >
                  {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {fieldErrors.confirmPassword && (
                <p className="text-[11px] text-rose-600 mt-1">{fieldErrors.confirmPassword}</p>
              )}
            </div>
          </div>
        </section>

        {/* Section 2: Vehicle & Legal Details */}
        <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 sm:p-7 space-y-5">
          <div className="flex items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-amber-700 dark:text-[#F9C935] font-bold">
                Step 2 of 3
              </span>
              <h2 className="text-lg font-extrabold text-neutral-950 dark:text-white">
                Vehicle Registration, RC &amp; Insurance
              </h2>
            </div>
            <Car className="w-5 h-5 text-neutral-400" />
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-2">
              Select Vehicle Type *
            </label>
            <div className="grid grid-cols-3 gap-3">
              {(
                [
                  { id: 'bike', label: 'Bike', desc: '1 passenger seat', icon: Bike },
                  { id: 'auto', label: 'Auto', desc: 'Up to 3 seats', icon: Car },
                  { id: 'cab', label: 'Cab', desc: 'Up to 4-6 seats', icon: Car },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = vehicleType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleVehicleModeChange(item.id)}
                    className={`p-3.5 rounded-xl border-2 text-left transition-all cursor-pointer ${
                      active
                        ? 'border-neutral-950 dark:border-[#F9C935] bg-[#F9C935] text-neutral-950'
                        : 'border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-neutral-800 dark:text-neutral-200 hover:border-neutral-400'
                    }`}
                  >
                    <Icon className="w-5 h-5 mb-1.5" />
                    <div className="text-sm font-extrabold">{item.label}</div>
                    <div className={`text-[11px] ${active ? 'text-neutral-900' : 'text-neutral-500'}`}>
                      {item.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Vehicle Registration Number *
              </label>
              <input
                type="text"
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                placeholder="KA05MN4821"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono uppercase rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
              {fieldErrors.plateNumber && <p className="text-[11px] text-rose-600 mt-1">{fieldErrors.plateNumber}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Vehicle Model *
              </label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={vehicleType === 'bike' ? 'Honda Activa 6G' : vehicleType === 'auto' ? 'Bajaj RE' : 'Maruti Dzire'}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
              {fieldErrors.model && <p className="text-[11px] text-rose-600 mt-1">{fieldErrors.model}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Vehicle Colour *
              </label>
              <input
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="Yellow & Black / White"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
              {fieldErrors.color && <p className="text-[11px] text-rose-600 mt-1">{fieldErrors.color}</p>}
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Driving Licence Number *
              </label>
              <input
                type="text"
                value={licenseNumber}
                onChange={(e) => setLicenseNumber(e.target.value.toUpperCase())}
                placeholder="KA05-20210048912"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono uppercase rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
              {fieldErrors.licenseNumber && (
                <p className="text-[11px] text-rose-600 mt-1">{fieldErrors.licenseNumber}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Fuel Type
              </label>
              <select
                value={fuelType}
                onChange={(e) => setFuelType(e.target.value as any)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              >
                <option value="petrol">Petrol</option>
                <option value="ev">Electric (EV)</option>
                <option value="cng">CNG</option>
                <option value="diesel">Diesel</option>
                <option value="hybrid">Hybrid</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Passenger Seat Capacity
              </label>
              <input
                type="number"
                min={1}
                max={7}
                value={seatsCapacity}
                onChange={(e) => setSeatsCapacity(Math.min(7, Math.max(1, Number(e.target.value) || 1)))}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                RC Certificate Number *
              </label>
              <input
                type="text"
                value={rcNumber}
                onChange={(e) => setRcNumber(e.target.value.toUpperCase())}
                placeholder="RC-KA05-882190"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono uppercase rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
              {fieldErrors.rcNumber && <p className="text-[11px] text-rose-600 mt-1">{fieldErrors.rcNumber}</p>}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Registration Certificate (RC) Details
              </label>
              <input
                type="text"
                value={rcDetails}
                onChange={(e) => setRcDetails(e.target.value)}
                placeholder="RTO office, registration year, validity"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Insurance Policy Number *
              </label>
              <input
                type="text"
                value={insuranceNumber}
                onChange={(e) => setInsuranceNumber(e.target.value.toUpperCase())}
                placeholder="POL-2026-991023"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono uppercase rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
              {fieldErrors.insuranceNumber && (
                <p className="text-[11px] text-rose-600 mt-1">{fieldErrors.insuranceNumber}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Insurance Expiry Date
              </label>
              <input
                type="date"
                value={insuranceExpiry}
                onChange={(e) => setInsuranceExpiry(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-800 dark:text-neutral-200 mb-1.5">
                Insurance Provider / Cover Details
              </label>
              <input
                type="text"
                value={insuranceDetails}
                onChange={(e) => setInsuranceDetails(e.target.value)}
                placeholder="e.g. HDFC ERGO Comprehensive"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>
          </div>
        </section>

        {/* Section 3: Private Document Uploads */}
        <section className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 sm:p-7 space-y-5">
          <div className="flex items-center justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-amber-700 dark:text-[#F9C935] font-bold">
                Step 3 of 3
              </span>
              <h2 className="text-lg font-extrabold text-neutral-950 dark:text-white">
                Secure Document Uploads
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                JPG, PNG, WebP, or PDF (max 5 MB each). Files are stored in private server storage, accessible only to you and verified Administrators.
              </p>
            </div>
            <FileText className="w-5 h-5 text-neutral-400 shrink-0" />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            {(
              [
                {
                  key: 'license' as const,
                  title: 'Driving Licence *',
                  file: licenseDoc,
                  err: fieldErrors.license,
                },
                {
                  key: 'rc' as const,
                  title: 'Vehicle RC Document *',
                  file: rcDoc,
                  err: fieldErrors.rc,
                },
                {
                  key: 'insurance' as const,
                  title: 'Insurance Policy *',
                  file: insuranceDoc,
                  err: fieldErrors.insurance,
                },
              ] as const
            ).map((item) => (
              <div
                key={item.key}
                className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="text-xs font-bold text-neutral-950 dark:text-white">{item.title}</div>
                  {item.file ? (
                    <div className="mt-2 text-[11px] font-mono text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 break-all">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {item.file.fileName} ({Math.round(item.file.sizeBytes / 1024)} KB)
                      </span>
                    </div>
                  ) : (
                    <p className="text-[11px] text-neutral-500 mt-1">No file chosen yet</p>
                  )}
                  {item.err && <p className="text-[11px] text-rose-600 mt-1">{item.err}</p>}
                </div>

                <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-bold text-neutral-900 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{item.file ? 'Replace File' : 'Select File'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="hidden"
                    onChange={(e) => handleFileSelect(e.target.files?.[0], item.key)}
                  />
                </label>
              </div>
            ))}
          </div>

          <div className="pt-2">
            <label className="inline-flex items-start gap-2.5 text-xs text-neutral-700 dark:text-neutral-300 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptTerms}
                onChange={(e) => setAcceptTerms(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded border-neutral-300 accent-[#eab308]"
              />
              <span>
                I confirm all submitted vehicle details and documents are genuine, and agree to the CommuteShare Driver Terms &amp; Safety Policy.
              </span>
            </label>
            {fieldErrors.acceptTerms && <p className="text-[11px] text-rose-600 mt-1">{fieldErrors.acceptTerms}</p>}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[50px] py-3.5 px-6 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Submit Driver Registration for Verification</span>
            {!loading && <ArrowRight className="w-4 h-4" />}
          </button>
        </section>
      </form>
    </div>
  );
}
