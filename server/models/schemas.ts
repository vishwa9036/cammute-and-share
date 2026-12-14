import mongoose, { Schema } from 'mongoose';

const UserSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true },
    phone: { type: String, required: true, trim: true },
    phoneNormalized: { type: String, default: '' },
    role: { type: String, enum: ['passenger', 'driver', 'admin'], default: 'passenger', index: true },
    avatarUrl: { type: String, default: '' },
    dateOfBirth: { type: String, default: '' },
    address: { type: String, default: '' },
    preferredLanguage: { type: String, enum: ['en', 'kn', 'hi', 'ta', 'te'], default: 'en' },
    preferredTheme: { type: String, enum: ['light', 'dark'], default: 'light' },
    referralCode: { type: String, required: true, unique: true, uppercase: true, index: true },
    referredBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    walletCredits: { type: Number, default: 0, min: 0 },
    rewardPoints: { type: Number, default: 0, min: 0 },
    rewardTier: { type: String, enum: ['Bronze', 'Silver', 'Gold', 'Platinum'], default: 'Bronze' },
    emergencyContact: {
      name: { type: String, default: '' },
      phone: { type: String, default: '' },
      relation: { type: String, default: '' },
    },
    welcomeCouponClaimed: { type: Boolean, default: false },
    resetTokenHash: { type: String, default: null },
    resetTokenExpiresAt: { type: Date, default: null },
    resetAttempts: { type: Number, default: 0 },
    isSuspended: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const DriverSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    licenseNumber: { type: String, required: true, trim: true },
    dateOfBirth: { type: String, default: '' },
    address: { type: String, default: '' },
    verifiedStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'verified'],
      default: 'pending',
      index: true,
    },
    verificationNotes: { type: String, default: '' },
    isOnline: { type: Boolean, default: false, index: true },
    availabilityUpdatedAt: { type: Date, default: null },
    totalTrips: { type: Number, default: 0, min: 0 },
    totalEarnings: { type: Number, default: 0, min: 0 },
    ratingAverage: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
    bio: { type: String, default: '' },
    liveLocationSharing: { type: Boolean, default: false },
    lastLocation: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      updatedAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

const VehicleSchema = new Schema(
  {
    driverId: { type: Schema.Types.ObjectId, ref: 'Driver', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    vehicleType: { type: String, enum: ['bike', 'auto', 'cab'], default: 'cab', index: true },
    make: { type: String, default: '', trim: true },
    model: { type: String, required: true, trim: true },
    color: { type: String, required: true, trim: true },
    plateNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    seatsCapacity: { type: Number, required: true, min: 1, max: 7 },
    fuelType: { type: String, enum: ['petrol', 'diesel', 'ev', 'hybrid', 'cng'], default: 'petrol' },
    rcNumber: { type: String, default: '', trim: true },
    rcDetails: { type: String, default: '', trim: true },
    insuranceNumber: { type: String, default: '', trim: true },
    insuranceDetails: { type: String, default: '', trim: true },
    insuranceExpiry: { type: String, default: '' },
  },
  { timestamps: true }
);

const DriverDocumentSchema = new Schema(
  {
    driverId: { type: Schema.Types.ObjectId, ref: 'Driver', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    docType: {
      type: String,
      enum: ['profile_photo', 'license', 'rc', 'insurance'],
      required: true,
      index: true,
    },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    storageKey: { type: String, required: true, unique: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    reviewNote: { type: String, default: '' },
  },
  { timestamps: true }
);
DriverDocumentSchema.index({ userId: 1, docType: 1 });

const LocationPointSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    address: { type: String, default: '' },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
  },
  { _id: false }
);

const RideSchema = new Schema(
  {
    driverId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle', required: true },
    origin: { type: LocationPointSchema, required: true },
    destination: { type: LocationPointSchema, required: true },
    departureDate: { type: String, required: true, index: true },
    departureTime: { type: String, required: true },
    totalSeats: { type: Number, required: true, min: 1, max: 7 },
    availableSeats: { type: Number, required: true, min: 0, max: 7 },
    pricePerSeat: { type: Number, required: true, min: 10 },
    distanceKm: { type: Number, required: true, min: 0 },
    estimatedMinutes: { type: Number, required: true, min: 1 },
    co2SavedKg: { type: Number, default: 0 },
    notes: { type: String, default: '', maxlength: 300 },
    status: { type: String, enum: ['scheduled', 'active', 'completed', 'cancelled'], default: 'scheduled', index: true },
    liveLocation: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      sharing: { type: Boolean, default: false },
      updatedAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);
RideSchema.index({ departureDate: 1, status: 1 });

const BookingSchema = new Schema(
  {
    rideId: { type: Schema.Types.ObjectId, ref: 'Ride', required: true, index: true },
    passengerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    driverId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    seatsBooked: { type: Number, required: true, min: 1, max: 6 },
    originalAmount: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    pointsRedeemed: { type: Number, default: 0, min: 0 },
    pointsDiscountAmount: { type: Number, default: 0, min: 0 },
    creditsUsed: { type: Number, default: 0, min: 0 },
    finalAmount: { type: Number, required: true, min: 0 },
    couponCode: { type: String, default: null },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'rejected', 'cancelled', 'completed'],
      default: 'pending',
      index: true,
    },
    pickupNote: { type: String, default: '' },
    passengerLiveLocation: {
      lat: { type: Number, default: null },
      lng: { type: Number, default: null },
      sharing: { type: Boolean, default: false },
      updatedAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);
BookingSchema.index({ passengerId: 1, status: 1 });

const CouponSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    category: {
      type: String,
      enum: ['welcome', 'diwali', 'newyear', 'weekend', 'student', 'seasonal'],
      default: 'seasonal',
    },
    discountType: { type: String, enum: ['percentage', 'fixed'], required: true },
    discountValue: { type: Number, required: true, min: 1 },
    maxDiscount: { type: Number, required: true, min: 1 },
    minBookingAmount: { type: Number, default: 0, min: 0 },
    startDate: { type: String, required: true },
    expiryDate: { type: String, required: true, index: true },
    usageLimit: { type: Number, default: 1000, min: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
    onePerUser: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

const CouponRedemptionSchema = new Schema(
  {
    couponId: { type: Schema.Types.ObjectId, ref: 'Coupon', required: true, index: true },
    couponCode: { type: String, required: true, uppercase: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true },
    discountAmount: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);
CouponRedemptionSchema.index({ couponCode: 1, userId: 1 });

const ReferralSchema = new Schema(
  {
    referrerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    referredUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    referralCode: { type: String, required: true },
    rewardAmount: { type: Number, default: 50 },
    status: { type: String, enum: ['pending', 'credited'], default: 'pending', index: true },
    creditedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const RewardSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['earn', 'redeem'], required: true },
    points: { type: Number, required: true },
    description: { type: String, required: true },
    referenceId: { type: String, default: '' },
  },
  { timestamps: true }
);

const NotificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: {
      type: String,
      enum: [
        'registration',
        'booking_request',
        'booking_confirmed',
        'booking_rejected',
        'ride_cancelled',
        'offer',
        'referral_reward',
        'coupon_expiry',
        'safety',
      ],
      required: true,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    isRead: { type: Boolean, default: false, index: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

const ReviewSchema = new Schema(
  {
    rideId: { type: Schema.Types.ObjectId, ref: 'Ride', required: true, index: true },
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    reviewerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    revieweeId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reviewerRole: { type: String, enum: ['passenger', 'driver'], required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: '', maxlength: 500 },
  },
  { timestamps: true }
);
ReviewSchema.index({ bookingId: 1, reviewerId: 1 }, { unique: true });

const ReportSchema = new Schema(
  {
    reporterId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reportedUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    rideId: { type: Schema.Types.ObjectId, ref: 'Ride', default: null },
    category: {
      type: String,
      enum: ['unsafe_driving', 'harassment', 'no_show', 'fraud', 'other'],
      required: true,
    },
    description: { type: String, required: true, maxlength: 1000 },
    status: { type: String, enum: ['open', 'reviewing', 'resolved', 'dismissed'], default: 'open', index: true },
    adminNotes: { type: String, default: '' },
  },
  { timestamps: true }
);

const ContactMessageSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    type: { type: String, enum: ['support', 'feedback', 'partnership'], default: 'support' },
  },
  { timestamps: true }
);

const SystemConfigSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    value: { type: String, required: true },
  },
  { timestamps: true }
);

const SharedRideSchema = new Schema(
  {
    driverId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    driverProfileId: { type: Schema.Types.ObjectId, ref: 'Driver', required: true, index: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle', required: true },
    vehicleType: { type: String, enum: ['bike', 'car'], required: true, index: true },
    pickupLocation: { type: LocationPointSchema, required: true },
    destinationLocation: { type: LocationPointSchema, required: true },
    travelDate: { type: String, required: true, index: true },
    departureTime: { type: String, required: true },
    totalSeats: { type: Number, required: true, min: 1, max: 7 },
    availableSeats: { type: Number, required: true, min: 0, max: 7 },
    totalEstimatedCost: { type: Number, required: true, min: 20 },
    pricePerPassenger: { type: Number, required: true, min: 10 },
    maxDetourKm: { type: Number, required: true, min: 0, max: 30, default: 2 },
    instructions: { type: String, default: '', maxlength: 400 },
    distanceKm: { type: Number, required: true, min: 0 },
    estimatedMinutes: { type: Number, required: true, min: 1 },
    confirmedBookingsCount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['draft', 'published', 'fully_booked', 'started', 'completed', 'cancelled'],
      default: 'published',
      index: true,
    },
  },
  { timestamps: true }
);
SharedRideSchema.index({ driverId: 1, travelDate: 1, status: 1 });
SharedRideSchema.index({ vehicleType: 1, travelDate: 1, status: 1 });

export const MongooseModels = {
  User: mongoose.models.User || mongoose.model('User', UserSchema),
  Driver: mongoose.models.Driver || mongoose.model('Driver', DriverSchema),
  Vehicle: mongoose.models.Vehicle || mongoose.model('Vehicle', VehicleSchema),
  DriverDocument: mongoose.models.DriverDocument || mongoose.model('DriverDocument', DriverDocumentSchema),
  Ride: mongoose.models.Ride || mongoose.model('Ride', RideSchema),
  SharedRide: mongoose.models.SharedRide || mongoose.model('SharedRide', SharedRideSchema, 'shared_rides'),
  Booking: mongoose.models.Booking || mongoose.model('Booking', BookingSchema),
  Coupon: mongoose.models.Coupon || mongoose.model('Coupon', CouponSchema),
  CouponRedemption: mongoose.models.CouponRedemption || mongoose.model('CouponRedemption', CouponRedemptionSchema),
  Referral: mongoose.models.Referral || mongoose.model('Referral', ReferralSchema),
  Reward: mongoose.models.Reward || mongoose.model('Reward', RewardSchema),
  Notification: mongoose.models.Notification || mongoose.model('Notification', NotificationSchema),
  Review: mongoose.models.Review || mongoose.model('Review', ReviewSchema),
  Report: mongoose.models.Report || mongoose.model('Report', ReportSchema),
  ContactMessage: mongoose.models.ContactMessage || mongoose.model('ContactMessage', ContactMessageSchema),
  SystemConfig: mongoose.models.SystemConfig || mongoose.model('SystemConfig', SystemConfigSchema),
};

