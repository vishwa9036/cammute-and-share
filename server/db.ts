import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { MongooseModels } from './models/schemas.ts';
import { estimateCo2SavedKg, estimateTravelMinutes, haversineDistanceKm } from './matching.ts';

export type UserRole = 'passenger' | 'driver' | 'admin';
export type LangCode = 'en' | 'kn' | 'hi' | 'ta' | 'te';
export type ThemeMode = 'light' | 'dark';

export interface DbRecord {
  _id: string;
  createdAt: string;
  updatedAt: string;
  [key: string]: any;
}

const DATA_FILE = path.resolve(process.cwd(), '.commuteshare-data.json');

interface StoreData {
  users: DbRecord[];
  drivers: DbRecord[];
  vehicles: DbRecord[];
  driverdocuments: DbRecord[];
  rides: DbRecord[];
  shared_rides: DbRecord[];
  bookings: DbRecord[];
  coupons: DbRecord[];
  couponredemptions: DbRecord[];
  referrals: DbRecord[];
  rewards: DbRecord[];
  notifications: DbRecord[];
  reviews: DbRecord[];
  reports: DbRecord[];
  contactmessages: DbRecord[];
  systemconfigs: DbRecord[];
}

export type CollectionName = keyof StoreData;

const EMPTY_STORE: StoreData = {
  users: [],
  drivers: [],
  vehicles: [],
  driverdocuments: [],
  rides: [],
  shared_rides: [],
  bookings: [],
  coupons: [],
  couponredemptions: [],
  referrals: [],
  rewards: [],
  notifications: [],
  reviews: [],
  reports: [],
  contactmessages: [],
  systemconfigs: [],
};

let useMongoose = false;
let memoryStore: StoreData = structuredClone(EMPTY_STORE);

function generateObjectId(): string {
  return crypto.randomBytes(12).toString('hex');
}

function persistLocalStore(): void {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(memoryStore, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to persist local store:', err);
  }
}

function loadLocalStore(): boolean {
  if (!fs.existsSync(DATA_FILE)) return false;
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    memoryStore = { ...structuredClone(EMPTY_STORE), ...parsed };
    return true;
  } catch {
    return false;
  }
}

function normalizeDoc(doc: any): DbRecord | null {
  if (!doc) return null;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  plain._id = String(plain._id);
  for (const key of Object.keys(plain)) {
    if (plain[key] && typeof plain[key] === 'object' && plain[key]._bsontype === 'ObjectId') {
      plain[key] = String(plain[key]);
    } else if (plain[key] instanceof Date) {
      plain[key] = plain[key].toISOString();
    }
  }
  return plain as DbRecord;
}

function getModel(collection: CollectionName): any {
  const map: Record<CollectionName, any> = {
    users: MongooseModels.User,
    drivers: MongooseModels.Driver,
    vehicles: MongooseModels.Vehicle,
    driverdocuments: MongooseModels.DriverDocument,
    rides: MongooseModels.Ride,
    shared_rides: MongooseModels.SharedRide,
    bookings: MongooseModels.Booking,
    coupons: MongooseModels.Coupon,
    couponredemptions: MongooseModels.CouponRedemption,
    referrals: MongooseModels.Referral,
    rewards: MongooseModels.Reward,
    notifications: MongooseModels.Notification,
    reviews: MongooseModels.Review,
    reports: MongooseModels.Report,
    contactmessages: MongooseModels.ContactMessage,
    systemconfigs: MongooseModels.SystemConfig,
  };
  return map[collection];
}

function matchesFilter(doc: DbRecord, filter: Record<string, any>): boolean {
  for (const [k, v] of Object.entries(filter)) {
    if (v === undefined) continue;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      if ('$in' in v && Array.isArray(v.$in)) {
        if (!v.$in.map(String).includes(String(doc[k]))) return false;
        continue;
      }
      if ('$ne' in v) {
        if (String(doc[k]) === String(v.$ne)) return false;
        continue;
      }
    }
    if (String(doc[k] ?? '') !== String(v ?? '')) return false;
  }
  return true;
}

export const db = {
  isMongoConnected: () => useMongoose,

  async find(collection: CollectionName, filter: Record<string, any> = {}, sort?: Record<string, 1 | -1>): Promise<DbRecord[]> {
    if (useMongoose) {
      let query = getModel(collection).find(filter);
      if (sort) query = query.sort(sort);
      const docs = await query.exec();
      return docs.map((d: any) => normalizeDoc(d)!);
    }
    let results = memoryStore[collection].filter((d) => matchesFilter(d, filter));
    if (sort) {
      const entries = Object.entries(sort);
      results = [...results].sort((a, b) => {
        for (const [field, dir] of entries) {
          const av = a[field] ?? '';
          const bv = b[field] ?? '';
          if (av < bv) return -1 * dir;
          if (av > bv) return 1 * dir;
        }
        return 0;
      });
    }
    return results.map((d) => structuredClone(d));
  },

  async findOne(collection: CollectionName, filter: Record<string, any>): Promise<DbRecord | null> {
    if (useMongoose) {
      const doc = await getModel(collection).findOne(filter).exec();
      return normalizeDoc(doc);
    }
    const found = memoryStore[collection].find((d) => matchesFilter(d, filter));
    return found ? structuredClone(found) : null;
  },

  async findById(collection: CollectionName, id: string): Promise<DbRecord | null> {
    if (!id) return null;
    if (useMongoose) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const doc = await getModel(collection).findById(id).exec();
      return normalizeDoc(doc);
    }
    const found = memoryStore[collection].find((d) => d._id === id);
    return found ? structuredClone(found) : null;
  },

  async create(collection: CollectionName, data: Record<string, any>): Promise<DbRecord> {
    if (useMongoose) {
      const doc = await getModel(collection).create(data);
      return normalizeDoc(doc)!;
    }
    const now = new Date().toISOString();
    const record: DbRecord = {
      _id: data._id || generateObjectId(),
      ...structuredClone(data),
      createdAt: data.createdAt || now,
      updatedAt: now,
    };
    memoryStore[collection].push(record);
    persistLocalStore();
    return structuredClone(record);
  },

  async updateById(collection: CollectionName, id: string, update: Record<string, any>): Promise<DbRecord | null> {
    if (useMongoose) {
      if (!mongoose.Types.ObjectId.isValid(id)) return null;
      const doc = await getModel(collection).findByIdAndUpdate(id, update, { new: true }).exec();
      return normalizeDoc(doc);
    }
    const idx = memoryStore[collection].findIndex((d) => d._id === id);
    if (idx === -1) return null;
    const current = { ...memoryStore[collection][idx] };
    if (update.$inc) {
      for (const [k, val] of Object.entries(update.$inc)) {
        current[k] = (Number(current[k]) || 0) + Number(val);
      }
    }
    const flat = update.$set ? { ...update.$set } : { ...update };
    delete flat.$inc;
    delete flat.$set;
    Object.assign(current, flat, { updatedAt: new Date().toISOString() });
    memoryStore[collection][idx] = current;
    persistLocalStore();
    return structuredClone(current);
  },

  async updateMany(collection: CollectionName, filter: Record<string, any>, update: Record<string, any>): Promise<number> {
    if (useMongoose) {
      const res = await getModel(collection).updateMany(filter, update).exec();
      return res.modifiedCount || 0;
    }
    let count = 0;
    const now = new Date().toISOString();
    memoryStore[collection] = memoryStore[collection].map((doc) => {
      if (!matchesFilter(doc, filter)) return doc;
      count++;
      return { ...doc, ...(update.$set || update), updatedAt: now };
    });
    if (count > 0) persistLocalStore();
    return count;
  },

  async deleteById(collection: CollectionName, id: string): Promise<boolean> {
    if (useMongoose) {
      if (!mongoose.Types.ObjectId.isValid(id)) return false;
      const res = await getModel(collection).findByIdAndDelete(id).exec();
      return !!res;
    }
    const prev = memoryStore[collection].length;
    memoryStore[collection] = memoryStore[collection].filter((d) => d._id !== id);
    if (memoryStore[collection].length !== prev) {
      persistLocalStore();
      return true;
    }
    return false;
  },

  async count(collection: CollectionName, filter: Record<string, any> = {}): Promise<number> {
    if (useMongoose) {
      return getModel(collection).countDocuments(filter).exec();
    }
    return memoryStore[collection].filter((d) => matchesFilter(d, filter)).length;
  },
};

function offsetDateDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function generateReferralCode(name: string): string {
  const clean = name.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3) || 'USR';
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `CS-${clean}${suffix}`;
}

export function calculateRewardTier(points: number): 'Bronze' | 'Silver' | 'Gold' | 'Platinum' {
  if (points >= 1000) return 'Platinum';
  if (points >= 500) return 'Gold';
  if (points >= 200) return 'Silver';
  return 'Bronze';
}

export async function seedInitialData(): Promise<void> {
  const existingUsers = await db.count('users');
  if (existingUsers > 0) return;

  // Sample accounts use randomized runtime hashes (demo login goes through server-side /api/auth/demo-session)
  const demoSecret = crypto.randomBytes(16).toString('hex');
  const hash = await bcrypt.hash(demoSecret, 10);

  const arjun = await db.create('users', {
    name: 'Arjun Mehta',
    email: 'arjun.driver@commuteshare.demo',
    passwordHash: hash,
    phone: '+91 98450 11223',
    role: 'driver',
    avatarUrl: '/src/assets/images/driver_avatar_arjun_1797252126083.jpg',
    preferredLanguage: 'en',
    preferredTheme: 'light',
    referralCode: 'CS-ARJ101',
    walletCredits: 150,
    rewardPoints: 620,
    rewardTier: 'Gold',
    emergencyContact: { name: 'Rohan Mehta', phone: '+91 98450 99881', relation: 'Brother' },
    welcomeCouponClaimed: true,
    isSuspended: false,
  });

  const priya = await db.create('users', {
    name: 'Priya Nair',
    email: 'priya.driver@commuteshare.demo',
    passwordHash: hash,
    phone: '+91 98801 44556',
    role: 'driver',
    avatarUrl: '/src/assets/images/driver_avatar_priya_1797252127713.jpg',
    preferredLanguage: 'en',
    preferredTheme: 'light',
    referralCode: 'CS-PRI202',
    walletCredits: 100,
    rewardPoints: 340,
    rewardTier: 'Silver',
    emergencyContact: { name: 'Meera Nair', phone: '+91 98801 77665', relation: 'Sister' },
    welcomeCouponClaimed: true,
    isSuspended: false,
  });

  const kavya = await db.create('users', {
    name: 'Kavya Rao',
    email: 'kavya.passenger@commuteshare.demo',
    passwordHash: hash,
    phone: '+91 97412 33445',
    role: 'passenger',
    avatarUrl: '',
    preferredLanguage: 'en',
    preferredTheme: 'light',
    referralCode: 'CS-KAV303',
    referredBy: arjun._id,
    walletCredits: 50,
    rewardPoints: 180,
    rewardTier: 'Bronze',
    emergencyContact: { name: 'Suresh Rao', phone: '+91 97412 00112', relation: 'Father' },
    welcomeCouponClaimed: false,
    isSuspended: false,
  });

  const driverArjun = await db.create('drivers', {
    userId: arjun._id,
    licenseNumber: 'KA05-20210048912',
    dateOfBirth: '1993-06-14',
    address: '4th Block, Koramangala, Bengaluru 560034',
    verifiedStatus: 'approved',
    verificationNotes: 'Seeded approved commuter partner',
    isOnline: true,
    availabilityUpdatedAt: new Date().toISOString(),
    totalTrips: 42,
    totalEarnings: 14850,
    ratingAverage: 4.9,
    ratingCount: 18,
    bio: 'Daily commuter between Koramangala and Electronic City. Quiet AC cabin, punctual departures.',
    liveLocationSharing: false,
    lastLocation: { lat: 12.9352, lng: 77.6245, updatedAt: new Date().toISOString() },
  });

  const driverPriya = await db.create('drivers', {
    userId: priya._id,
    licenseNumber: 'KA03-20200071234',
    dateOfBirth: '1995-02-22',
    address: '100ft Road, Indiranagar, Bengaluru 560038',
    verifiedStatus: 'approved',
    verificationNotes: 'Seeded approved commuter partner',
    isOnline: true,
    availabilityUpdatedAt: new Date().toISOString(),
    totalTrips: 29,
    totalEarnings: 9420,
    ratingAverage: 4.8,
    ratingCount: 12,
    bio: 'Architect commuting from Indiranagar to Whitefield ITPL. EV carpool with clean music.',
    liveLocationSharing: false,
    lastLocation: { lat: 12.9784, lng: 77.6408, updatedAt: new Date().toISOString() },
  });

  const vehArjun = await db.create('vehicles', {
    driverId: driverArjun._id,
    userId: arjun._id,
    vehicleType: 'cab',
    make: 'Tata',
    model: 'Nexon EV Max',
    color: 'Intensi-Teal',
    plateNumber: 'KA05MN4821',
    seatsCapacity: 4,
    fuelType: 'ev',
    rcNumber: 'RC-KA05-99104821',
    rcDetails: 'Valid up to 2036 · Private EV Registration',
    insuranceNumber: 'POL-ACKO-8829104',
    insuranceDetails: 'Comprehensive Zero-Dep · Acko General Insurance',
    insuranceExpiry: '2027-08-15',
  });

  const vehPriya = await db.create('vehicles', {
    driverId: driverPriya._id,
    userId: priya._id,
    vehicleType: 'cab',
    make: 'Hyundai',
    model: 'i20 Asta',
    color: 'Titan Grey',
    plateNumber: 'KA03AB7390',
    seatsCapacity: 4,
    fuelType: 'petrol',
    rcNumber: 'RC-KA03-77417390',
    rcDetails: 'Valid up to 2035 · Bengaluru East RTO',
    insuranceNumber: 'POL-HDFC-5530192',
    insuranceDetails: 'Comprehensive Cover · HDFC ERGO',
    insuranceExpiry: '2027-11-20',
  });

  const sampleRoutes = [
    {
      driverId: arjun._id,
      vehicleId: vehArjun._id,
      origin: { name: 'Koramangala 4th Block', address: 'Sony World Junction, Bengaluru', lat: 12.9352, lng: 77.6245 },
      destination: { name: 'Electronic City Phase 1', address: 'Infosys Gate 2, Bengaluru', lat: 12.8452, lng: 77.6602 },
      departureDate: offsetDateDays(0),
      departureTime: '08:45',
      totalSeats: 3,
      availableSeats: 3,
      pricePerSeat: 120,
      notes: 'Leaving strictly on time via Silk Board flyover. Bag space available.',
      status: 'scheduled',
    },
    {
      driverId: priya._id,
      vehicleId: vehPriya._id,
      origin: { name: 'Indiranagar 100ft Road', address: 'CMH Road Metro Station, Bengaluru', lat: 12.9784, lng: 77.6408 },
      destination: { name: 'Whitefield ITPL', address: 'Ascendas Park Square, Bengaluru', lat: 12.9855, lng: 77.7366 },
      departureDate: offsetDateDays(0),
      departureTime: '09:15',
      totalSeats: 3,
      availableSeats: 2,
      pricePerSeat: 140,
      notes: 'Direct outer ring / Hoodi corridor. Student friendly.',
      status: 'scheduled',
    },
    {
      driverId: arjun._id,
      vehicleId: vehArjun._id,
      origin: { name: 'MG Road Metro', address: 'Anil Kumble Circle, Bengaluru', lat: 12.9756, lng: 77.6066 },
      destination: { name: 'Yelahanka Campus Hub', address: 'MVIT / Reva University Road, Bengaluru', lat: 13.1007, lng: 77.5963 },
      departureDate: offsetDateDays(1),
      departureTime: '08:30',
      totalSeats: 3,
      availableSeats: 3,
      pricePerSeat: 150,
      notes: 'Morning university express via Hebbal Flyover.',
      status: 'scheduled',
    },
    {
      driverId: priya._id,
      vehicleId: vehPriya._id,
      origin: { name: 'Jayanagar 4th Block', address: 'Cool Joint Circle, Bengaluru', lat: 12.925, lng: 77.5838 },
      destination: { name: 'Manyata Tech Park', address: 'Nagawara Ring Road, Bengaluru', lat: 13.0458, lng: 77.6203 },
      departureDate: offsetDateDays(1),
      departureTime: '09:00',
      totalSeats: 4,
      availableSeats: 4,
      pricePerSeat: 160,
      notes: 'AC sedan, verified commuter pool.',
      status: 'scheduled',
    },
    {
      driverId: arjun._id,
      vehicleId: vehArjun._id,
      origin: { name: 'HSR Layout Sector 2', address: '27th Main Road, Bengaluru', lat: 12.9121, lng: 77.6446 },
      destination: { name: 'Electronic City Phase 1', address: 'Wipro Gate, Bengaluru', lat: 12.8399, lng: 77.677 },
      departureDate: offsetDateDays(-2),
      departureTime: '09:00',
      totalSeats: 3,
      availableSeats: 2,
      pricePerSeat: 110,
      notes: 'Completed morning EV ride.',
      status: 'completed',
    },
  ];

  const createdRides: DbRecord[] = [];
  for (const r of sampleRoutes) {
    const distanceKm = haversineDistanceKm(r.origin.lat, r.origin.lng, r.destination.lat, r.destination.lng);
    const estimatedMinutes = estimateTravelMinutes(distanceKm);
    const co2SavedKg = estimateCo2SavedKg(distanceKm, 1);
    const created = await db.create('rides', {
      ...r,
      distanceKm,
      estimatedMinutes,
      co2SavedKg,
      liveLocation: { lat: r.origin.lat, lng: r.origin.lng, sharing: false, updatedAt: null },
    });
    createdRides.push(created);
  }

  // Completed booking for sample history + review demonstration
  const pastBooking = await db.create('bookings', {
    rideId: createdRides[4]._id,
    passengerId: kavya._id,
    driverId: arjun._id,
    seatsBooked: 1,
    originalAmount: 110,
    discountAmount: 0,
    pointsRedeemed: 0,
    pointsDiscountAmount: 0,
    creditsUsed: 0,
    finalAmount: 110,
    couponCode: null,
    status: 'completed',
    pickupNote: 'Near HSR BDA Complex',
    passengerLiveLocation: { lat: null, lng: null, sharing: false, updatedAt: null },
  });

  await db.create('reviews', {
    rideId: createdRides[4]._id,
    bookingId: pastBooking._id,
    reviewerId: kavya._id,
    revieweeId: arjun._id,
    reviewerRole: 'passenger',
    rating: 5,
    comment: 'Super smooth EV ride, arrived right on time and very safe driving!',
  });

  await db.create('referrals', {
    referrerId: arjun._id,
    referredUserId: kavya._id,
    referralCode: 'CS-ARJ101',
    rewardAmount: 50,
    status: 'credited',
    creditedAt: new Date().toISOString(),
  });

  await db.create('rewards', {
    userId: kavya._id,
    type: 'earn',
    points: 180,
    description: 'Completed eco-carpool ride + onboarding bonus',
    referenceId: pastBooking._id,
  });

  await db.create('rewards', {
    userId: arjun._id,
    type: 'earn',
    points: 620,
    description: 'Verified EV host milestones & completed trips',
    referenceId: createdRides[4]._id,
  });

  const coupons = [
    {
      code: 'WELCOME20',
      title: 'Welcome New Commuter Offer',
      description: 'Flat 20% off on your first eligible ride booking across any corridor.',
      category: 'welcome',
      discountType: 'percentage',
      discountValue: 20,
      maxDiscount: 80,
      minBookingAmount: 50,
      startDate: offsetDateDays(-30),
      expiryDate: offsetDateDays(180),
      usageLimit: 5000,
      usedCount: 14,
      onePerUser: true,
      isActive: true,
    },
    {
      code: 'DIWALI25',
      title: 'Diwali Festival Carpool Bonus',
      description: 'Celebrate greener festive travel with 25% off up to ₹100.',
      category: 'diwali',
      discountType: 'percentage',
      discountValue: 25,
      maxDiscount: 100,
      minBookingAmount: 100,
      startDate: offsetDateDays(-5),
      expiryDate: offsetDateDays(45),
      usageLimit: 1000,
      usedCount: 42,
      onePerUser: true,
      isActive: true,
    },
    {
      code: 'NEWYEAR15',
      title: 'New Year Smart Commute Pass',
      description: '15% instant savings on all inter-hub morning and evening rides.',
      category: 'newyear',
      discountType: 'percentage',
      discountValue: 15,
      maxDiscount: 75,
      minBookingAmount: 80,
      startDate: offsetDateDays(-2),
      expiryDate: offsetDateDays(60),
      usageLimit: 1500,
      usedCount: 19,
      onePerUser: false,
      isActive: true,
    },
    {
      code: 'WEEKEND50',
      title: 'Weekend Saver Flat ₹50',
      description: 'Flat ₹50 off on Saturday & Sunday shared trips above ₹120.',
      category: 'weekend',
      discountType: 'fixed',
      discountValue: 50,
      maxDiscount: 50,
      minBookingAmount: 120,
      startDate: offsetDateDays(-10),
      expiryDate: offsetDateDays(90),
      usageLimit: 800,
      usedCount: 27,
      onePerUser: false,
      isActive: true,
    },
    {
      code: 'CAMPUS30',
      title: 'Special Student Campus Offer',
      description: '30% off for college commuters heading to university campuses.',
      category: 'student',
      discountType: 'percentage',
      discountValue: 30,
      maxDiscount: 90,
      minBookingAmount: 60,
      startDate: offsetDateDays(-10),
      expiryDate: offsetDateDays(120),
      usageLimit: 2000,
      usedCount: 65,
      onePerUser: false,
      isActive: true,
    },
    {
      code: 'MONSOON40',
      title: 'Monsoon Season Early Bird (Expired)',
      description: 'Previous seasonal promotion — shown to demonstrate expired coupon validation.',
      category: 'seasonal',
      discountType: 'fixed',
      discountValue: 40,
      maxDiscount: 40,
      minBookingAmount: 100,
      startDate: offsetDateDays(-90),
      expiryDate: offsetDateDays(-5),
      usageLimit: 500,
      usedCount: 500,
      onePerUser: true,
      isActive: false,
    },
  ];

  for (const c of coupons) {
    await db.create('coupons', c);
  }

  await db.create('notifications', {
    userId: kavya._id,
    type: 'offer',
    title: 'Welcome Offer Active: WELCOME20',
    message: 'Use code WELCOME20 on your next booking for 20% off (up to ₹80).',
    isRead: false,
    metadata: { couponCode: 'WELCOME20' },
  });

  await db.create('notifications', {
    userId: kavya._id,
    type: 'referral_reward',
    title: '₹50 Referral Credit Added',
    message: 'You received ₹50 ride credits from your referral milestone.',
    isRead: false,
    metadata: { amount: 50 },
  });

  await db.create('notifications', {
    userId: arjun._id,
    type: 'referral_reward',
    title: 'Referral Reward Credited',
    message: 'Kavya Rao completed their first ride! ₹50 has been added to your wallet.',
    isRead: false,
    metadata: { amount: 50 },
  });
}

export async function connectDatabase(): Promise<void> {
  const uri = process.env.MONGODB_URI?.trim() || '';
  const hasValidMongoScheme = /^mongodb(\+srv)?:\/\//i.test(uri);

  if (hasValidMongoScheme) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 4000 });
      useMongoose = true;
      console.log('[DB] Connected to MongoDB via Mongoose');
      await seedInitialData();
      return;
    } catch (err: any) {
      console.warn('[DB] MongoDB unreachable, using persistent local store:', err?.message || err);
    }
  }

  useMongoose = false;
  loadLocalStore();
  await seedInitialData();
  // Backfill seeded demo drivers from pre-Phase 3 local stores so Phase 1/2 routes stay online
  let changed = false;
  for (const d of memoryStore.drivers) {
    if (d.verifiedStatus === 'verified') {
      d.verifiedStatus = 'approved';
      if (d.isOnline === undefined) d.isOnline = true;
      changed = true;
    }
  }
  for (const v of memoryStore.vehicles) {
    if (!v.vehicleType) {
      v.vehicleType = 'cab';
      changed = true;
    }
    if (v.plateNumber === 'KA05MN4821' && (!v.rcNumber || !v.insuranceNumber)) {
      v.rcNumber = v.rcNumber || 'RC-KA05-99104821';
      v.rcDetails = v.rcDetails || 'Valid up to 2036 · Private EV Registration';
      v.insuranceNumber = v.insuranceNumber || 'POL-ACKO-8829104';
      v.insuranceDetails = v.insuranceDetails || 'Comprehensive Zero-Dep · Acko General Insurance';
      v.insuranceExpiry = v.insuranceExpiry || '2027-08-15';
      changed = true;
    }
    if (v.plateNumber === 'KA03AB7390' && (!v.rcNumber || !v.insuranceNumber)) {
      v.rcNumber = v.rcNumber || 'RC-KA03-77417390';
      v.rcDetails = v.rcDetails || 'Valid up to 2035 · Bengaluru East RTO';
      v.insuranceNumber = v.insuranceNumber || 'POL-HDFC-5530192';
      v.insuranceDetails = v.insuranceDetails || 'Comprehensive Cover · HDFC ERGO';
      v.insuranceExpiry = v.insuranceExpiry || '2027-11-20';
      changed = true;
    }
  }
  if (changed) persistLocalStore();
  console.log('[DB] Using persistent local store (.commuteshare-data.json)');
}
