import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  Phone,
  PhoneCall,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { PageView } from '../types';

interface ProfileSafetyPageProps {
  onRequireAuth: () => void;
  onNavigate?: (page: PageView) => void;
}

const PRESET_AVATARS = [
  { label: 'Default Initials', url: '' },
  { label: 'Portrait A', url: '/src/assets/images/driver_avatar_arjun_1797252126083.jpg' },
  { label: 'Portrait B', url: '/src/assets/images/driver_avatar_priya_1797252127713.jpg' },
];

export function ProfileSafetyPage({ onRequireAuth, onNavigate }: ProfileSafetyPageProps) {
  const { t } = useTranslation();
  const { user, driver, vehicles, refreshProfile, logout } = useAuth();
  const { showToast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [ecName, setEcName] = useState(user?.emergencyContact?.name || '');
  const [ecPhone, setEcPhone] = useState(user?.emergencyContact?.phone || '');
  const [ecRelation, setEcRelation] = useState(user?.emergencyContact?.relation || '');

  // Driver vehicle fields
  const [driverBio, setDriverBio] = useState(driver?.bio || '');
  const [licenseNumber, setLicenseNumber] = useState(driver?.licenseNumber || '');
  const [vehMake, setVehMake] = useState(vehicles[0]?.make || '');
  const [vehModel, setVehModel] = useState(vehicles[0]?.model || '');
  const [vehColor, setVehColor] = useState(vehicles[0]?.color || '');
  const [vehPlate, setVehPlate] = useState(vehicles[0]?.plateNumber || '');
  const [vehFuel, setVehFuel] = useState<'petrol' | 'diesel' | 'ev' | 'hybrid' | 'cng'>(vehicles[0]?.fuelType || 'petrol');
  const [savingProfile, setSavingProfile] = useState(false);

  // Change password fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [changingPw, setChangingPw] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  // Safety report & SOS
  const [reportCategory, setReportCategory] = useState('unsafe_driving');
  const [reportDesc, setReportDesc] = useState('');
  const [myReports, setMyReports] = useState<any[]>([]);
  const [sosOpen, setSosOpen] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name);
    setEmail(user.email);
    setPhone(user.phone);
    setAvatarUrl(user.avatarUrl || '');
    setAvatarBroken(false);
    setEcName(user.emergencyContact?.name || '');
    setEcPhone(user.emergencyContact?.phone || '');
    setEcRelation(user.emergencyContact?.relation || '');
    setDriverBio(driver?.bio || '');
    setLicenseNumber(driver?.licenseNumber || '');
    if (vehicles[0]) {
      setVehMake(vehicles[0].make);
      setVehModel(vehicles[0].model);
      setVehColor(vehicles[0].color);
      setVehPlate(vehicles[0].plateNumber);
      setVehFuel(vehicles[0].fuelType);
    }
    apiRequest<{ reports: any[] }>('/api/safety/reports/my')
      .then((res) => setMyReports(res.reports || []))
      .catch(() => {});
  }, [user, driver, vehicles]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="p-8 rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900">
          <h1 className="text-2xl font-extrabold text-neutral-950 dark:text-white">{t('profile.title')}</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-2">
            Sign in to view your customer profile, change your password, and access safety tools.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="mt-6 px-6 py-2.5 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-sm font-extrabold cursor-pointer"
          >
            {t('nav.login')}
          </button>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      showToast('Full name must be at least 2 characters.', 'error');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      showToast('Please enter a valid email address.', 'error');
      return;
    }
    const phoneDigits = phone.replace(/\D/g, '');
    if (phoneDigits.length < 10 || phoneDigits.length > 15) {
      showToast('Please enter a valid 10 to 15 digit mobile number.', 'error');
      return;
    }

    setSavingProfile(true);
    try {
      await apiRequest('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          phone: phone.trim(),
          avatarUrl: avatarUrl.trim(),
          emergencyContact: { name: ecName, phone: ecPhone, relation: ecRelation },
          ...(user.role === 'driver'
            ? {
                driverBio,
                licenseNumber,
                vehicle: vehMake
                  ? {
                      _id: vehicles[0]?._id,
                      make: vehMake,
                      model: vehModel,
                      color: vehColor,
                      plateNumber: vehPlate,
                      fuelType: vehFuel,
                    }
                  : undefined,
              }
            : {}),
        }),
      });
      await refreshProfile();
      showToast('Profile details saved successfully.', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');

    if (!currentPassword) {
      setPwError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 6) {
      setPwError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirm password do not match.');
      return;
    }

    setChangingPw(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      setPwSuccess(res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast(res.message, 'success');
    } catch (err: any) {
      setPwError(err.message || 'Could not update password.');
    } finally {
      setChangingPw(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest<{ report: any; message: string }>('/api/safety/report', {
        method: 'POST',
        body: JSON.stringify({ category: reportCategory, description: reportDesc }),
      });
      setMyReports((prev) => [res.report, ...prev]);
      setReportDesc('');
      showToast(res.message, 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleLogout = async () => {
    await logout();
    showToast('You have been signed out.', 'info');
    onNavigate?.('home');
  };

  const copyTripSafetySummary = () => {
    const summary = `CommuteShare Trip Safety Card | Commuter: ${user.name} (${user.phone}) | Emergency Contact: ${
      ecName || 'Not set'
    } ${ecPhone || ''} | Time: ${new Date().toLocaleString()}`;
    navigator.clipboard?.writeText(summary);
    showToast('Trip safety summary copied to clipboard.', 'success');
  };

  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Customer Profile Summary Banner */}
      <div className="p-6 rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-neutral-950 text-white flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4 sm:gap-5">
          {avatarUrl && !avatarBroken ? (
            <img
              src={avatarUrl}
              alt={`${user.name} profile photo`}
              referrerPolicy="no-referrer"
              onError={() => setAvatarBroken(true)}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-[#F9C935] shrink-0"
            />
          ) : (
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#F9C935] text-neutral-950 flex items-center justify-center text-xl font-extrabold shrink-0">
              {initials || 'CS'}
            </div>
          )}

          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white truncate">
              {user.name}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-300">
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-[#F9C935]" />
                {user.phone}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#F9C935]" />
                {user.email}
              </span>
            </div>
            <p className="mt-1.5 text-xs font-mono text-neutral-400">
              <span className="capitalize">{user.role}</span> · Referral: {user.referralCode} · {user.rewardTier} ({user.rewardPoints} pts)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setSosOpen((p) => !p)}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" />
            {t('profile.sosButton')}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            {t('nav.logout')}
          </button>
        </div>
      </div>

      {/* SOS & Share Trip Panel */}
      {sosOpen && (
        <div className="p-6 rounded-2xl border border-rose-300 dark:border-rose-900 bg-rose-50/80 dark:bg-rose-950/30 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-rose-900 dark:text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" /> Emergency &amp; Trip Sharing Tools
            </h2>
            <p className="text-xs text-rose-800 dark:text-rose-300 mt-1">{t('profile.sosDisclaimer')}</p>
          </div>

          <div className="grid sm:grid-cols-4 gap-3 text-xs">
            <a
              href="tel:112"
              className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-rose-200 dark:border-rose-800 flex items-center justify-between font-semibold text-neutral-950 dark:text-white"
            >
              <span>National SOS</span>
              <span className="font-mono text-rose-600 flex items-center gap-1">
                <PhoneCall className="w-3.5 h-3.5" /> 112
              </span>
            </a>
            <a
              href="tel:100"
              className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-rose-200 dark:border-rose-800 flex items-center justify-between font-semibold text-neutral-950 dark:text-white"
            >
              <span>Police</span>
              <span className="font-mono text-rose-600">100</span>
            </a>
            <a
              href="tel:108"
              className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-rose-200 dark:border-rose-800 flex items-center justify-between font-semibold text-neutral-950 dark:text-white"
            >
              <span>Ambulance</span>
              <span className="font-mono text-rose-600">108</span>
            </a>
            <a
              href="tel:1091"
              className="p-3 rounded-xl bg-white dark:bg-neutral-900 border border-rose-200 dark:border-rose-800 flex items-center justify-between font-semibold text-neutral-950 dark:text-white"
            >
              <span>Women Helpline</span>
              <span className="font-mono text-rose-600">1091</span>
            </a>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="text-xs text-neutral-700 dark:text-neutral-300">
              Saved Emergency Contact:{' '}
              <strong>{ecName ? `${ecName} (${ecRelation}) · ${ecPhone}` : 'None saved below'}</strong>
            </div>
            <button
              type="button"
              onClick={copyTripSafetySummary}
              className="px-4 py-2 rounded-lg bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" /> Copy Shareable Trip Details
            </button>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Edit Profile */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 p-6 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-neutral-950 dark:text-white">{t('profile.editProfile')}</h2>
            {user.role === 'driver' && driver && (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-[#F9C935] capitalize">
                <UserCheck className="w-4 h-4" /> {t('profile.verificationStatus')}:{' '}
                {driver.verifiedStatus === 'verified' ? 'approved' : driver.verifiedStatus}
              </span>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="prof-name"
                className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1"
              >
                {t('profile.fullName')}
              </label>
              <input
                id="prof-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>
            <div>
              <label
                htmlFor="prof-phone"
                className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1"
              >
                {t('profile.phone')}
              </label>
              <input
                id="prof-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="prof-email"
              className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1"
            >
              {t('profile.email')}
            </label>
            <input
              id="prof-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="prof-avatar"
              className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1"
            >
              {t('profile.avatarLabel')} URL
            </label>
            <input
              id="prof-avatar"
              type="text"
              value={avatarUrl}
              onChange={(e) => {
                setAvatarUrl(e.target.value);
                setAvatarBroken(false);
              }}
              placeholder="/src/assets/images/driver_avatar_arjun_1797252126083.jpg"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {PRESET_AVATARS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setAvatarUrl(preset.url);
                    setAvatarBroken(false);
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    avatarUrl === preset.url
                      ? 'bg-[#F9C935] border-neutral-950 text-neutral-950'
                      : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800">
            <h3 className="text-sm font-bold text-neutral-950 dark:text-white mb-3">{t('profile.emergencyContact')}</h3>
            <div className="grid sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={ecName}
                onChange={(e) => setEcName(e.target.value)}
                placeholder="Contact name"
                className="min-h-[42px] px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
              <input
                type="tel"
                value={ecPhone}
                onChange={(e) => setEcPhone(e.target.value)}
                placeholder="Phone number"
                className="min-h-[42px] px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
              <input
                type="text"
                value={ecRelation}
                onChange={(e) => setEcRelation(e.target.value)}
                placeholder="Relation (e.g. Parent)"
                className="min-h-[42px] px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>
          </div>

          {user.role === 'driver' && (
            <div className="pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-3">
              <h3 className="text-sm font-bold text-neutral-950 dark:text-white">{t('profile.vehicleSection')}</h3>
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value)}
                  placeholder="Driving License Number"
                  className="min-h-[42px] px-3 py-2 text-xs font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
                <input
                  type="text"
                  value={vehPlate}
                  onChange={(e) => setVehPlate(e.target.value)}
                  placeholder="Vehicle Plate (KA05MN4821)"
                  className="min-h-[42px] px-3 py-2 text-xs font-mono uppercase rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
                <input
                  type="text"
                  value={vehMake}
                  onChange={(e) => setVehMake(e.target.value)}
                  placeholder="Make (e.g. Tata)"
                  className="min-h-[42px] px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
                <input
                  type="text"
                  value={vehModel}
                  onChange={(e) => setVehModel(e.target.value)}
                  placeholder="Model (e.g. Nexon EV)"
                  className="min-h-[42px] px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
                <input
                  type="text"
                  value={vehColor}
                  onChange={(e) => setVehColor(e.target.value)}
                  placeholder="Color"
                  className="min-h-[42px] px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
                <select
                  value={vehFuel}
                  onChange={(e) => setVehFuel(e.target.value as any)}
                  className="min-h-[42px] px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                >
                  <option value="petrol">Petrol</option>
                  <option value="diesel">Diesel</option>
                  <option value="ev">Electric (EV)</option>
                  <option value="hybrid">Hybrid</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={driverBio}
                onChange={(e) => setDriverBio(e.target.value)}
                placeholder="Driver commuter bio..."
                className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={savingProfile}
            className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{t('profile.saveChanges')}</span>
          </button>
        </form>

        {/* Right Column: Change Password + Safety Reports */}
        <div className="lg:col-span-5 space-y-6">
          {/* Change Password Card */}
          <form
            onSubmit={handleChangePassword}
            noValidate
            className="p-6 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-4"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-amber-600 dark:text-[#F9C935]" />
              <h2 className="text-lg font-extrabold text-neutral-950 dark:text-white">Change Password</h2>
            </div>

            {pwError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{pwError}</span>
              </div>
            )}
            {pwSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{pwSuccess}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="pw-current"
                className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1"
              >
                Current Password
              </label>
              <div className="relative">
                <input
                  id="pw-current"
                  type={showCurrentPw ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full min-h-[44px] pl-3.5 pr-11 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPw((p) => !p)}
                  aria-label={showCurrentPw ? 'Hide current password' : 'Show current password'}
                  className="absolute right-2 top-2 p-1.5 text-neutral-500 cursor-pointer"
                >
                  {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="pw-new"
                className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1"
              >
                New Password
              </label>
              <div className="relative">
                <input
                  id="pw-new"
                  type={showNewPw ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="w-full min-h-[44px] pl-3.5 pr-11 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPw((p) => !p)}
                  aria-label={showNewPw ? 'Hide new password' : 'Show new password'}
                  className="absolute right-2 top-2 p-1.5 text-neutral-500 cursor-pointer"
                >
                  {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="pw-confirm"
                className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1"
              >
                Confirm New Password
              </label>
              <input
                id="pw-confirm"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>

            <button
              type="submit"
              disabled={changingPw}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-neutral-950 dark:bg-[#F9C935] hover:bg-neutral-800 dark:hover:bg-[#eab308] text-white dark:text-neutral-950 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {changingPw && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Update Password</span>
            </button>
          </form>

          {/* Safety Report Form */}
          <form
            onSubmit={handleSubmitReport}
            className="p-6 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-4"
          >
            <h2 className="text-lg font-extrabold text-neutral-950 dark:text-white">{t('profile.reportTitle')}</h2>
            <select
              value={reportCategory}
              onChange={(e) => setReportCategory(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
            >
              <option value="unsafe_driving">Unsafe Driving</option>
              <option value="harassment">Harassment / Misconduct</option>
              <option value="no_show">Driver / Passenger No-Show</option>
              <option value="fraud">Payment or Coupon Fraud</option>
              <option value="other">Other Safety Concern</option>
            </select>
            <textarea
              rows={3}
              required
              minLength={5}
              value={reportDesc}
              onChange={(e) => setReportDesc(e.target.value)}
              placeholder="Describe the incident, ride route, and time for administrator review..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
            />
            <button
              type="submit"
              className="w-full min-h-[44px] py-2.5 rounded-xl border border-neutral-950 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-800 hover:bg-[#F9C935] hover:text-neutral-950 text-neutral-950 dark:text-white text-xs font-extrabold transition-colors cursor-pointer"
            >
              {t('profile.submitReport')}
            </button>
          </form>

          <div className="p-6 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
            <h3 className="text-sm font-extrabold text-neutral-950 dark:text-white mb-3">Your Safety Reports</h3>
            {myReports.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400">No safety reports filed.</p>
            ) : (
              <div className="space-y-3">
                {myReports.map((rp) => (
                  <div key={rp._id} className="pb-3 border-b border-neutral-100 dark:border-neutral-800 last:border-0 text-xs">
                    <div className="flex items-center justify-between font-semibold">
                      <span className="capitalize text-neutral-800 dark:text-neutral-200">
                        {rp.category.replace('_', ' ')}
                      </span>
                      <span className="inline-flex items-center gap-1 text-amber-700 dark:text-[#F9C935] uppercase">
                        <CheckCircle2 className="w-3 h-3" /> {rp.status}
                      </span>
                    </div>
                    <p className="text-neutral-600 dark:text-neutral-400 mt-1">{rp.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
