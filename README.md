# CommuteShare – Smart Real-Time Ride Matching

CommuteShare is a full-stack, responsive ride-sharing web application built for urban and college campus commuting. It connects drivers with empty seats to passengers traveling along matching corridors using transparent route-similarity scoring, interactive OpenStreetMap routing, real-time Socket.IO updates, multi-language support, loyalty rewards, and administrative governance.

---

## Key Features Implemented

1. **Smart Ride Matching Engine (`server/matching.ts`)**:
   - Ranks rides transparently out of 100 points: **Route Alignment (50 pts)** via Haversine distance & directional cosine similarity + **Schedule Compatibility (30 pts)** + **Seats & Driver Verification (20 pts)**.
   - Filters by price, seat count, fuel type (EV, Hybrid, Petrol, Diesel), verified-driver status, and sorting modes.
2. **Interactive OpenStreetMap & Leaflet (`src/components/LiveMap.tsx`)**:
   - Click-to-pick Pickup & Destination pins, preset Bengaluru corridor hubs, route polylines, and opt-in real-time GPS sharing via Socket.IO (`navigator.geolocation`) with explicit stop controls.
3. **Multi-Language Instant Switching (`src/i18n/`)**:
   - Full UI translation across **English (`en`)**, **Kannada (`kn`)**, **Hindi (`hi`)**, **Tamil (`ta`)**, and **Telugu (`te`)** with persistent user preference.
4. **Light & Dark Mode (`src/context/ThemeContext.tsx`)**:
   - Instant theme toggle saved across page refreshes and user sessions.
5. **Authentication & Role-Based Access (`server/auth.ts`, `src/components/AuthModal.tsx`)**:
   - Registration for Passengers and Drivers (with vehicle/license capture), `bcryptjs` password hashing, JWT Bearer sessions, forgot/reset password flow, and one-click sample demo sessions.
6. **Offers, Coupons, Referrals & Loyalty Rewards (`server/routes.ts`, `src/components/OffersRewardsPage.tsx`)**:
   - Automatic `WELCOME20` (20% off first eligible ride), festival & student promotions (`DIWALI25`, `NEWYEAR15`, `WEEKEND50`, `CAMPUS30`), unique referral codes awarding **₹50 credits** to both referrer and friend after the first completed ride, and tiered loyalty points (`Bronze`, `Silver`, `Gold`, `Platinum`).
7. **Real-Time Notifications, Ratings & Safety (`src/components/ProfileSafetyPage.tsx`)**:
   - Socket.IO instant notifications for booking requests, confirmations, cancellations, and referral credits.
   - 5-star reviews unlocked strictly after completed trips.
   - Emergency contacts, SOS trip-detail sharing panel, and safety reporting.
8. **Administrator Console (`src/components/AdminDashboard.tsx`)**:
   - First-run admin passcode setup/verification, 8 live platform KPIs, driver license verification, user suspension, reward adjustments, coupon creation/management, and safety report resolution.

---

## Project Folder Structure

```
├── server.ts                  # Express + Socket.IO + Vite server entry (port 3000)
├── server/
│   ├── auth.ts                # JWT verification, password sanitization, role guards
│   ├── db.ts                  # Dual-mode DB engine (MongoDB/Mongoose + local persistent store) + seed data
│   ├── matching.ts            # Transparent Haversine + cosine similarity ride-matching algorithm
│   ├── routes.ts              # All REST API endpoints
│   ├── socket.ts              # Socket.IO real-time notification & GPS location rooms
│   └── models/
│       └── schemas.ts         # 12+ Mongoose schemas with validation & indexes
├── src/
│   ├── App.tsx                # Application router shell & modals
│   ├── index.css              # Tailwind CSS v4 + Leaflet styles + dark custom-variant
│   ├── types.ts               # Shared TypeScript interfaces
│   ├── context/               # AuthContext, ThemeContext, ToastContext
│   ├── i18n/                  # English, Kannada, Hindi, Tamil, Telugu translations
│   ├── lib/                   # API fetch client & corridor hub presets
│   └── components/            # Navbar, Footer, LiveMap, HomePage, FindRidesPage, OfferRidePage,
│                              # DashboardPage, OffersRewardsPage, ProfileSafetyPage, AdminDashboard, AboutContactPage
└── .env.example               # Environment configuration template
```

---

## Local Installation & Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables (optional)**:
   Copy `.env.example` to `.env`:
   - `MONGODB_URI`: Set to your local MongoDB (`mongodb://127.0.0.1:27017/commuteshare`) or MongoDB Atlas URI. If left blank, CommuteShare automatically runs using a persistent local data store (`.commuteshare-data.json`) seeded with demonstration rides and coupons.
   - `ADMIN_PASSCODE`: Optional passcode for Admin Console access (if blank, the first visitor to `/Admin` can initialize the admin passcode directly in the UI).
3. **Run in development**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.
4. **Build for production**:
   ```bash
   npm run build
   npm start
   ```

---

## Faculty Demonstration Guide

1. **Homepage & Quick Search**: Browse the hero, transparent Smart Matching weights, and active rides.
2. **Language & Theme**: Switch between English, ಕನ್ನಡ, हिन्दी, தமிழ், and తెలుగు in the header and toggle Dark/Light mode.
3. **Register or Use Quick Demo**: Click **Sign In** → register a new user (to trigger the `WELCOME20` gift popup and receive a unique referral code) or use **Quick Demo: Passenger** / **Quick Demo: Driver**.
4. **Smart Ride Matching & Map**: Open **Find Rides**, click on the OpenStreetMap to set Pickup & Destination pins, inspect the `0–100` match score breakdown, and book a seat using `WELCOME20` or `DIWALI25`.
5. **Real-Time Driver Approval**: Sign in as Driver in another tab (or switch to Driver Demo), accept the booking request in **Dashboard**, start/complete the ride, and watch reward points & referral credits update.
6. **Admin Governance**: Open **Admin** from the account menu or footer, initialize/enter your admin passcode, verify drivers, create a new festival coupon, and review safety reports.
