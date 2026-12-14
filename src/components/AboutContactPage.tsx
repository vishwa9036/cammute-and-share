import React, { useState } from 'react';
import { CheckCircle2, Leaf, Mail, MapPin, Phone, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';

export function AboutPage({ onNavigateContact }: { onNavigateContact: () => void }) {
  const { t } = useTranslation();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-12">
      <div className="grid lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {t('about.title')}
          </h1>
          <p className="mt-4 text-base text-slate-600 dark:text-slate-300 leading-relaxed">{t('about.subtitle')}</p>

          <div className="mt-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{t('about.objectivesTitle')}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                Reduce single-occupancy vehicle congestion around university campuses and tech parks by pairing empty commuter seats through transparent route-matching algorithms and real-time OpenStreetMap coordination.
              </p>
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{t('about.benefitsTitle')}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                Drivers recover daily fuel and charging expenses while passengers access reliable door-to-corridor seating up to 65% cheaper than solo ride-hailing.
              </p>
            </div>
          </div>

          <div className="mt-6">
            <button
              onClick={onNavigateContact}
              className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
            >
              {t('nav.contact')}
            </button>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="h-72 lg:h-full min-h-[280px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900">
            <img
              src="/src/assets/images/about_sustainable_city_1797252127960.jpg"
              alt="Sustainable urban mobility hub with EV carpools and bike lanes"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-6 pt-4 border-t border-slate-200 dark:border-slate-800">
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <Leaf className="w-6 h-6 text-teal-600 dark:text-teal-400 mb-3" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">{t('about.envTitle')}</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            Sharing a 15 km commute across 3 passengers displaces ~2.6 kg of tailpipe CO₂ emissions per trip.
          </p>
        </div>
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <Users className="w-6 h-6 text-teal-600 dark:text-teal-400 mb-3" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Multi-Language Accessibility</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            Instant full-interface translation across English, Kannada, Hindi, Tamil, and Telugu with saved preferences.
          </p>
        </div>
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <MapPin className="w-6 h-6 text-teal-600 dark:text-teal-400 mb-3" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Real-Time Socket.IO & Maps</h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            Live booking notifications, driver verification, and opt-in GPS sharing powered by OpenStreetMap and Leaflet.
          </p>
        </div>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [type, setType] = useState<'support' | 'feedback' | 'partnership'>('support');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, subject, type, message }),
      });
      setSent(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      showToast(t('contact.sentSuccess'), 'success');
    } catch (err: any) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">{t('contact.title')}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('contact.subtitle')}</p>
      </div>

      <div className="grid md:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleSubmit}
          className="md:col-span-7 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4"
        >
          {sent && (
            <div className="p-3.5 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs text-teal-800 dark:text-teal-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {t('contact.sentSuccess')}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('contact.name')}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('contact.email')}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('contact.subject')}
              </label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t('contact.type')}
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as any)}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="support">Technical Support</option>
                <option value="feedback">Platform Feedback</option>
                <option value="partnership">Campus Partnership</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t('contact.message')}
            </label>
            <textarea
              rows={4}
              required
              minLength={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <button
            type="submit"
            className="px-6 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
          >
            {t('contact.sendBtn')}
          </button>
        </form>

        <div className="md:col-span-5 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5 text-sm">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Support Desk</h2>
          <div className="flex items-start gap-3 text-slate-600 dark:text-slate-300">
            <Mail className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-1" />
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">Email</div>
              <div className="text-xs">support@commuteshare.campus</div>
            </div>
          </div>
          <div className="flex items-start gap-3 text-slate-600 dark:text-slate-300">
            <Phone className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-1" />
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">Campus Helpline</div>
              <div className="text-xs font-mono">+91 80 4123 9000 (Mon–Sat, 8am–8pm)</div>
            </div>
          </div>
          <div className="flex items-start gap-3 text-slate-600 dark:text-slate-300">
            <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0 mt-1" />
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">Project Hub</div>
              <div className="text-xs">Innovation Mobility Lab, Bengaluru Campus Corridor</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function HelpPage({
  onNavigateContact,
  onNavigateFindRides,
}: {
  onNavigateContact: () => void;
  onNavigateFindRides: () => void;
}) {
  const faqs = [
    {
      q: 'How do Bike, Auto, and Cab fare estimates work?',
      a: 'Fares displayed on the homepage are route distance estimates. When you search for a ride, exact per-seat prices published by verified drivers are shown before you send a booking request.',
    },
    {
      q: 'Why is arrival or trip duration only shown for some corridors?',
      a: 'We never show fabricated countdowns. Estimated trip time and departure schedules appear only when real scheduled rides match your selected corridor.',
    },
    {
      q: 'How do I book or cancel a ride?',
      a: 'Enter your pickup and destination, select Bike, Auto, or Cab, and click "Book Your Ride" to view matching drivers. You can manage or cancel pending/confirmed bookings anytime from My Bookings.',
    },
    {
      q: 'How do I report a safety issue or access SOS?',
      a: 'Open Profile & Safety Center to save an emergency contact, prepare a live trip summary, or submit a safety report directly to platform moderators.',
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div>
        <span className="inline-block px-2.5 py-1 rounded-md bg-[#F9C935] text-neutral-950 text-xs font-bold mb-3">
          Help & Support
        </span>
        <h1 className="text-3xl font-extrabold tracking-tight text-neutral-950 dark:text-white">
          Frequently Asked Questions
        </h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1.5">
          Everything you need to know about fare estimates, booking requests, live maps, and trip safety.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        {faqs.map((item) => (
          <div
            key={item.q}
            className="p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
          >
            <h2 className="text-sm font-bold text-neutral-950 dark:text-white">{item.q}</h2>
            <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-2 leading-relaxed">{item.a}</p>
          </div>
        ))}
      </div>

      <div className="p-6 rounded-2xl border-2 border-neutral-950 dark:border-neutral-800 bg-neutral-950 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold">Still need help with a trip?</h3>
          <p className="text-xs text-neutral-300 mt-1">
            Contact our support desk or browse available corridor rides directly.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onNavigateFindRides}
            className="px-4 py-2.5 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-white text-xs font-bold cursor-pointer"
          >
            Find Rides
          </button>
          <button
            type="button"
            onClick={onNavigateContact}
            className="px-4 py-2.5 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs font-bold cursor-pointer"
          >
            Contact Support
          </button>
        </div>
      </div>
    </div>
  );
}

export function TermsPage({ onNavigateHome }: { onNavigateHome: () => void }) {
  const sections = [
    {
      title: '1. Platform Role & Ride Matching',
      body: 'CommuteShare connects passengers and drivers along shared city and campus corridors. Drivers publish seat availability, departure times, and per-seat pricing; passengers submit booking requests subject to driver confirmation.',
    },
    {
      title: '2. Fare Estimates & Final Pricing',
      body: 'Vehicle mode cards (Bike, Auto, Cab) display approximate fare estimates for convenience. Final payable fares are determined by the selected ride listing, seat count, and any valid coupons or reward credits applied at checkout.',
    },
    {
      title: '3. Safety, Conduct & Verification',
      body: 'Users must provide accurate account details and follow local traffic and helmet/seatbelt laws. Drivers undergo license review, and safety reports may result in account suspension.',
    },
    {
      title: '4. Cancellations & Real-Time Location',
      body: 'Passengers and drivers should cancel ahead of departure if plans change. Live GPS sharing during active trips is opt-in and used strictly for trip coordination and safety.',
    },
  ];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div>
        <span className="inline-block px-2.5 py-1 rounded-md bg-neutral-950 dark:bg-[#F9C935] text-white dark:text-neutral-950 text-xs font-bold mb-3">
          Terms of Service
        </span>
        <h1 className="text-3xl font-extrabold tracking-tight text-neutral-950 dark:text-white">
          CommuteShare Terms & Guidelines
        </h1>
        <p className="text-sm text-neutral-600 dark:text-neutral-400 mt-1.5">
          Clear guidelines for riders, drivers, fare estimates, and community safety.
        </p>
      </div>

      <div className="space-y-4">
        {sections.map((sec) => (
          <div
            key={sec.title}
            className="p-5 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
          >
            <h2 className="text-base font-bold text-neutral-950 dark:text-white">{sec.title}</h2>
            <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-2 leading-relaxed">{sec.body}</p>
          </div>
        ))}
      </div>

      <div>
        <button
          type="button"
          onClick={onNavigateHome}
          className="px-5 py-2.5 rounded-xl bg-[#F9C935] hover:bg-[#eab308] text-neutral-950 text-xs sm:text-sm font-bold cursor-pointer"
        >
          Back to Homepage
        </button>
      </div>
    </div>
  );
}
