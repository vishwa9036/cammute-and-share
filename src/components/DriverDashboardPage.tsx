import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bike,
  Calendar,
  Car,
  CarFront,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Edit3,
  Eye,
  FileText,
  IndianRupee,
  KeyRound,
  Loader2,
  LogOut,
  MapPin,
  Navigation,
  Power,
  Route,
  ShieldAlert,
  ShieldCheck,
  Star,
  StopCircle,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest, fileToUploadPayload } from '../lib/api';
import { PRESET_HUBS } from '../lib/hubs';
import {
  Booking,
  DriverDocumentItem,
  DriverDocumentType,
  DriverProfile,
  PageView,
  Ride,
  SharedRideItem,
  SharedRideStatus,
  Vehicle,
  VehicleMode,
} from '../types';
import { LiveMap } from './LiveMap';
import { PrivateAvatar, PrivateDocPreviewModal } from './PrivateMedia';

interface DriverDashboardData {
  driver: DriverProfile;
  vehicles: Vehicle[];
  documents: DriverDocumentItem[];
  eligibleForRideRequests: boolean;
  metrics: {
    todayEarnings: number;
    totalEarnings: number;
    completedRidesCount: number;
    totalDistanceKm: number;
    ratingAverage: number;
    ratingCount: number;
  };
  recentRides: Ride[];
  bookings: Booking[];
}

function VerificationBadge({ status }: { status?: string }) {
  const normalized = status === 'verified' ? 'approved' : status || 'pending';
  if (normalized === 'approved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
        <CheckCircle2 className="w-4 h-4" /> Approved Driver
      </span>
    );
  }
  if (normalized === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-400">
        <ShieldAlert className="w-4 h-4" /> Verification Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-[#F9C935]">
      <Clock className="w-4 h-4" /> Verification Pending
    </span>
  );
}

interface DriverDashboardPageProps {
  onNavigate: (page: PageView) => void;
}

export function DriverDashboardPage({ onNavigate }: DriverDashboardPageProps) {
  const { user, socket, refreshProfile, logout } = useAuth();
  const { showToast } = useToast();

  const [data, setData] = useState<DriverDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [tab, setTab] = useState<'overview' | 'publish-share' | 'shared-rides' | 'requests' | 'rides' | 'livemap'>('overview');

  // Shared Rides state (Phase 4B)
  const [sharedRides, setSharedRides] = useState<SharedRideItem[]>([]);
  const [sharedCounts, setSharedCounts] = useState({
    active: 0,
    upcoming: 0,
    completed: 0,
    cancelled: 0,
    total: 0,
  });
  const [sharedFilter, setSharedFilter] = useState<'all' | 'active' | 'upcoming' | 'completed' | 'cancelled'>('upcoming');
  const [loadingShared, setLoadingShared] = useState(false);

  // Publish a Shared Ride Form State
  const [shareVehicleType, setShareVehicleType] = useState<'bike' | 'car'>('car');
  const [sharePickup, setSharePickup] = useState('');
  const [shareDestination, setShareDestination] = useState('');
  const [shareDate, setShareDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [shareTime, setShareTime] = useState('09:00');
  const [shareSeats, setShareSeats] = useState(3);
  const [shareTripCost, setShareTripCost] = useState(300);
  const [sharePricePerPassenger, setSharePricePerPassenger] = useState(100);
  const [shareMaxDetourKm, setShareMaxDetourKm] = useState(2);
  const [shareInstructions, setShareInstructions] = useState('');
  const [shareFormError, setShareFormError] = useState('');
  const [publishingShare, setPublishingShare] = useState(false);

  // Shared Ride Modals (Details, Edit, Cancel Confirm)
  const [viewingSharedRide, setViewingSharedRide] = useState<SharedRideItem | null>(null);
  const [editingSharedRide, setEditingSharedRide] = useState<SharedRideItem | null>(null);
  const [cancellingSharedRide, setCancellingSharedRide] = useState<SharedRideItem | null>(null);
  const [editPickup, setEditPickup] = useState('');
  const [editDestination, setEditDestination] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editSeats, setEditSeats] = useState(1);
  const [editTripCost, setEditTripCost] = useState(100);
  const [editPricePerPassenger, setEditPricePerPassenger] = useState(50);
  const [editMaxDetourKm, setEditMaxDetourKm] = useState(2);
  const [editInstructions, setEditInstructions] = useState('');
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [updatingShareStatusId, setUpdatingShareStatusId] = useState<string | null>(null);

  // Live map GPS tracking state
  const [activeRideId, setActiveRideId] = useState<string>('');
  const [liveDriverPos, setLiveDriverPos] = useState<{ lat: number; lng: number } | null>(null);
  const [livePassengerPos, setLivePassengerPos] = useState<{ lat: number; lng: number } | null>(null);
  const [sharingLive, setSharingLive] = useState(false);
  const watchIdRef = useRef<number | null>(null);

  const loadSharedRides = useCallback(async () => {
    if (!user || (user.role !== 'driver' && user.role !== 'admin')) return;
    setLoadingShared(true);
    try {
      const res = await apiRequest<{
        sharedRides: SharedRideItem[];
        counts: { active: number; upcoming: number; completed: number; cancelled: number; total: number };
      }>('/api/shared-rides/my');
      setSharedRides(res.sharedRides || []);
      if (res.counts) setSharedCounts(res.counts);
    } catch (err: any) {
      showToast(err.message || 'Unable to load shared rides', 'error');
    } finally {
      setLoadingShared(false);
    }
  }, [user, showToast]);

  const loadDashboard = useCallback(async () => {
    if (!user || (user.role !== 'driver' && user.role !== 'admin')) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<DriverDashboardData>('/api/driver/dashboard');
      setData(res);
      if (!activeRideId && res.recentRides.length > 0) {
        setActiveRideId(res.recentRides[0]._id);
      }
      const primaryV = res.vehicles?.[0];
      if (primaryV) {
        if (primaryV.vehicleType === 'bike') {
          setShareVehicleType('bike');
          setShareSeats(1);
        } else if ((primaryV.vehicleType || 'cab') === 'cab') {
          const cap = Math.min(6, Math.max(1, Number(primaryV.seatsCapacity) || 4));
          setShareSeats((prev) => Math.min(prev, cap));
        }
      }
    } catch (err: any) {
      showToast(err.message || 'Unable to load driver dashboard', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, activeRideId, showToast]);

  useEffect(() => {
    loadDashboard();
    loadSharedRides();
  }, [loadDashboard, loadSharedRides]);

  useEffect(() => {
    if (!socket) return;
    const onRefresh = () => {
      loadDashboard();
      loadSharedRides();
    };
    socket.on('booking:created', onRefresh);
    socket.on('booking:updated', onRefresh);
    socket.on('ride:updated', onRefresh);
    socket.on('shared_ride:created', loadSharedRides);
    socket.on('shared_ride:updated', loadSharedRides);
    return () => {
      socket.off('booking:created', onRefresh);
      socket.off('booking:updated', onRefresh);
      socket.off('ride:updated', onRefresh);
      socket.off('shared_ride:created', loadSharedRides);
      socket.off('shared_ride:updated', loadSharedRides);
    };
  }, [socket, loadDashboard, loadSharedRides]);

  useEffect(() => {
    if (!socket || !activeRideId) return;
    socket.emit('ride:join', { rideId: activeRideId });
    const onLocation = (payload: { rideId: string; role: 'driver' | 'passenger'; lat: number; lng: number }) => {
      if (payload.rideId !== activeRideId) return;
      if (payload.role === 'driver') setLiveDriverPos({ lat: payload.lat, lng: payload.lng });
      else setLivePassengerPos({ lat: payload.lat, lng: payload.lng });
    };
    socket.on('location:broadcast', onLocation);
    return () => {
      socket.off('location:broadcast', onLocation);
    };
  }, [socket, activeRideId]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="p-8 rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-4">
          <Car className="w-10 h-10 text-[#F9C935] mx-auto" />
          <h1 className="text-2xl font-extrabold text-neutral-950 dark:text-white">Driver Sign In Required</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Sign in with your Driver Partner account to toggle Online/Offline status and view earnings.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={() => onNavigate('driver-login')}
              className="px-5 py-2.5 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-sm font-extrabold cursor-pointer"
            >
              Driver Login
            </button>
            <button
              onClick={() => onNavigate('driver-register')}
              className="px-5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-sm font-bold text-neutral-900 dark:text-white cursor-pointer"
            >
              Register as Driver
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (user.role === 'passenger') {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="p-8 rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-4">
          <ShieldAlert className="w-10 h-10 text-amber-600 mx-auto" />
          <h1 className="text-2xl font-extrabold text-neutral-950 dark:text-white">Driver Access Only</h1>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            You are currently signed in with a Customer account ({user.email}). Driver Dashboard features are restricted to registered Driver Partners.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              onClick={() => onNavigate('dashboard')}
              className="px-5 py-2.5 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-sm font-extrabold cursor-pointer"
            >
              Go to Customer Bookings
            </button>
            <button
              onClick={() => onNavigate('driver-register')}
              className="px-5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-sm font-bold text-neutral-900 dark:text-white cursor-pointer"
            >
              Register a Driver Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleToggleOnline = async () => {
    if (!data) return;
    const targetOnline = !data.driver.isOnline;
    setTogglingStatus(true);
    try {
      const res = await apiRequest<{
        driver: DriverProfile;
        isOnline: boolean;
        eligibleForRideRequests: boolean;
      }>('/api/driver/availability', {
        method: 'PATCH',
        body: JSON.stringify({ isOnline: targetOnline }),
      });
      // Only update UI state AFTER backend confirms the status
      setData((prev) =>
        prev
          ? {
              ...prev,
              driver: { ...prev.driver, isOnline: res.isOnline, availabilityUpdatedAt: res.driver.availabilityUpdatedAt },
              eligibleForRideRequests: res.eligibleForRideRequests,
            }
          : prev
      );
      await refreshProfile();
      showToast(
        res.isOnline
          ? res.eligibleForRideRequests
            ? 'You are now Online and eligible to receive ride requests.'
            : 'Availability saved as Online (pending Admin approval before receiving requests).'
          : 'You are now Offline. New ride requests are paused.',
        res.isOnline ? 'success' : 'info'
      );
    } catch (err: any) {
      showToast(err.message || 'Unable to update availability status', 'error');
    } finally {
      setTogglingStatus(false);
    }
  };

  const handleBookingAction = async (bookingId: string, status: 'confirmed' | 'rejected') => {
    try {
      await apiRequest(`/api/bookings/${bookingId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(`Booking ${status}.`, 'success');
      await refreshProfile();
      await loadDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const handleRideAction = async (rideId: string, status: 'active' | 'completed' | 'cancelled') => {
    try {
      await apiRequest(`/api/rides/${rideId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(`Ride marked as ${status}.`, 'success');
      await refreshProfile();
      await loadDashboard();
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  const startLocationSharing = () => {
    if (!activeRideId) {
      showToast('Select a ride first.', 'info');
      return;
    }
    if (!navigator.geolocation) {
      showToast('Geolocation is not supported by your browser.', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        setSharingLive(true);
        setLiveDriverPos({ lat, lng });
        socket?.emit('location:update', { rideId: activeRideId, lat, lng, role: 'driver' });
        showToast('Live GPS sharing started.', 'success');
        watchIdRef.current = navigator.geolocation.watchPosition(
          (u) => {
            socket?.emit('location:update', {
              rideId: activeRideId,
              lat: u.coords.latitude,
              lng: u.coords.longitude,
              role: 'driver',
            });
          },
          () => {},
          { enableHighAccuracy: true, maximumAge: 5000 }
        );
      },
      (err) => showToast(`Location error: ${err.message}`, 'error')
    );
  };

  const stopLocationSharing = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (socket && activeRideId) {
      socket.emit('location:stop', { rideId: activeRideId, role: 'driver' });
    }
    setSharingLive(false);
    showToast('Live GPS sharing stopped.', 'info');
  };

  const driver = data?.driver;
  const driverVehicles = data?.vehicles || [];
  const primaryVehicle = driverVehicles[0] || null;
  const matchingShareVehicle =
    driverVehicles.find((v) =>
      shareVehicleType === 'bike'
        ? v.vehicleType === 'bike'
        : (v.vehicleType || 'cab') === 'cab'
    ) || null;
  const carLegalCapacity = matchingShareVehicle
    ? Math.min(7, Math.max(1, Number(matchingShareVehicle.seatsCapacity) || 4))
    : 4;
  const metrics = data?.metrics || {
    todayEarnings: 0,
    totalEarnings: 0,
    completedRidesCount: 0,
    totalDistanceKm: 0,
    ratingAverage: 0,
    ratingCount: 0,
  };
  const recentRides = data?.recentRides || [];
  const bookings = data?.bookings || [];
  const pendingBookings = bookings.filter((b) => b.status === 'pending');
  const activeRideObj = recentRides.find((r) => r._id === activeRideId) || null;
  const isApproved = driver?.verifiedStatus === 'approved' || driver?.verifiedStatus === 'verified';

  const resolveLocationInput = (text: string) => {
    const clean = text.trim();
    const hub = PRESET_HUBS.find((h) => h.name.toLowerCase() === clean.toLowerCase());
    return hub ? { name: hub.name, address: hub.address, lat: hub.lat, lng: hub.lng } : { name: clean, address: clean };
  };

  const handlePublishSharedRide = async (targetStatus: 'published' | 'draft') => {
    setShareFormError('');
    const cleanPickup = sharePickup.trim();
    const cleanDest = shareDestination.trim();
    if (cleanPickup.length < 3 || cleanDest.length < 3) {
      setShareFormError('Please enter valid pickup location and destination (at least 3 characters each).');
      return;
    }
    if (cleanPickup.toLowerCase() === cleanDest.toLowerCase()) {
      setShareFormError('Pickup location and destination must be different.');
      return;
    }
    if (!shareDate || !shareTime) {
      setShareFormError('Please select travel date and departure time.');
      return;
    }
    if (!matchingShareVehicle) {
      setShareFormError(
        shareVehicleType === 'bike'
          ? 'You need a registered Bike in your Driver Profile to publish a Bike Share ride.'
          : 'You need a registered Car/Cab in your Driver Profile to publish a Car Share ride.'
      );
      return;
    }
    const requestedSeats = shareVehicleType === 'bike' ? 1 : shareSeats;
    if (shareVehicleType === 'car' && (requestedSeats < 1 || requestedSeats > carLegalCapacity)) {
      setShareFormError(`Car Share seats must be between 1 and ${carLegalCapacity} based on your vehicle capacity.`);
      return;
    }
    if (shareTripCost < 20) {
      setShareFormError('Estimated total trip cost must be at least ₹20.');
      return;
    }
    if (sharePricePerPassenger < 10 || sharePricePerPassenger > shareTripCost) {
      setShareFormError('Price per passenger must be at least ₹10 and cannot exceed total estimated trip cost.');
      return;
    }
    if (shareMaxDetourKm < 0 || shareMaxDetourKm > 30) {
      setShareFormError('Maximum route detour distance must be between 0 and 30 km.');
      return;
    }

    setPublishingShare(true);
    try {
      await apiRequest<{ sharedRide: SharedRideItem }>('/api/shared-rides', {
        method: 'POST',
        body: JSON.stringify({
          vehicleType: shareVehicleType,
          vehicleId: matchingShareVehicle._id,
          pickupLocation: resolveLocationInput(cleanPickup),
          destinationLocation: resolveLocationInput(cleanDest),
          travelDate: shareDate,
          departureTime: shareTime,
          availableSeats: requestedSeats,
          totalEstimatedCost: Number(shareTripCost),
          pricePerPassenger: Number(sharePricePerPassenger),
          maxDetourKm: Number(shareMaxDetourKm),
          instructions: shareInstructions.trim(),
          status: targetStatus,
        }),
      });
      await loadSharedRides();
      setSharePickup('');
      setShareDestination('');
      setShareInstructions('');
      setSharedFilter('upcoming');
      setTab('shared-rides');
      showToast(
        targetStatus === 'draft'
          ? 'Shared ride saved as Draft in Manage Shared Rides.'
          : `${shareVehicleType === 'bike' ? 'Bike' : 'Car'} Share ride published successfully!`,
        'success'
      );
    } catch (err: any) {
      setShareFormError(err.message || 'Unable to publish shared ride');
      showToast(err.message || 'Unable to publish shared ride', 'error');
    } finally {
      setPublishingShare(false);
    }
  };

  const openEditSharedModal = (ride: SharedRideItem) => {
    setEditingSharedRide(ride);
    setEditPickup(ride.pickupLocation.name);
    setEditDestination(ride.destinationLocation.name);
    setEditDate(ride.travelDate);
    setEditTime(ride.departureTime);
    setEditSeats(ride.totalSeats);
    setEditTripCost(ride.totalEstimatedCost);
    setEditPricePerPassenger(ride.pricePerPassenger);
    setEditMaxDetourKm(ride.maxDetourKm);
    setEditInstructions(ride.instructions || '');
    setEditError('');
  };

  const handleSaveSharedEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSharedRide) return;
    setEditError('');
    setSavingEdit(true);
    try {
      await apiRequest(`/api/shared-rides/${editingSharedRide._id}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...(editingSharedRide.canEditFull
            ? {
                pickupLocation: resolveLocationInput(editPickup),
                destinationLocation: resolveLocationInput(editDestination),
                travelDate: editDate,
                departureTime: editTime,
              }
            : {}),
          availableSeats: editingSharedRide.vehicleType === 'bike' ? 1 : Number(editSeats),
          totalEstimatedCost: Number(editTripCost),
          pricePerPassenger: Number(editPricePerPassenger),
          maxDetourKm: Number(editMaxDetourKm),
          instructions: editInstructions.trim(),
        }),
      });
      await loadSharedRides();
      setEditingSharedRide(null);
      showToast('Shared ride updated successfully.', 'success');
    } catch (err: any) {
      setEditError(err.message || 'Failed to update shared ride');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSharedRideStatus = async (rideId: string, nextStatus: SharedRideStatus) => {
    setUpdatingShareStatusId(rideId);
    try {
      await apiRequest(`/api/shared-rides/${rideId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadSharedRides();
      setCancellingSharedRide(null);
      showToast(
        nextStatus === 'published'
          ? 'Draft shared ride is now Published!'
          : `Shared ride marked as ${nextStatus.replace('_', ' ')}.`,
        'success'
      );
    } catch (err: any) {
      showToast(err.message || 'Failed to update shared ride status', 'error');
    } finally {
      setUpdatingShareStatusId(null);
    }
  };

  const filteredSharedRides = sharedRides.filter((r) => {
    if (sharedFilter === 'active') return r.status === 'started';
    if (sharedFilter === 'upcoming') return ['published', 'fully_booked', 'draft'].includes(r.status);
    if (sharedFilter === 'completed') return r.status === 'completed';
    if (sharedFilter === 'cancelled') return r.status === 'cancelled';
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Top Header & Availability Control */}
      <div className="rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-[5px_5px_0px_0px_#F9C935]">
        <div className="flex items-start sm:items-center gap-4 min-w-0">
          <PrivateAvatar src={user.avatarUrl} name={user.name} sizeClass="w-16 h-16" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-extrabold text-neutral-950 dark:text-white truncate">
                {user.name}
              </h1>
              <VerificationBadge status={driver?.verifiedStatus} />
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
              {user.phone} · {user.email}
            </p>
            {primaryVehicle && (
              <p className="text-xs font-mono text-neutral-700 dark:text-neutral-300 mt-1">
                <span className="uppercase font-bold">{primaryVehicle.vehicleType || 'cab'}</span> ·{' '}
                {primaryVehicle.model} ({primaryVehicle.color}) · {primaryVehicle.plateNumber}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Backend-confirmed Online / Offline Toggle */}
          <button
            type="button"
            disabled={togglingStatus || loading || !driver}
            onClick={handleToggleOnline}
            className={`min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-extrabold inline-flex items-center gap-2.5 border-2 transition-colors cursor-pointer disabled:opacity-60 ${
              driver?.isOnline
                ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-700 text-white'
                : 'bg-neutral-950 hover:bg-neutral-800 border-neutral-950 text-white dark:bg-neutral-800 dark:border-neutral-700'
            }`}
          >
            {togglingStatus ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Power className="w-4 h-4" />
            )}
            <span>{driver?.isOnline ? 'Status: ONLINE' : 'Status: OFFLINE'}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('driver-profile')}
            className="min-h-[46px] px-4 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
          >
            Edit Profile &amp; Vehicle
          </button>

          <button
            type="button"
            onClick={() => setTab('publish-share')}
            className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-extrabold cursor-pointer"
          >
            Publish a Shared Ride
          </button>

          <button
            type="button"
            onClick={() => onNavigate('offer-ride')}
            className="min-h-[46px] px-4 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-bold cursor-pointer"
          >
            + Offer a Ride
          </button>
        </div>
      </div>

      {/* Verification & Availability Notices */}
      {driver && (!isApproved || !driver.isOnline) && (
        <div
          className={`p-4 rounded-2xl border flex items-start gap-3 text-xs ${
            driver.verifiedStatus === 'rejected'
              ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200'
              : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-neutral-900 dark:text-amber-100'
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            {driver.verifiedStatus === 'pending' && (
              <p className="font-semibold">
                Account Verification Pending: Only Admin-approved drivers are eligible to publish rides and receive passenger ride requests.
                {driver.verificationNotes ? ` (${driver.verificationNotes})` : ''}
              </p>
            )}
            {driver.verifiedStatus === 'rejected' && (
              <p className="font-semibold">
                Account Verification Rejected: {driver.verificationNotes || 'Please upload clear documents in Driver Profile to request re-verification.'}
              </p>
            )}
            {!driver.isOnline && (
              <p>
                You are currently <strong>Offline</strong>. Switch to Online above when you are ready to accept real passenger requests.
              </p>
            )}
          </div>
        </div>
      )}

      {/* 4 Driver KPI Cards (Strict Real DB Values) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>Today&apos;s Earnings</span>
            <IndianRupee className="w-4 h-4 text-[#eab308]" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-neutral-950 dark:text-white mt-2">
            ₹{metrics.todayEarnings}
          </div>
          <p className="text-[11px] text-neutral-500 mt-1 font-mono">Total earned: ₹{metrics.totalEarnings}</p>
        </div>

        <div className="p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>Total Completed Rides</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-neutral-950 dark:text-white mt-2">
            {metrics.completedRidesCount}
          </div>
          <p className="text-[11px] text-neutral-500 mt-1">Verified trip completions</p>
        </div>

        <div className="p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>Total Distance Travelled</span>
            <Route className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-neutral-950 dark:text-white mt-2">
            {metrics.totalDistanceKm} km
          </div>
          <p className="text-[11px] text-neutral-500 mt-1">Across completed rides</p>
        </div>

        <div className="p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>Customer Ratings</span>
            <Star className="w-4 h-4 text-[#eab308]" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-neutral-950 dark:text-white mt-2">
            {metrics.ratingCount > 0 ? `${metrics.ratingAverage.toFixed(1)} ★` : '—'}
          </div>
          <p className="text-[11px] text-neutral-500 mt-1">
            {metrics.ratingCount > 0 ? `${metrics.ratingCount} customer review(s)` : 'No customer ratings yet'}
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl w-fit max-w-full">
        {(
          [
            ['overview', 'Recent History & Status'],
            ['publish-share', 'Publish Shared Ride'],
            ['shared-rides', `Manage Shared Rides (${sharedCounts.total})`],
            ['requests', `Ride Requests (${pendingBookings.length})`],
            ['rides', `My Rides (${recentRides.length})`],
            ['livemap', 'Live Map & GPS'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
              tab === id
                ? 'bg-[#F9C935] text-neutral-950'
                : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && <p className="text-xs text-neutral-500">Loading driver dashboard...</p>}

      {/* Tab: Overview & Recent Ride History */}
      {tab === 'overview' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-6">
            {/* Shared Rides Quick Summary */}
            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-neutral-950 dark:text-white">
                  Shared Rides Summary
                </h2>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setTab('publish-share')}
                    className="text-xs font-extrabold text-neutral-950 dark:text-neutral-950 bg-[#F9C935] hover:bg-[#eab308] px-3 py-1.5 rounded-lg cursor-pointer"
                  >
                    + Publish Shared Ride
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('shared-rides')}
                    className="text-xs font-bold text-amber-700 dark:text-[#F9C935] hover:underline cursor-pointer"
                  >
                    Manage All ({sharedCounts.total})
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                {(
                  [
                    ['Active', sharedCounts.active, 'active'],
                    ['Upcoming', sharedCounts.upcoming, 'upcoming'],
                    ['Completed', sharedCounts.completed, 'completed'],
                    ['Cancelled', sharedCounts.cancelled, 'cancelled'],
                  ] as const
                ).map(([label, count, filterKey]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      setSharedFilter(filterKey);
                      setTab('shared-rides');
                    }}
                    className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 hover:border-[#F9C935] transition-colors cursor-pointer"
                  >
                    <div className="text-xl font-extrabold font-mono tabular-nums text-neutral-950 dark:text-white">
                      {count}
                    </div>
                    <div className="text-[11px] font-bold text-neutral-500 mt-0.5">{label}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-neutral-950 dark:text-white">Recent Ride History</h2>
                <button
                  onClick={() => setTab('rides')}
                  className="text-xs font-bold text-amber-700 dark:text-[#F9C935] hover:underline cursor-pointer"
                >
                  Manage All Rides
                </button>
              </div>

              {recentRides.length === 0 ? (
                <div className="p-8 rounded-xl bg-neutral-50 dark:bg-neutral-950 text-center space-y-2">
                  <p className="text-sm font-semibold text-neutral-700 dark:text-neutral-300">No rides hosted yet.</p>
                  <p className="text-xs text-neutral-500">
                    Once your account is approved and you are Online, publish a route to start receiving passenger bookings.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {recentRides.map((ride) => (
                    <div key={ride._id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-bold text-neutral-950 dark:text-white">
                          {ride.origin.name} → {ride.destination.name}
                        </div>
                        <div className="text-xs font-mono text-neutral-500 mt-0.5">
                          {ride.departureDate} · {ride.departureTime} · {ride.distanceKm} km · ₹{ride.pricePerSeat}/seat
                        </div>
                      </div>
                      <span className="text-xs font-mono font-bold uppercase text-neutral-800 dark:text-neutral-200">
                        {ride.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Account Verification & Document Checklist Card */}
          <div className="lg:col-span-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4">
            <h2 className="text-base font-extrabold text-neutral-950 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#eab308]" />
              Account Verification Status
            </h2>

            <div className="p-3.5 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-1">
              <VerificationBadge status={driver?.verifiedStatus} />
              <p className="text-xs text-neutral-600 dark:text-neutral-400 pt-1">
                Licence: <span className="font-mono font-semibold">{driver?.licenseNumber}</span>
              </p>
              {driver?.verificationNotes && (
                <p className="text-[11px] text-neutral-500">{driver.verificationNotes}</p>
              )}
            </div>

            <div className="space-y-2 text-xs">
              {(
                [
                  ['profile_photo', 'Profile Photo'],
                  ['license', 'Driving Licence'],
                  ['rc', 'Registration Certificate (RC)'],
                  ['insurance', 'Vehicle Insurance'],
                ] as const
              ).map(([docType, label]) => {
                const doc = data?.documents.find((d) => d.docType === docType);
                return (
                  <div
                    key={docType}
                    className="flex items-center justify-between py-2 border-b border-neutral-100 dark:border-neutral-800 last:border-b-0"
                  >
                    <span className="font-medium text-neutral-800 dark:text-neutral-200">{label}</span>
                    {doc ? (
                      <span className="font-mono text-[11px] capitalize font-bold text-neutral-700 dark:text-neutral-300">
                        {doc.status}
                      </span>
                    ) : (
                      <span className="text-[11px] text-neutral-400">Not uploaded</span>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onNavigate('driver-profile')}
              className="w-full py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
            >
              Manage Documents &amp; Vehicle
            </button>
          </div>
        </div>
      )}

      {/* Tab: Publish a Shared Ride (Phase 4B Live DB Persistence) */}
      {tab === 'publish-share' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 sm:p-6 space-y-5 shadow-[5px_5px_0px_0px_#F9C935]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 dark:border-neutral-800 pb-4">
              <div>
                <h2 className="text-xl font-extrabold text-neutral-950 dark:text-white">
                  Publish a Shared Ride
                </h2>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                  Share your scheduled Bike (max 1 seat) or Car journey with verified passengers along your route.
                </p>
              </div>
              <VerificationBadge status={driver?.verifiedStatus} />
            </div>

            {!isApproved ? (
              <div className="p-5 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 space-y-3">
                <div className="flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 text-amber-700 dark:text-[#F9C935] shrink-0 mt-0.5" />
                  <div className="space-y-1 text-xs">
                    <p className="font-extrabold text-neutral-950 dark:text-white">
                      Eligible Verified Driver Required
                    </p>
                    <p className="text-neutral-700 dark:text-neutral-300 leading-relaxed">
                      Only verified and admin-approved drivers can publish shared rides. Complete your driving licence, RC, and insurance uploads in Driver Profile first.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('driver-profile')}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-neutral-950 dark:bg-[#F9C935] text-white dark:text-neutral-950 text-xs font-extrabold cursor-pointer"
                >
                  Open Driver Profile &amp; Verification Docs
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handlePublishSharedRide('published');
                }}
                className="space-y-4"
              >
                {shareFormError && (
                  <div className="p-3.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{shareFormError}</span>
                  </div>
                )}

                {/* Bike or Car Selection */}
                <div>
                  <span className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-2">
                    Select Share Vehicle Type
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Shared Ride Vehicle Type">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={shareVehicleType === 'bike'}
                      onClick={() => {
                        setShareVehicleType('bike');
                        setShareSeats(1);
                        setSharePricePerPassenger(Math.max(10, Math.round(shareTripCost / 2)));
                        setShareFormError('');
                      }}
                      className={`min-h-[48px] px-4 py-2.5 rounded-xl border-2 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        shareVehicleType === 'bike'
                          ? 'bg-[#F9C935] border-neutral-950 text-neutral-950'
                          : 'bg-neutral-50 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200'
                      }`}
                    >
                      <Bike className="w-4 h-4" />
                      <span>Bike Share (Max 1 Seat)</span>
                    </button>

                    <button
                      type="button"
                      role="radio"
                      aria-checked={shareVehicleType === 'car'}
                      onClick={() => {
                        setShareVehicleType('car');
                        const carVeh = driverVehicles.find((v) => (v.vehicleType || 'cab') === 'cab');
                        const maxCap = carVeh ? Math.min(7, Math.max(1, Number(carVeh.seatsCapacity) || 4)) : 4;
                        const nextSeats = Math.min(maxCap, Math.max(2, shareSeats));
                        setShareSeats(nextSeats);
                        setSharePricePerPassenger(Math.max(10, Math.round(shareTripCost / nextSeats)));
                        setShareFormError('');
                      }}
                      className={`min-h-[48px] px-4 py-2.5 rounded-xl border-2 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                        shareVehicleType === 'car'
                          ? 'bg-[#F9C935] border-neutral-950 text-neutral-950'
                          : 'bg-neutral-50 dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700 text-neutral-700 dark:text-neutral-200'
                      }`}
                    >
                      <CarFront className="w-4 h-4" />
                      <span>Car Share (Multi-Seat)</span>
                    </button>
                  </div>

                  {/* Matched Vehicle Verification Status */}
                  <div className="mt-2.5">
                    {matchingShareVehicle ? (
                      <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          Verified Vehicle: {matchingShareVehicle.model} ({matchingShareVehicle.color}) · {matchingShareVehicle.plateNumber}
                        </span>
                        <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                          Legal Cap: {shareVehicleType === 'bike' ? '1 pillion seat' : `${carLegalCapacity} passenger seats`}
                        </span>
                      </div>
                    ) : (
                      <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-amber-900 dark:text-amber-200">
                          No registered {shareVehicleType === 'bike' ? 'Bike' : 'Car/Cab'} found in your Driver Profile.
                        </span>
                        <button
                          type="button"
                          onClick={() => onNavigate('driver-profile')}
                          className="font-extrabold underline text-neutral-950 dark:text-[#F9C935] cursor-pointer"
                        >
                          Update Vehicle in Profile
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Pickup & Destination */}
                <div className="grid sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      Pickup Location
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-neutral-500 absolute left-3 top-3.5 pointer-events-none" />
                      <input
                        type="text"
                        required
                        list="driver-share-hubs"
                        value={sharePickup}
                        onChange={(e) => setSharePickup(e.target.value)}
                        placeholder="e.g. Indiranagar 100ft Road"
                        className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      Destination Location
                    </label>
                    <div className="relative">
                      <Compass className="w-4 h-4 text-amber-600 dark:text-[#F9C935] absolute left-3 top-3.5 pointer-events-none" />
                      <input
                        type="text"
                        required
                        list="driver-share-hubs"
                        value={shareDestination}
                        onChange={(e) => setShareDestination(e.target.value)}
                        placeholder="e.g. Electronic City Phase 1"
                        className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                <datalist id="driver-share-hubs">
                  {PRESET_HUBS.map((h) => (
                    <option key={h.name} value={h.name} />
                  ))}
                </datalist>

                {/* Date, Time, Seats */}
                <div className="grid sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      Travel Date
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-neutral-500 absolute left-3 top-3.5 pointer-events-none" />
                      <input
                        type="date"
                        required
                        min={new Date().toISOString().slice(0, 10)}
                        value={shareDate}
                        onChange={(e) => setShareDate(e.target.value)}
                        className="w-full min-h-[44px] pl-9 pr-2 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      Departure Time
                    </label>
                    <div className="relative">
                      <Clock className="w-4 h-4 text-neutral-500 absolute left-3 top-3.5 pointer-events-none" />
                      <input
                        type="time"
                        required
                        value={shareTime}
                        onChange={(e) => setShareTime(e.target.value)}
                        className="w-full min-h-[44px] pl-9 pr-2 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      Available Passenger Seats
                    </label>
                    <div className="relative">
                      <Users className="w-4 h-4 text-neutral-500 absolute left-3 top-3.5 pointer-events-none" />
                      <select
                        value={shareVehicleType === 'bike' ? 1 : shareSeats}
                        disabled={shareVehicleType === 'bike'}
                        onChange={(e) => {
                          const s = Number(e.target.value);
                          setShareSeats(s);
                          setSharePricePerPassenger(Math.max(10, Math.round(shareTripCost / s)));
                        }}
                        className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white disabled:opacity-75"
                      >
                        {shareVehicleType === 'bike' ? (
                          <option value={1}>1 Seat (Legal Bike Limit)</option>
                        ) : (
                          Array.from({ length: carLegalCapacity }, (_, idx) => idx + 1).map((n) => (
                            <option key={n} value={n}>
                              {n} {n === 1 ? 'Seat' : 'Seats'} (Max {carLegalCapacity})
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Estimated Trip Cost, Price per Passenger, Max Detour */}
                <div className="grid sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      Estimated Total Cost (₹)
                    </label>
                    <input
                      type="number"
                      min={20}
                      max={50000}
                      required
                      value={shareTripCost}
                      onChange={(e) => {
                        const cost = Math.max(0, Number(e.target.value) || 0);
                        setShareTripCost(cost);
                        if (cost >= 20) {
                          const divisor = shareVehicleType === 'bike' ? 2 : Math.max(1, shareSeats);
                          setSharePricePerPassenger(Math.min(cost, Math.max(10, Math.round(cost / divisor))));
                        }
                      }}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      Price per Passenger (₹)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={Math.max(10, shareTripCost)}
                      required
                      value={sharePricePerPassenger}
                      onChange={(e) => setSharePricePerPassenger(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                      Max Route Detour (km)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      step={0.5}
                      required
                      value={shareMaxDetourKm}
                      onChange={(e) => setShareMaxDetourKm(Math.min(30, Math.max(0, Number(e.target.value) || 0)))}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                    />
                  </div>
                </div>

                {/* Additional Instructions */}
                <div>
                  <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                    Additional Instructions (Optional)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={shareInstructions}
                    onChange={(e) => setShareInstructions(e.target.value)}
                    placeholder={
                      shareVehicleType === 'bike'
                        ? 'e.g. Spare ISI helmet provided, pickup near metro exit gate 2, light backpack only.'
                        : 'e.g. Pickup on outer ring road service lane, AC ride, medium cabin bag allowed.'
                    }
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    disabled={publishingShare}
                    onClick={() => handlePublishSharedRide('draft')}
                    className="min-h-[46px] px-5 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
                  >
                    Save as Draft
                  </button>
                  <button
                    type="submit"
                    disabled={publishingShare}
                    className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-sm font-extrabold whitespace-nowrap inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {publishingShare && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>Publish Shared Ride</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Right Summary Card */}
          <div className="lg:col-span-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4">
            <h3 className="text-base font-extrabold text-neutral-950 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#eab308]" />
              Share Ride Rules &amp; Summary
            </h3>
            <ul className="space-y-2 text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
              <li>
                <strong>Bike Share:</strong> Strictly capped at 1 additional pillion passenger with verified driver &amp; two-wheeler documents.
              </li>
              <li>
                <strong>Car Share:</strong> Supports 1 to {carLegalCapacity} seats within your registered vehicle&apos;s legal seating capacity.
              </li>
              <li>
                <strong>Duplicate Guard:</strong> Prevents duplicate active or scheduled shared rides on the same route, date, and departure time.
              </li>
              <li>
                <strong>Booking Safety:</strong> Route, schedule, and higher fares lock automatically once passengers confirm seats.
              </li>
            </ul>

            <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-neutral-800 border border-amber-300 dark:border-neutral-700 space-y-2 text-xs">
              <p className="font-extrabold text-neutral-950 dark:text-white">
                Current Form Summary
              </p>
              <p className="font-bold text-neutral-800 dark:text-neutral-200">
                {sharePickup.trim() || 'Pickup location'} → {shareDestination.trim() || 'Destination'}
              </p>
              <div className="font-mono tabular-nums text-neutral-600 dark:text-neutral-300 space-y-1">
                <div>
                  Mode: <span className="uppercase font-bold">{shareVehicleType}</span> ·{' '}
                  {shareVehicleType === 'bike' ? 1 : shareSeats} seat(s)
                </div>
                <div>
                  Schedule: {shareDate} · {shareTime}
                </div>
                <div>
                  Cost: ₹{shareTripCost} total · ₹{sharePricePerPassenger}/passenger
                </div>
                <div>Max Detour: {shareMaxDetourKm} km</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Driver Shared Ride Management (Phase 4B) */}
      {tab === 'shared-rides' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5 p-1 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-xl">
              {(
                [
                  ['upcoming', `Upcoming (${sharedCounts.upcoming})`],
                  ['active', `Active (${sharedCounts.active})`],
                  ['completed', `Completed (${sharedCounts.completed})`],
                  ['cancelled', `Cancelled (${sharedCounts.cancelled})`],
                  ['all', `All (${sharedCounts.total})`],
                ] as const
              ).map(([cat, label]) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSharedFilter(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    sharedFilter === cat
                      ? 'bg-neutral-950 dark:bg-[#F9C935] text-white dark:text-neutral-950'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setTab('publish-share')}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-extrabold cursor-pointer"
            >
              + Publish New Shared Ride
            </button>
          </div>

          {loadingShared ? (
            <div className="p-8 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-center text-xs text-neutral-500">
              Loading your shared rides...
            </div>
          ) : filteredSharedRides.length === 0 ? (
            <div className="p-8 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-center space-y-3">
              <p className="text-sm font-bold text-neutral-800 dark:text-neutral-200">
                No {sharedFilter === 'all' ? '' : sharedFilter} shared rides yet.
              </p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Publish a Bike Share or Car Share route to manage seats, fares, and confirmed passengers here.
              </p>
              <button
                type="button"
                onClick={() => setTab('publish-share')}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-extrabold cursor-pointer"
              >
                Publish Shared Ride
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredSharedRides.map((ride) => {
                const statusBadgeStyles: Record<SharedRideStatus, string> = {
                  draft: 'bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700',
                  published: 'bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-[#F9C935] border-amber-300 dark:border-amber-800',
                  fully_booked: 'bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-800',
                  started: 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
                  completed: 'bg-emerald-100/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
                  cancelled: 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800',
                };
                const bookedSeats = ride.bookedSeats ?? Math.max(0, ride.totalSeats - ride.availableSeats);
                const isEditable = ['draft', 'published', 'fully_booked'].includes(ride.status);
                const isUpdating = updatingShareStatusId === ride._id;

                return (
                  <div
                    key={ride._id}
                    className="p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-4"
                  >
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-neutral-950 dark:bg-neutral-800 text-[#F9C935] text-[11px] font-extrabold uppercase">
                            {ride.vehicleType === 'bike' ? <Bike className="w-3.5 h-3.5" /> : <CarFront className="w-3.5 h-3.5" />}
                            {ride.vehicleType} share
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-extrabold uppercase ${statusBadgeStyles[ride.status]}`}
                          >
                            {ride.status.replace('_', ' ')}
                          </span>
                          <span className="text-xs font-mono text-neutral-500">
                            {ride.travelDate} · {ride.departureTime}
                          </span>
                        </div>

                        <h3 className="text-base sm:text-lg font-extrabold text-neutral-950 dark:text-white">
                          {ride.pickupLocation.name} → {ride.destinationLocation.name}
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                          <span>
                            Seats: <strong>{ride.availableSeats}</strong>/{ride.totalSeats} open ({bookedSeats} booked)
                          </span>
                          <span>
                            Fare: <strong>₹{ride.pricePerPassenger}</strong>/pax (₹{ride.totalEstimatedCost} est.)
                          </span>
                          <span>Detour: ≤ {ride.maxDetourKm} km</span>
                          <span>{ride.distanceKm} km · ~{ride.estimatedMinutes} min</span>
                        </div>

                        {ride.instructions && (
                          <p className="text-xs text-neutral-600 dark:text-neutral-400">
                            Note: {ride.instructions}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setViewingSharedRide(ride)}
                          className="min-h-[40px] px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white inline-flex items-center gap-1.5 cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800"
                        >
                          <Eye className="w-3.5 h-3.5" /> Details
                        </button>

                        {isEditable && (
                          <button
                            type="button"
                            onClick={() => openEditSharedModal(ride)}
                            className="min-h-[40px] px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white inline-flex items-center gap-1.5 cursor-pointer hover:bg-neutral-100 dark:hover:bg-neutral-800"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Edit
                          </button>
                        )}

                        {ride.status === 'draft' && (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => handleSharedRideStatus(ride._id, 'published')}
                            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-extrabold cursor-pointer disabled:opacity-60"
                          >
                            Publish Now
                          </button>
                        )}

                        {(ride.status === 'published' || ride.status === 'fully_booked') && (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => handleSharedRideStatus(ride._id, 'started')}
                            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-neutral-950 dark:bg-neutral-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            Start Ride
                          </button>
                        )}

                        {ride.status === 'started' && (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => handleSharedRideStatus(ride._id, 'completed')}
                            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-extrabold cursor-pointer disabled:opacity-60"
                          >
                            Complete Ride
                          </button>
                        )}

                        {['draft', 'published', 'fully_booked', 'started'].includes(ride.status) && (
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() => setCancellingSharedRide(ride)}
                            className="min-h-[40px] px-3 py-2 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-bold cursor-pointer disabled:opacity-60"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Confirmed Passengers Section (Real Bookings Only) */}
                    <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800">
                      {ride.confirmedPassengers && ride.confirmedPassengers.length > 0 ? (
                        <div className="space-y-2">
                          <div className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-500">
                            Confirmed Passengers ({ride.confirmedPassengers.length})
                          </div>
                          <div className="grid sm:grid-cols-2 gap-2">
                            {ride.confirmedPassengers.map((p) => (
                              <div
                                key={p.bookingId}
                                className="px-3 py-2 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-xs"
                              >
                                <span className="font-bold text-neutral-900 dark:text-white">{p.name}</span>
                                <span className="font-mono text-neutral-600 dark:text-neutral-400">
                                  {p.seatsBooked} seat(s)
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                          Confirmed Passengers: No confirmed passenger bookings yet.
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab: Passenger Booking Requests */}
      {tab === 'requests' && (
        <div className="space-y-3">
          {bookings.length === 0 ? (
            <div className="p-8 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-center text-sm text-neutral-500">
              No passenger ride requests received yet.
            </div>
          ) : (
            bookings.map((b) => (
              <div
                key={b._id}
                className="p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <div className="text-xs font-mono text-neutral-500">
                    {b.ride?.departureDate} · {b.ride?.departureTime} ·{' '}
                    <span className="uppercase font-bold text-neutral-900 dark:text-white">{b.status}</span>
                  </div>
                  <h3 className="text-base font-extrabold text-neutral-950 dark:text-white mt-1">
                    {b.passenger?.name || 'Passenger'} · {b.seatsBooked} seat(s)
                  </h3>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5">
                    {b.ride?.origin.name} → {b.ride?.destination.name}
                    {b.pickupNote ? ` · Note: "${b.pickupNote}"` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold font-mono tabular-nums text-neutral-950 dark:text-white mr-2">
                    ₹{b.originalAmount}
                  </span>
                  {b.status === 'pending' && (
                    <>
                      <button
                        disabled={!driver?.isOnline || !isApproved}
                        onClick={() => handleBookingAction(b._id, 'confirmed')}
                        title={
                          !isApproved
                            ? 'Admin approval required'
                            : !driver?.isOnline
                            ? 'Go Online to accept requests'
                            : 'Accept request'
                        }
                        className="px-3.5 py-2 rounded-lg bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <Check className="w-3.5 h-3.5" /> Accept
                      </button>
                      <button
                        onClick={() => handleBookingAction(b._id, 'rejected')}
                        className="px-3.5 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab: Published Rides */}
      {tab === 'rides' && (
        <div className="space-y-4">
          {recentRides.length === 0 ? (
            <div className="p-8 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-center space-y-3">
              <p className="text-sm text-neutral-500">You have not published any rides yet.</p>
              <button
                onClick={() => onNavigate('offer-ride')}
                className="px-5 py-2.5 rounded-xl bg-[#F9C935] text-neutral-950 text-xs font-extrabold cursor-pointer"
              >
                Publish Your First Ride
              </button>
            </div>
          ) : (
            recentRides.map((ride) => (
              <div
                key={ride._id}
                className="p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <div className="text-xs font-mono text-neutral-500">
                    {ride.departureDate} · {ride.departureTime} ·{' '}
                    <span className="uppercase font-bold text-amber-700 dark:text-[#F9C935]">{ride.status}</span>
                  </div>
                  <h3 className="text-base font-extrabold text-neutral-950 dark:text-white mt-1">
                    {ride.origin.name} → {ride.destination.name}
                  </h3>
                  <p className="text-xs font-mono text-neutral-600 dark:text-neutral-400 mt-0.5">
                    {ride.availableSeats}/{ride.totalSeats} seats open · ₹{ride.pricePerSeat}/seat · {ride.distanceKm} km
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => {
                      setActiveRideId(ride._id);
                      setTab('livemap');
                    }}
                    className="px-3 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" /> Live Map
                  </button>
                  {ride.status === 'scheduled' && (
                    <button
                      onClick={() => handleRideAction(ride._id, 'active')}
                      className="px-3.5 py-2 rounded-lg bg-neutral-950 dark:bg-neutral-800 text-white text-xs font-bold cursor-pointer"
                    >
                      Start Ride
                    </button>
                  )}
                  {(ride.status === 'scheduled' || ride.status === 'active') && (
                    <>
                      <button
                        onClick={() => handleRideAction(ride._id, 'completed')}
                        className="px-3.5 py-2 rounded-lg bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-extrabold cursor-pointer"
                      >
                        Complete Ride
                      </button>
                      <button
                        onClick={() => handleRideAction(ride._id, 'cancelled')}
                        className="px-3.5 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 text-xs font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab: Live Map */}
      {tab === 'livemap' && (
        <div className="p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <label className="text-xs font-bold text-neutral-700 dark:text-neutral-300">Active Trip:</label>
              <select
                value={activeRideId}
                onChange={(e) => setActiveRideId(e.target.value)}
                className="px-3 py-2 text-xs rounded-lg border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              >
                {recentRides.length === 0 && <option value="">No rides available</option>}
                {recentRides.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.origin.name} → {r.destination.name} ({r.departureDate})
                  </option>
                ))}
              </select>
            </div>
            <div>
              {!sharingLive ? (
                <button
                  onClick={startLocationSharing}
                  className="px-4 py-2 rounded-lg bg-[#F9C935] text-neutral-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" /> Share Live GPS
                </button>
              ) : (
                <button
                  onClick={stopLocationSharing}
                  className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <StopCircle className="w-3.5 h-3.5" /> Stop GPS
                </button>
              )}
            </div>
          </div>
          <LiveMap
            heightClass="h-96"
            origin={activeRideObj?.origin || null}
            destination={activeRideObj?.destination || null}
            liveDriverPos={liveDriverPos}
            livePassengerPos={livePassengerPos}
          />
        </div>
      )}

      {/* Modal: View Shared Ride Details */}
      {viewingSharedRide && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border-2 border-neutral-950 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono uppercase font-bold text-amber-700 dark:text-[#F9C935]">
                  {viewingSharedRide.vehicleType} share · {viewingSharedRide.status.replace('_', ' ')}
                </div>
                <h3 className="text-lg font-extrabold text-neutral-950 dark:text-white mt-0.5">
                  {viewingSharedRide.pickupLocation.name} → {viewingSharedRide.destinationLocation.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingSharedRide(null)}
                className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-500 hover:text-neutral-950 dark:hover:text-white cursor-pointer"
                aria-label="Close details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-neutral-50 dark:bg-neutral-950 p-4 rounded-xl border border-neutral-200 dark:border-neutral-800">
              <div>
                <span className="text-neutral-500 block">Schedule</span>
                <span className="font-mono font-bold text-neutral-950 dark:text-white">
                  {viewingSharedRide.travelDate} · {viewingSharedRide.departureTime}
                </span>
              </div>
              <div>
                <span className="text-neutral-500 block">Seats Remaining</span>
                <span className="font-mono font-bold text-neutral-950 dark:text-white">
                  {viewingSharedRide.availableSeats} / {viewingSharedRide.totalSeats} open
                </span>
              </div>
              <div>
                <span className="text-neutral-500 block">Fare Breakdown</span>
                <span className="font-mono font-bold text-neutral-950 dark:text-white">
                  ₹{viewingSharedRide.pricePerPassenger}/pax · ₹{viewingSharedRide.totalEstimatedCost} total
                </span>
              </div>
              <div>
                <span className="text-neutral-500 block">Route &amp; Detour</span>
                <span className="font-mono font-bold text-neutral-950 dark:text-white">
                  {viewingSharedRide.distanceKm} km · ≤ {viewingSharedRide.maxDetourKm} km detour
                </span>
              </div>
            </div>

            {viewingSharedRide.vehicle && (
              <div className="text-xs text-neutral-700 dark:text-neutral-300">
                <strong>Vehicle:</strong> {viewingSharedRide.vehicle.model} ({viewingSharedRide.vehicle.color}) ·{' '}
                <span className="font-mono">{viewingSharedRide.vehicle.plateNumber}</span>
              </div>
            )}

            {viewingSharedRide.instructions && (
              <div className="text-xs text-neutral-700 dark:text-neutral-300">
                <strong>Ride Instructions:</strong> {viewingSharedRide.instructions}
              </div>
            )}

            <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-2">
              <div className="text-xs font-extrabold text-neutral-950 dark:text-white">Confirmed Passengers</div>
              {viewingSharedRide.confirmedPassengers && viewingSharedRide.confirmedPassengers.length > 0 ? (
                <div className="space-y-2">
                  {viewingSharedRide.confirmedPassengers.map((p) => (
                    <div
                      key={p.bookingId}
                      className="p-3 rounded-xl bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-neutral-950 dark:text-white">{p.name}</div>
                        {p.pickupNote && <div className="text-neutral-500">Note: {p.pickupNote}</div>}
                      </div>
                      <div className="font-mono font-bold text-neutral-700 dark:text-neutral-300">
                        {p.seatsBooked} seat(s)
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-neutral-500">No confirmed passenger bookings yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Edit Shared Ride */}
      {editingSharedRide && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSharedEdit}
            className="w-full max-w-lg rounded-2xl border-2 border-neutral-950 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-neutral-950 dark:text-white">Edit Shared Ride</h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {editingSharedRide.canEditFull
                    ? 'Update route, schedule, seats, or pricing before bookings arrive.'
                    : 'Confirmed passengers exist — route, schedule, and higher fares are locked to protect bookings.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingSharedRide(null)}
                className="p-2 rounded-lg border border-neutral-200 dark:border-neutral-700 text-neutral-500 cursor-pointer"
                aria-label="Close edit modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="p-3 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-xs font-semibold text-rose-700 dark:text-rose-300">
                {editError}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Pickup Location
                </label>
                <input
                  type="text"
                  required
                  disabled={!editingSharedRide.canEditFull}
                  list="driver-share-hubs"
                  value={editPickup}
                  onChange={(e) => setEditPickup(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Destination
                </label>
                <input
                  type="text"
                  required
                  disabled={!editingSharedRide.canEditFull}
                  list="driver-share-hubs"
                  value={editDestination}
                  onChange={(e) => setEditDestination(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Travel Date
                </label>
                <input
                  type="date"
                  required
                  disabled={!editingSharedRide.canEditFull}
                  min={new Date().toISOString().slice(0, 10)}
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Departure Time
                </label>
                <input
                  type="time"
                  required
                  disabled={!editingSharedRide.canEditFull}
                  value={editTime}
                  onChange={(e) => setEditTime(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white disabled:opacity-60"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Total Shared Seats
                </label>
                <select
                  value={editingSharedRide.vehicleType === 'bike' ? 1 : editSeats}
                  disabled={editingSharedRide.vehicleType === 'bike'}
                  onChange={(e) => setEditSeats(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white disabled:opacity-60"
                >
                  {editingSharedRide.vehicleType === 'bike' ? (
                    <option value={1}>1 Seat (Bike Limit)</option>
                  ) : (
                    Array.from(
                      {
                        length: Math.min(
                          7,
                          Math.max(1, Number(editingSharedRide.vehicle?.seatsCapacity) || 4)
                        ),
                      },
                      (_, idx) => idx + 1
                    ).map((n) => (
                      <option key={n} value={n}>
                        {n} {n === 1 ? 'Seat' : 'Seats'}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Max Detour (km)
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  step={0.5}
                  required
                  value={editMaxDetourKm}
                  onChange={(e) => setEditMaxDetourKm(Math.min(30, Math.max(0, Number(e.target.value) || 0)))}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Estimated Total Cost (₹)
                </label>
                <input
                  type="number"
                  min={20}
                  max={50000}
                  required
                  value={editTripCost}
                  onChange={(e) => setEditTripCost(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Price per Passenger (₹)
                </label>
                <input
                  type="number"
                  min={10}
                  max={editingSharedRide.canEditFull ? Math.max(10, editTripCost) : editingSharedRide.pricePerPassenger}
                  required
                  value={editPricePerPassenger}
                  onChange={(e) => setEditPricePerPassenger(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                Additional Instructions
              </label>
              <textarea
                rows={2}
                maxLength={400}
                value={editInstructions}
                onChange={(e) => setEditInstructions(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingSharedRide(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {savingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Changes</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Cancel Confirmation */}
      {cancellingSharedRide && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border-2 border-neutral-950 dark:border-neutral-700 bg-white dark:bg-neutral-900 p-6 space-y-4 shadow-2xl">
            <h3 className="text-lg font-extrabold text-neutral-950 dark:text-white">Cancel Shared Ride?</h3>
            <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed">
              Are you sure you want to cancel{' '}
              <strong>
                {cancellingSharedRide.pickupLocation.name} → {cancellingSharedRide.destinationLocation.name}
              </strong>{' '}
              on {cancellingSharedRide.travelDate} at {cancellingSharedRide.departureTime}? Cancelled rides move to your Cancelled history and cannot be reactivated.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setCancellingSharedRide(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white cursor-pointer"
              >
                Keep Ride
              </button>
              <button
                type="button"
                disabled={updatingShareStatusId === cancellingSharedRide._id}
                onClick={() => handleSharedRideStatus(cancellingSharedRide._id, 'cancelled')}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                Confirm Cancellation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function DriverProfilePage({ onNavigate }: { onNavigate: (page: PageView) => void }) {
  const { user, driver, vehicles, setSession, refreshProfile, logout } = useAuth();
  const { showToast } = useToast();

  const [documents, setDocuments] = useState<DriverDocumentItem[]>([]);
  const [previewDoc, setPreviewDoc] = useState<{ id: string; title: string } | null>(null);

  // Personal fields
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [email, setEmail] = useState(user?.email || '');
  const [dateOfBirth, setDateOfBirth] = useState(driver?.dateOfBirth || user?.dateOfBirth || '');
  const [address, setAddress] = useState(driver?.address || user?.address || '');
  const [bio, setBio] = useState(driver?.bio || '');
  const [licenseNumber, setLicenseNumber] = useState(driver?.licenseNumber || '');

  // Vehicle fields
  const existingVehicle = vehicles[0];
  const [vehicleType, setVehicleType] = useState<VehicleMode>(existingVehicle?.vehicleType || 'cab');
  const [plateNumber, setPlateNumber] = useState(existingVehicle?.plateNumber || '');
  const [model, setModel] = useState(existingVehicle?.model || '');
  const [color, setColor] = useState(existingVehicle?.color || '');
  const [seatsCapacity, setSeatsCapacity] = useState(existingVehicle?.seatsCapacity || 4);
  const [fuelType, setFuelType] = useState<string>(existingVehicle?.fuelType || 'petrol');
  const [rcNumber, setRcNumber] = useState(existingVehicle?.rcNumber || '');
  const [rcDetails, setRcDetails] = useState(existingVehicle?.rcDetails || '');
  const [insuranceNumber, setInsuranceNumber] = useState(existingVehicle?.insuranceNumber || '');
  const [insuranceExpiry, setInsuranceExpiry] = useState(existingVehicle?.insuranceExpiry || '');
  const [insuranceDetails, setInsuranceDetails] = useState(existingVehicle?.insuranceDetails || '');

  // Password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [uploadingType, setUploadingType] = useState<DriverDocumentType | null>(null);

  const loadDocuments = useCallback(async () => {
    if (!user || (user.role !== 'driver' && user.role !== 'admin')) return;
    try {
      const res = await apiRequest<{ documents: DriverDocumentItem[] }>('/api/driver/documents');
      setDocuments(res.documents || []);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setPhone(user.phone);
      setEmail(user.email);
      setDateOfBirth(driver?.dateOfBirth || user.dateOfBirth || '');
      setAddress(driver?.address || user.address || '');
    }
    if (driver) {
      setBio(driver.bio || '');
      setLicenseNumber(driver.licenseNumber || '');
    }
    if (vehicles[0]) {
      const v = vehicles[0];
      setVehicleType(v.vehicleType || 'cab');
      setPlateNumber(v.plateNumber || '');
      setModel(v.model || '');
      setColor(v.color || '');
      setSeatsCapacity(v.seatsCapacity || 4);
      setFuelType(v.fuelType || 'petrol');
      setRcNumber(v.rcNumber || '');
      setRcDetails(v.rcDetails || '');
      setInsuranceNumber(v.insuranceNumber || '');
      setInsuranceExpiry(v.insuranceExpiry || '');
      setInsuranceDetails(v.insuranceDetails || '');
    }
  }, [user, driver, vehicles]);

  if (!user || (user.role !== 'driver' && user.role !== 'admin')) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="p-8 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 space-y-4">
          <h1 className="text-xl font-extrabold text-neutral-950 dark:text-white">Driver Account Required</h1>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">
            Please sign in as a Driver Partner to manage vehicle details and verification documents.
          </p>
          <button
            onClick={() => onNavigate('driver-login')}
            className="px-5 py-2.5 rounded-xl bg-[#F9C935] text-neutral-950 text-xs font-extrabold cursor-pointer"
          >
            Go to Driver Login
          </button>
        </div>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest('/api/driver/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name,
          phone,
          email,
          dateOfBirth,
          address,
          bio,
          licenseNumber,
          vehicle: {
            _id: existingVehicle?._id,
            vehicleType,
            plateNumber,
            model,
            color,
            seatsCapacity,
            fuelType,
            rcNumber,
            rcDetails,
            insuranceNumber,
            insuranceExpiry,
            insuranceDetails,
          },
        }),
      });
      await refreshProfile();
      showToast('Driver profile and vehicle details saved.', 'success');
      if (res.user) {
        // refreshed via refreshProfile
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to update driver profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUploadDoc = async (docType: DriverDocumentType, file: File | undefined) => {
    if (!file) return;
    setUploadingType(docType);
    try {
      const payload = await fileToUploadPayload(file, docType !== 'profile_photo');
      const res = await apiRequest('/api/driver/documents', {
        method: 'POST',
        body: JSON.stringify({
          docType,
          fileName: payload.fileName,
          mimeType: payload.mimeType,
          dataBase64: payload.dataBase64,
        }),
      });
      setDocuments(res.documents || []);
      await refreshProfile();
      showToast('Document uploaded securely to private storage.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Upload failed', 'error');
    } finally {
      setUploadingType(null);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showToast('New password must be at least 6 characters.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('New password and confirm password do not match.', 'error');
      return;
    }
    setSavingPw(true);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated successfully.', 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 flex flex-wrap items-center justify-between gap-4 shadow-[5px_5px_0px_0px_#F9C935]">
        <div className="flex items-center gap-4">
          <PrivateAvatar src={user.avatarUrl} name={user.name} sizeClass="w-16 h-16" />
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-extrabold text-neutral-950 dark:text-white">
                Driver Profile Management
              </h1>
              <VerificationBadge status={driver?.verifiedStatus} />
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
              Update personal details, vehicle registration, private verification documents, and security.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('driver-dashboard')}
            className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 text-xs font-bold text-neutral-900 dark:text-white cursor-pointer"
          >
            Back to Dashboard
          </button>
          <button
            type="button"
            onClick={async () => {
              await logout();
              onNavigate('home');
            }}
            className="px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Logout
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Personal & Vehicle Form */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 space-y-5"
        >
          <h2 className="text-base font-extrabold text-neutral-950 dark:text-white flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#eab308]" /> Personal &amp; Vehicle Details
          </h2>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                Mobile Number
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                Date of Birth
              </label>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 space-y-3.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-neutral-500">
              Vehicle &amp; Compliance Info
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['bike', 'auto', 'cab'] as const).map((vt) => (
                <button
                  key={vt}
                  type="button"
                  onClick={() => {
                    setVehicleType(vt);
                    if (vt === 'bike') setSeatsCapacity(1);
                    else if (vt === 'auto' && seatsCapacity < 2) setSeatsCapacity(3);
                    else if (vt === 'cab' && seatsCapacity < 2) setSeatsCapacity(4);
                  }}
                  className={`py-2 px-3 rounded-xl border text-xs font-bold capitalize inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    vehicleType === vt
                      ? 'bg-[#F9C935] border-neutral-950 text-neutral-950'
                      : 'border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {vt === 'bike' ? <Bike className="w-3.5 h-3.5" /> : <Car className="w-3.5 h-3.5" />}
                  {vt}
                </button>
              ))}
            </div>

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Vehicle Registration No.
                </label>
                <input
                  type="text"
                  value={plateNumber}
                  onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono uppercase rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Vehicle Model
                </label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Vehicle Colour
                </label>
                <input
                  type="text"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Driving Licence Number
                </label>
                <input
                  type="text"
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value.toUpperCase())}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono uppercase rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  RC Number
                </label>
                <input
                  type="text"
                  value={rcNumber}
                  onChange={(e) => setRcNumber(e.target.value.toUpperCase())}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono uppercase rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  RC Details
                </label>
                <input
                  type="text"
                  value={rcDetails}
                  onChange={(e) => setRcDetails(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Insurance Policy Number
                </label>
                <input
                  type="text"
                  value={insuranceNumber}
                  onChange={(e) => setInsuranceNumber(e.target.value.toUpperCase())}
                  className="w-full min-h-[42px] px-3 py-2 text-sm font-mono uppercase rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Insurance Expiry
                </label>
                <input
                  type="date"
                  value={insuranceExpiry}
                  onChange={(e) => setInsuranceExpiry(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-neutral-700 dark:text-neutral-300 mb-1">
                  Legal Passenger Seat Capacity
                </label>
                <select
                  value={vehicleType === 'bike' ? 1 : seatsCapacity}
                  disabled={vehicleType === 'bike'}
                  onChange={(e) => setSeatsCapacity(Number(e.target.value))}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white disabled:opacity-70"
                >
                  {vehicleType === 'bike' ? (
                    <option value={1}>1 Passenger Seat (Legal Two-Wheeler Limit)</option>
                  ) : (
                    [1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <option key={n} value={n}>
                        {n} Passenger {n === 1 ? 'Seat' : 'Seats'}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="px-6 py-3 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Save Driver &amp; Vehicle Profile</span>
          </button>
        </form>

        {/* Right Column: Private Documents + Change Password */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 space-y-4">
            <h2 className="text-base font-extrabold text-neutral-950 dark:text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#eab308]" /> Private Document Vault
            </h2>
            <p className="text-xs text-neutral-500 dark:text-neutral-400">
              Files are stored privately outside public folders and visible only to you and verified Admins.
            </p>

            <div className="space-y-3">
              {(
                [
                  { type: 'profile_photo' as const, label: 'Profile Photo', accept: 'image/jpeg,image/png,image/webp' },
                  {
                    type: 'license' as const,
                    label: 'Driving Licence',
                    accept: 'image/jpeg,image/png,image/webp,application/pdf',
                  },
                  {
                    type: 'rc' as const,
                    label: 'Vehicle RC Certificate',
                    accept: 'image/jpeg,image/png,image/webp,application/pdf',
                  },
                  {
                    type: 'insurance' as const,
                    label: 'Insurance Policy',
                    accept: 'image/jpeg,image/png,image/webp,application/pdf',
                  },
                ] as const
              ).map((slot) => {
                const doc = documents.find((d) => d.docType === slot.type);
                return (
                  <div
                    key={slot.type}
                    className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-neutral-950 dark:text-white">{slot.label}</div>
                      {doc ? (
                        <div className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400 truncate max-w-[220px]">
                          {doc.originalName} · <span className="capitalize font-bold">{doc.status}</span>
                        </div>
                      ) : (
                        <div className="text-[11px] text-neutral-400">Not uploaded</div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {doc && (
                        <button
                          type="button"
                          onClick={() => setPreviewDoc({ id: doc._id, title: `${slot.label} — ${doc.originalName}` })}
                          className="px-2.5 py-1.5 rounded-lg border border-neutral-300 dark:border-neutral-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </button>
                      )}
                      <label className="px-3 py-1.5 rounded-lg bg-neutral-950 dark:bg-[#F9C935] text-white dark:text-neutral-950 text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
                        {uploadingType === slot.type ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{doc ? 'Update' : 'Upload'}</span>
                        <input
                          type="file"
                          accept={slot.accept}
                          className="hidden"
                          onChange={(e) => handleUploadDoc(slot.type, e.target.files?.[0])}
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={handleChangePassword}
            className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 space-y-3.5"
          >
            <h2 className="text-base font-extrabold text-neutral-950 dark:text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#eab308]" /> Change Driver Password
            </h2>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
            />
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min. 6 characters)"
              className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
            />
            <input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-800 text-neutral-950 dark:text-white"
            />
            <button
              type="submit"
              disabled={savingPw}
              className="w-full py-2.5 rounded-xl bg-neutral-950 dark:bg-white text-white dark:text-neutral-950 text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {savingPw ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>

      <PrivateDocPreviewModal
        docId={previewDoc?.id || null}
        title={previewDoc?.title || 'Document Preview'}
        onClose={() => setPreviewDoc(null)}
      />
    </div>
  );
}
