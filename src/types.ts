export type UserRole = 'passenger' | 'driver' | 'admin';
export type LangCode = 'en' | 'kn' | 'hi' | 'ta' | 'te';
export type ThemeMode = 'light' | 'dark';
export type VehicleMode = 'bike' | 'auto' | 'cab';
export type ShareVehicleMode = 'all' | 'bike' | 'car';
export type DriverVerificationStatus = 'pending' | 'approved' | 'rejected' | 'verified';
export type DriverDocumentType = 'profile_photo' | 'license' | 'rc' | 'insurance';

export type PageView =
  | 'home'
  | 'find-rides'
  | 'share-seats'
  | 'bike-share'
  | 'car-share'
  | 'offer-ride'
  | 'dashboard'
  | 'offers'
  | 'rewards'
  | 'profile'
  | 'login'
  | 'register'
  | 'forgot-password'
  | 'driver-register'
  | 'driver-login'
  | 'driver-dashboard'
  | 'driver-profile'
  | 'about'
  | 'contact'
  | 'help'
  | 'terms'
  | 'admin';

export interface GeoPoint {
  name: string;
  address?: string;
  lat: number;
  lng: number;
}

export interface UserProfile {
  _id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  avatarUrl: string;
  dateOfBirth?: string;
  address?: string;
  preferredLanguage: LangCode;
  preferredTheme: ThemeMode;
  referralCode: string;
  walletCredits: number;
  rewardPoints: number;
  rewardTier: 'Bronze' | 'Silver' | 'Gold' | 'Platinum';
  emergencyContact: {
    name: string;
    phone: string;
    relation: string;
  };
  welcomeCouponClaimed: boolean;
  isSuspended: boolean;
}

export interface DriverProfile {
  _id: string;
  userId: string;
  licenseNumber: string;
  dateOfBirth?: string;
  address?: string;
  verifiedStatus: DriverVerificationStatus;
  verificationNotes?: string;
  isOnline: boolean;
  availabilityUpdatedAt?: string | null;
  totalTrips: number;
  totalEarnings: number;
  ratingAverage: number;
  ratingCount: number;
  bio: string;
}

export interface Vehicle {
  _id: string;
  vehicleType?: VehicleMode;
  make: string;
  model: string;
  color: string;
  plateNumber: string;
  seatsCapacity: number;
  fuelType: 'petrol' | 'diesel' | 'ev' | 'hybrid' | 'cng';
  rcNumber?: string;
  rcDetails?: string;
  insuranceNumber?: string;
  insuranceDetails?: string;
  insuranceExpiry?: string;
}

export interface DriverDocumentItem {
  _id: string;
  driverId: string;
  userId: string;
  docType: DriverDocumentType;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  status: 'pending' | 'approved' | 'rejected';
  reviewNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RideMatch {
  totalScore: number;
  routeScore: number;
  timeScore: number;
  seatScore: number;
  pickupOffsetKm: number;
  dropOffsetKm: number;
  timeDiffMinutes: number;
}

export interface Ride {
  _id: string;
  driverId: string;
  vehicleId: string;
  origin: GeoPoint;
  destination: GeoPoint;
  departureDate: string;
  departureTime: string;
  totalSeats: number;
  availableSeats: number;
  pricePerSeat: number;
  distanceKm: number;
  estimatedMinutes: number;
  co2SavedKg: number;
  notes: string;
  status: 'scheduled' | 'active' | 'completed' | 'cancelled';
  liveLocation?: {
    lat: number | null;
    lng: number | null;
    sharing: boolean;
    updatedAt: string | null;
  };
  driver?: {
    _id: string;
    name: string;
    avatarUrl: string;
    verifiedStatus: DriverVerificationStatus;
    isOnline?: boolean;
    ratingAverage: number;
    ratingCount: number;
    totalTrips: number;
    bio: string;
  } | null;
  vehicle?: Vehicle | null;
  match?: RideMatch;
}

export type SharedRideStatus = 'draft' | 'published' | 'fully_booked' | 'started' | 'completed' | 'cancelled';

export interface SharedRidePassengerSummary {
  bookingId: string;
  passengerId: string;
  name: string;
  phone: string;
  avatarUrl?: string;
  seatsBooked: number;
  pickupNote?: string;
  createdAt: string;
}

export interface SharedRideItem {
  _id: string;
  driverId: string;
  driverProfileId: string;
  vehicleId: string;
  vehicleType: 'bike' | 'car';
  pickupLocation: GeoPoint;
  destinationLocation: GeoPoint;
  travelDate: string;
  departureTime: string;
  totalSeats: number;
  availableSeats: number;
  bookedSeats?: number;
  totalEstimatedCost: number;
  pricePerPassenger: number;
  maxDetourKm: number;
  instructions: string;
  distanceKm: number;
  estimatedMinutes: number;
  confirmedBookingsCount: number;
  status: SharedRideStatus;
  createdAt: string;
  updatedAt: string;
  vehicle?: Vehicle | null;
  driver?: {
    _id: string;
    name: string;
    avatarUrl?: string;
    verifiedStatus: DriverVerificationStatus;
    ratingAverage: number;
    ratingCount: number;
    totalTrips: number;
  } | null;
  confirmedPassengers?: SharedRidePassengerSummary[];
  canEditFull?: boolean;
}

export interface Booking {
  _id: string;
  rideId: string;
  passengerId: string;
  driverId: string;
  seatsBooked: number;
  originalAmount: number;
  discountAmount: number;
  pointsRedeemed: number;
  pointsDiscountAmount: number;
  creditsUsed: number;
  finalAmount: number;
  couponCode: string | null;
  status: 'pending' | 'confirmed' | 'rejected' | 'cancelled' | 'completed';
  pickupNote: string;
  createdAt: string;
  updatedAt?: string;
  ride?: Ride | null;
  driver?: (UserProfile & { driverMeta?: DriverProfile | null }) | null;
  passenger?: UserProfile | null;
  vehicle?: Vehicle | null;
  hasReviewed?: boolean;
}

export interface CouponOffer {
  _id: string;
  code: string;
  title: string;
  description: string;
  category: 'welcome' | 'diwali' | 'newyear' | 'weekend' | 'student' | 'seasonal';
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  maxDiscount: number;
  minBookingAmount: number;
  startDate: string;
  expiryDate: string;
  usageLimit: number;
  usedCount: number;
  onePerUser: boolean;
  isActive: boolean;
  computedStatus?: 'active' | 'expired' | 'upcoming' | 'inactive' | 'exhausted';
  alreadyRedeemed?: boolean;
}

export interface NotificationItem {
  _id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  metadata?: Record<string, any>;
}
