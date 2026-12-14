import React, { useEffect, useState } from 'react';
import { Award, Check, Copy, Gift, Tag, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import { CouponOffer } from '../types';

export function OffersPage({ onUseOffer }: { onUseOffer: () => void }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [offers, setOffers] = useState<CouponOffer[]>([]);
  const [filter, setFilter] = useState<string>('all');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ offers: CouponOffer[] }>('/api/offers')
      .then((res) => setOffers(res.offers || []))
      .catch(() => {});
  }, []);

  const filtered = offers.filter((o) => {
    if (filter === 'all') return true;
    if (filter === 'active') return o.computedStatus === 'active';
    if (filter === 'expired') return o.computedStatus === 'expired' || o.computedStatus === 'inactive';
    return o.category === filter;
  });

  const copyCode = (code: string) => {
    navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    showToast(`Copied coupon ${code}`, 'success');
    setTimeout(() => setCopiedCode(null), 2000);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t('offers.title')}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('offers.subtitle')}</p>
      </div>

      {/* Welcome Offer Highlight */}
      <div className="p-5 rounded-2xl border border-teal-200 dark:border-teal-800 bg-teal-50/60 dark:bg-teal-950/30 flex flex-wrap items-center justify-between gap-4 mb-6">
        <div className="flex items-start gap-3">
          <Gift className="w-6 h-6 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{t('offers.welcomeBanner')}</p>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Valid once per new commuter · Automatic eligibility check at checkout
            </p>
          </div>
        </div>
        <button
          onClick={onUseOffer}
          className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
        >
          Book with WELCOME20
        </button>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-fit mb-6">
        {[
          ['all', 'All Offers'],
          ['active', 'Active'],
          ['diwali', 'Diwali'],
          ['newyear', 'New Year'],
          ['weekend', 'Weekend'],
          ['student', 'Student'],
          ['expired', 'Expired'],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              filter === id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map((offer) => {
          const isExpired = offer.computedStatus === 'expired' || offer.computedStatus === 'inactive';
          return (
            <div
              key={offer._id}
              className={`p-5 rounded-2xl border bg-white dark:bg-slate-900 flex flex-col justify-between gap-4 ${
                isExpired
                  ? 'border-slate-200 dark:border-slate-800 opacity-75'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span className="capitalize font-medium">{offer.category}</span>
                  <span
                    className={`font-semibold ${
                      isExpired
                        ? 'text-rose-600 dark:text-rose-400'
                        : offer.alreadyRedeemed
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-teal-700 dark:text-teal-400'
                    }`}
                  >
                    {isExpired
                      ? t('offers.statusExpired')
                      : offer.alreadyRedeemed
                        ? t('offers.statusRedeemed')
                        : t('offers.statusActive')}
                  </span>
                </div>

                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-2">{offer.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">{offer.description}</p>

                <div className="mt-3 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 space-y-1">
                  <div>
                    Discount:{' '}
                    <strong className="text-slate-900 dark:text-slate-200">
                      {offer.discountType === 'percentage' ? `${offer.discountValue}%` : `₹${offer.discountValue}`}
                    </strong>{' '}
                    · {t('offers.maxCap')}: ₹{offer.maxDiscount}
                  </div>
                  <div>
                    {t('offers.minSpend')}: ₹{offer.minBookingAmount} · {t('offers.expires')}: {offer.expiryDate}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 font-mono font-bold text-sm text-slate-900 dark:text-white">
                  <Tag className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  {offer.code}
                </div>
                <button
                  disabled={isExpired}
                  onClick={() => copyCode(offer.code)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {copiedCode === offer.code ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCode === offer.code ? t('offers.copied') : t('offers.copyCode')}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function RewardsPage({ onRequireAuth }: { onRequireAuth: () => void }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [referralData, setReferralData] = useState<{
    referralCode: string;
    walletCredits: number;
    totalEarned: number;
    history: any[];
  } | null>(null);

  const [rewardData, setRewardData] = useState<{
    points: number;
    tier: string;
    conversionRate: string;
    tiers: { name: string; minPoints: number; perks: string }[];
    history: any[];
  } | null>(null);

  useEffect(() => {
    if (!user) return;
    Promise.all([apiRequest('/api/referrals'), apiRequest('/api/rewards')])
      .then(([refRes, rewRes]) => {
        setReferralData(refRes);
        setRewardData(rewRes);
      })
      .catch(() => {});
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <Award className="w-10 h-10 text-teal-600 dark:text-teal-400 mx-auto mb-3" />
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('rewards.title')}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{t('rewards.subtitle')}</p>
          <button
            onClick={onRequireAuth}
            className="mt-6 px-6 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer"
          >
            {t('nav.login')}
          </button>
        </div>
      </div>
    );
  }

  const copyReferral = () => {
    const code = referralData?.referralCode || user.referralCode;
    const text = `Join CommuteShare with my referral code ${code} and get ₹50 ride credits after your first completed ride!`;
    navigator.clipboard?.writeText(text);
    showToast(`Copied invite with code ${code}`, 'success');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t('rewards.title')}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{t('rewards.subtitle')}</p>
      </div>

      {/* Top Grid: Referral Program + Loyalty Balance */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-xs font-semibold">
            <Users className="w-4 h-4" /> REFERRAL PROGRAM
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{t('rewards.referralTitle')}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t('rewards.referralDesc')}</p>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{t('rewards.yourCode')}</div>
              <div className="text-xl font-bold font-mono text-slate-900 dark:text-white">
                {referralData?.referralCode || user.referralCode}
              </div>
            </div>
            <button
              onClick={copyReferral}
              className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" /> {t('rewards.copyInvite')}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 font-mono tabular-nums">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{t('rewards.earnedCredits')}</div>
              <div className="text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                ₹{referralData?.walletCredits ?? user.walletCredits}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Total Referral Bonus</div>
              <div className="text-xl font-bold text-teal-700 dark:text-teal-400 mt-0.5">
                ₹{referralData?.totalEarned ?? 0}
              </div>
            </div>
          </div>
        </div>

        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 text-xs font-semibold">
            <Award className="w-4 h-4" /> LOYALTY TIERS
          </div>
          <div className="flex items-end justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{t('rewards.pointsBalance')}</div>
              <div className="text-3xl font-extrabold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {rewardData?.points ?? user.rewardPoints} pts
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-500 dark:text-slate-400">{t('rewards.currentTier')}</div>
              <div className="text-lg font-bold text-teal-700 dark:text-teal-400">
                {rewardData?.tier ?? user.rewardTier}
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('rewards.conversion')}</p>

          <div className="grid sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            {(rewardData?.tiers || []).map((tier) => {
              const unlocked = (rewardData?.points ?? user.rewardPoints) >= tier.minPoints;
              return (
                <div
                  key={tier.name}
                  className={`p-3 rounded-xl border text-xs ${
                    unlocked
                      ? 'border-teal-300 dark:border-teal-800 bg-teal-50/40 dark:bg-teal-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold text-slate-900 dark:text-white">
                    <span>{tier.name}</span>
                    <span className="font-mono text-[11px]">{tier.minPoints}+ pts</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 mt-1">{tier.perks}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Histories */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">{t('rewards.referralHistory')}</h3>
          {!referralData || referralData.history.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No referrals yet. Share code <span className="font-mono font-semibold">{user.referralCode}</span> with friends!
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {referralData.history.map((r) => (
                <div key={r._id} className="py-3 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{r.referredUserName}</div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {new Date(r.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="font-bold text-slate-900 dark:text-white">₹{r.rewardAmount}</div>
                    <div className={r.status === 'credited' ? 'text-teal-600' : 'text-amber-600'}>{r.status}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-4">{t('rewards.pointsHistory')}</h3>
          {!rewardData || rewardData.history.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">Complete rides to earn reward points.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {rewardData.history.map((item) => (
                <div key={item._id} className="py-3 flex items-center justify-between text-xs gap-3">
                  <div>
                    <div className="font-medium text-slate-900 dark:text-white">{item.description}</div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <span
                    className={`font-mono font-bold tabular-nums shrink-0 ${
                      item.type === 'earn' ? 'text-teal-700 dark:text-teal-400' : 'text-amber-600'
                    }`}
                  >
                    {item.type === 'earn' ? '+' : '-'}
                    {item.points} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
