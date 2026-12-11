'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  MapPin,
  Calendar,
  Users,
  Wallet,
  SlidersHorizontal,
  User,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { submitCustomHolidayEnquiryAction } from '@/app/actions/enquiries';
import CountryPhoneInput from '@/components/CountryPhoneInput';
import EnquirySuccessModal from '@/components/EnquirySuccessModal';

const STEPS = [
  { id: 1, title: 'Destination', icon: MapPin },
  { id: 2, title: 'Travel Dates', icon: Calendar },
  { id: 3, title: 'Travellers', icon: Users },
  { id: 4, title: 'Budget', icon: Wallet },
  { id: 5, title: 'Preferences', icon: SlidersHorizontal },
  { id: 6, title: 'Contact', icon: User },
  { id: 7, title: 'Review & Submit', icon: CheckCircle2 },
];

const SUGGESTED_INDIA = ['Kerala', 'Kashmir', 'Himachal', 'Rajasthan', 'Goa', 'Andaman', 'Uttarakhand'];
const SUGGESTED_INTL = ['Dubai', 'Bali', 'Thailand', 'Singapore', 'Vietnam', 'Europe', 'Maldives'];
const ACTIVITY_OPTIONS = [
  'Sightseeing',
  'Beach & Relaxation',
  'Adventure & Trekking',
  'Honeymoon & Romance',
  'Pilgrimage & Heritage',
  'Wildlife Safari',
  'Shopping & City Life',
];

const DRAFT_STORAGE_KEY = 'varni_custom_trip_draft_v1';

export default function CustomizedTripBuilder() {
  const [step, setStep] = useState(1);

  // Step 1: Destination
  const [regionScope, setRegionScope] = useState<'INDIA' | 'INTERNATIONAL'>('INDIA');
  const [destinations, setDestinations] = useState('');

  // Step 2: Dates
  const [flexibleDates, setFlexibleDates] = useState(false);
  const [departureDate, setDepartureDate] = useState('');
  const [returnDate, setReturnDate] = useState('');
  const [preferredMonth, setPreferredMonth] = useState('');

  // Step 3: Travellers
  const [adultsCount, setAdultsCount] = useState(2);
  const [childrenCount, setChildrenCount] = useState(0);
  const [childAges, setChildAges] = useState<number[]>([]);
  const [infantsCount, setInfantsCount] = useState(0);

  // Step 4: Budget
  const [budgetBasis, setBudgetBasis] = useState<'TOTAL' | 'PER_PERSON' | 'FLEXIBLE'>('PER_PERSON');
  const [budgetAmount, setBudgetAmount] = useState('');
  const [budgetCurrency, setBudgetCurrency] = useState('INR');

  // Step 5: Preferences
  const [hotelCategory, setHotelCategory] = useState<
    'THREE_STAR' | 'FOUR_STAR' | 'FIVE_STAR' | 'FLEXIBLE'
  >('FOUR_STAR');
  const [mealPlan, setMealPlan] = useState<'CPAI' | 'MAP' | 'APAI' | 'EP'>('CPAI');
  const [transferPreference, setTransferPreference] = useState<
    'PRIVATE' | 'SHARING' | 'RECOMMEND'
  >('PRIVATE');
  const [activities, setActivities] = useState<string[]>(['Sightseeing']);
  const [needFlights, setNeedFlights] = useState(false);
  const [needVisa, setNeedVisa] = useState(false);
  const [needInsurance, setNeedInsurance] = useState(false);
  const [specialRequirements, setSpecialRequirements] = useState('');

  // Step 6: Contact (not persisted to sessionStorage for PII safety)
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneCountryCode, setPhoneCountryCode] = useState('+91');
  const [phoneNumber, setPhoneNumber] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successReference, setSuccessReference] = useState('');

  // Restore non-PII trip preferences draft
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d.destinations) setDestinations(d.destinations);
      if (d.regionScope) setRegionScope(d.regionScope);
      if (typeof d.flexibleDates === 'boolean') setFlexibleDates(d.flexibleDates);
      if (d.departureDate) setDepartureDate(d.departureDate);
      if (d.returnDate) setReturnDate(d.returnDate);
      if (d.preferredMonth) setPreferredMonth(d.preferredMonth);
      if (typeof d.adultsCount === 'number') setAdultsCount(d.adultsCount);
      if (typeof d.childrenCount === 'number') setChildrenCount(d.childrenCount);
      if (typeof d.infantsCount === 'number') setInfantsCount(d.infantsCount);
    } catch {
      // Ignore corrupt storage
    }
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          regionScope,
          destinations,
          flexibleDates,
          departureDate,
          returnDate,
          preferredMonth,
          adultsCount,
          childrenCount,
          infantsCount,
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [
    regionScope,
    destinations,
    flexibleDates,
    departureDate,
    returnDate,
    preferredMonth,
    adultsCount,
    childrenCount,
    infantsCount,
  ]);

  // Sync childAges array length
  useEffect(() => {
    setChildAges((prev) => {
      const next = [...prev];
      while (next.length < childrenCount) next.push(6);
      return next.slice(0, childrenCount);
    });
  }, [childrenCount]);

  const validateCurrentStep = (): string | null => {
    if (step === 1 && destinations.trim().length < 2) {
      return 'Please enter or select at least one destination.';
    }
    if (step === 2 && !flexibleDates) {
      if (!departureDate || !returnDate) {
        return 'Please select both start and return dates, or choose Flexible Dates.';
      }
      if (new Date(returnDate) < new Date(departureDate)) {
        return 'Return date must be on or after start date.';
      }
    }
    if (step === 6) {
      if (fullName.trim().length < 2) return 'Please enter your full name.';
      if (!email.includes('@')) return 'Please enter a valid email address.';
      if (phoneNumber.trim().length < 5) return 'Please enter your mobile number.';
    }
    return null;
  };

  const handleNext = () => {
    const err = validateCurrentStep();
    if (err) {
      setErrorMessage(err);
      return;
    }
    setErrorMessage('');
    setStep((s) => Math.min(7, s + 1));
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setErrorMessage('');
    setSubmitting(true);
    try {
      const res = await submitCustomHolidayEnquiryAction({
        fullName,
        email,
        phoneCountryCode,
        phoneNumber,
        destinations,
        departureDate: flexibleDates ? undefined : departureDate,
        returnDate: flexibleDates ? undefined : returnDate,
        flexibleDates,
        preferredMonth: preferredMonth || undefined,
        adultsCount,
        childrenCount,
        childAges,
        infantsCount,
        mealPlan,
        hotelCategory,
        transferPreference,
        budgetAmount:
          budgetBasis !== 'FLEXIBLE' && Number(budgetAmount) > 0
            ? Number(budgetAmount)
            : null,
        budgetBasis,
        budgetCurrency,
        activities,
        specialRequirements,
        needVisa,
        needFlights,
        needInsurance,
      });

      if (!res.success) {
        setErrorMessage(res.error || 'Could not submit custom trip request.');
        return;
      }

      try {
        sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {}
      setSuccessReference(res.referenceId || 'Submitted');
    } catch {
      setErrorMessage('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActivity = (act: string) => {
    setActivities((prev) =>
      prev.includes(act) ? prev.filter((a) => a !== act) : [...prev, act]
    );
  };

  const addDestinationChip = (chip: string) => {
    const parts = destinations
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.some((p) => p.toLowerCase() === chip.toLowerCase())) {
      setDestinations(parts.length > 0 ? `${parts.join(', ')}, ${chip}` : chip);
    }
  };

  const totalTravellers = adultsCount + childrenCount + infantsCount;

  return (
    <div className="min-h-screen bg-[#FAFBFD] pt-24 sm:pt-28 pb-16">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <nav className="text-xs text-[#64748B] flex items-center gap-2 mb-4">
          <Link href="/" className="hover:text-[#153650]">Home</Link>
          <span>/</span>
          <Link href="/packages" className="hover:text-[#153650]">Packages</Link>
          <span>/</span>
          <span className="font-semibold text-[#153650]">Customized Trip Builder</span>
        </nav>

        <div className="mb-8">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E9B95E]/30 text-[#153650] text-xs font-bold mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            Tailor-Made Holiday Planner
          </span>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[#153650]">
            Build Your Customized Trip
          </h1>
          <p className="mt-2 text-sm text-[#4A5568]">
            Share your requirements in 7 quick steps. Our travel specialists prepare a custom itinerary and quotation for you.
          </p>
        </div>

        {/* Stepper Progress */}
        <div className="mb-6 overflow-x-auto pb-2">
          <div className="flex items-center justify-between min-w-[560px] gap-2">
            {STEPS.map((s) => {
              const Icon = s.icon;
              const active = step === s.id;
              const done = step > s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => s.id < step && setStep(s.id)}
                  disabled={s.id > step}
                  className={`flex-1 flex flex-col items-center gap-1.5 p-2 rounded-xl border text-center transition-colors ${
                    active
                      ? 'bg-[#153650] text-white border-[#153650]'
                      : done
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 cursor-pointer'
                      : 'bg-white text-[#94A3B8] border-[#E5E8ED]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-[10px] font-bold whitespace-nowrap">
                    {s.id}. {s.title}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Step Card */}
        <div className="bg-white rounded-3xl border border-[#E5E8ED] p-6 sm:p-8 shadow-sm">
          {/* Step 1: Destination */}
          {step === 1 && (
            <div className="space-y-5">
              <h2 className="text-lg font-extrabold text-[#153650]">
                1. Where would you like to travel?
              </h2>
              <div className="flex gap-3">
                {(['INDIA', 'INTERNATIONAL'] as const).map((scope) => (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => setRegionScope(scope)}
                    className={`px-5 py-2.5 rounded-xl text-xs font-bold border ${
                      regionScope === scope
                        ? 'bg-[#153650] text-white border-[#153650]'
                        : 'bg-white text-[#4A5568] border-[#CBD5E1]'
                    }`}
                  >
                    {scope === 'INDIA' ? 'India (Domestic)' : 'International'}
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-xs font-bold text-[#153650] mb-1.5">
                  Destinations / Cities / Regions *
                </label>
                <input
                  type="text"
                  value={destinations}
                  onChange={(e) => setDestinations(e.target.value)}
                  placeholder="e.g. Munnar, Alleppey, Kovalam or Dubai & Abu Dhabi"
                  className="w-full px-4 py-3 text-sm rounded-xl border border-[#CBD5E1]"
                />
              </div>
              <div>
                <div className="text-[11px] font-bold text-[#64748B] mb-2">
                  Quick Add Popular {regionScope === 'INDIA' ? 'India' : 'International'} Destinations:
                </div>
                <div className="flex flex-wrap gap-2">
                  {(regionScope === 'INDIA' ? SUGGESTED_INDIA : SUGGESTED_INTL).map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => addDestinationChip(chip)}
                      className="px-3 py-1.5 rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] text-xs font-semibold text-[#153650]"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Travel Dates */}
          {step === 2 && (
            <div className="space-y-5">
              <h2 className="text-lg font-extrabold text-[#153650]">
                2. When are you planning to travel?
              </h2>
              <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#153650] cursor-pointer">
                <input
                  type="checkbox"
                  checked={flexibleDates}
                  onChange={(e) => setFlexibleDates(e.target.checked)}
                  className="w-4 h-4 accent-[#153650]"
                />
                My travel dates are flexible
              </label>

              {!flexibleDates ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#153650] mb-1.5">
                      Start Date *
                    </label>
                    <input
                      type="date"
                      value={departureDate}
                      onChange={(e) => setDepartureDate(e.target.value)}
                      className="w-full px-4 py-3 text-sm rounded-xl border border-[#CBD5E1]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#153650] mb-1.5">
                      Return Date *
                    </label>
                    <input
                      type="date"
                      value={returnDate}
                      onChange={(e) => setReturnDate(e.target.value)}
                      className="w-full px-4 py-3 text-sm rounded-xl border border-[#CBD5E1]"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1.5">
                    Preferred Travel Month / Window
                  </label>
                  <input
                    type="text"
                    value={preferredMonth}
                    onChange={(e) => setPreferredMonth(e.target.value)}
                    placeholder="e.g. January 2027 (approx 6–7 days)"
                    className="w-full px-4 py-3 text-sm rounded-xl border border-[#CBD5E1]"
                  />
                </div>
              )}
            </div>
          )}

          {/* Step 3: Travellers */}
          {step === 3 && (
            <div className="space-y-5">
              <h2 className="text-lg font-extrabold text-[#153650]">
                3. Who is travelling? ({totalTravellers} total)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1.5">
                    Adults (12+ yrs)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={adultsCount}
                    onChange={(e) => setAdultsCount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full px-4 py-3 text-sm rounded-xl border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1.5">
                    Children (2–11 yrs)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={childrenCount}
                    onChange={(e) => setChildrenCount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-4 py-3 text-sm rounded-xl border border-[#CBD5E1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1.5">
                    Infants (Under 2 yrs)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={infantsCount}
                    onChange={(e) => setInfantsCount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-4 py-3 text-sm rounded-xl border border-[#CBD5E1]"
                  />
                </div>
              </div>

              {childrenCount > 0 && (
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-2">
                    Children Ages (helps with hotel bed & sightseeing rates)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {childAges.map((age, idx) => (
                      <div key={idx}>
                        <span className="text-[11px] text-[#64748B]">Child {idx + 1} Age</span>
                        <input
                          type="number"
                          min={2}
                          max={17}
                          value={age}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(17, Number(e.target.value) || 0));
                            setChildAges((prev) => prev.map((a, i) => (i === idx ? val : a)));
                          }}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-[#CBD5E1]"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 4: Budget */}
          {step === 4 && (
            <div className="space-y-5">
              <h2 className="text-lg font-extrabold text-[#153650]">
                4. Approximate Budget
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  { id: 'PER_PERSON', label: 'Per Person Budget' },
                  { id: 'TOTAL', label: 'Total Trip Budget' },
                  { id: 'FLEXIBLE', label: 'Flexible / Suggest Best' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBudgetBasis(opt.id as any)}
                    className={`p-3 rounded-xl border text-xs font-bold ${
                      budgetBasis === opt.id
                        ? 'bg-[#153650] text-white border-[#153650]'
                        : 'bg-white text-[#4A5568] border-[#CBD5E1]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {budgetBasis !== 'FLEXIBLE' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#153650] mb-1.5">
                      Currency
                    </label>
                    <select
                      value={budgetCurrency}
                      onChange={(e) => setBudgetCurrency(e.target.value)}
                      className="w-full px-4 py-3 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                    >
                      <option value="INR">INR (₹)</option>
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="AED">AED</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[#153650] mb-1.5">
                      Estimated Amount ({budgetBasis === 'PER_PERSON' ? 'per person' : 'total'})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={budgetAmount}
                      onChange={(e) => setBudgetAmount(e.target.value)}
                      placeholder="e.g. 45000"
                      className="w-full px-4 py-3 text-sm rounded-xl border border-[#CBD5E1]"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 5: Preferences */}
          {step === 5 && (
            <div className="space-y-5">
              <h2 className="text-lg font-extrabold text-[#153650]">
                5. Stay, Meals & Experience Preferences
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1.5">
                    Hotel Category
                  </label>
                  <select
                    value={hotelCategory}
                    onChange={(e) => setHotelCategory(e.target.value as any)}
                    className="w-full px-3 py-2.5 text-xs font-semibold rounded-xl border border-[#CBD5E1] bg-white"
                  >
                    <option value="THREE_STAR">3 Star</option>
                    <option value="FOUR_STAR">4 Star</option>
                    <option value="FIVE_STAR">5 Star / Luxury</option>
                    <option value="FLEXIBLE">Flexible</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1.5">
                    Meal Plan
                  </label>
                  <select
                    value={mealPlan}
                    onChange={(e) => setMealPlan(e.target.value as any)}
                    className="w-full px-3 py-2.5 text-xs font-semibold rounded-xl border border-[#CBD5E1] bg-white"
                  >
                    <option value="CPAI">CPAI (Breakfast)</option>
                    <option value="MAP">MAP (Breakfast + Dinner)</option>
                    <option value="APAI">APAI (All Meals)</option>
                    <option value="EP">EP (Room Only)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#153650] mb-1.5">
                    Transport Preference
                  </label>
                  <select
                    value={transferPreference}
                    onChange={(e) => setTransferPreference(e.target.value as any)}
                    className="w-full px-3 py-2.5 text-xs font-semibold rounded-xl border border-[#CBD5E1] bg-white"
                  >
                    <option value="PRIVATE">Private Vehicle</option>
                    <option value="SHARING">Sharing / Coach</option>
                    <option value="RECOMMEND">Recommend Best</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#153650] mb-2">
                  Interests & Activities
                </label>
                <div className="flex flex-wrap gap-2">
                  {ACTIVITY_OPTIONS.map((act) => {
                    const selected = activities.includes(act);
                    return (
                      <button
                        key={act}
                        type="button"
                        onClick={() => toggleActivity(act)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                          selected
                            ? 'bg-[#153650] text-white border-[#153650]'
                            : 'bg-white text-[#4A5568] border-[#CBD5E1]'
                        }`}
                      >
                        {act}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#153650]">
                  <input
                    type="checkbox"
                    checked={needFlights}
                    onChange={(e) => setNeedFlights(e.target.checked)}
                    className="w-4 h-4 accent-[#153650]"
                  />
                  Include Flights
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#153650]">
                  <input
                    type="checkbox"
                    checked={needVisa}
                    onChange={(e) => setNeedVisa(e.target.checked)}
                    className="w-4 h-4 accent-[#153650]"
                  />
                  Include Visa Assistance
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#153650]">
                  <input
                    type="checkbox"
                    checked={needInsurance}
                    onChange={(e) => setNeedInsurance(e.target.checked)}
                    className="w-4 h-4 accent-[#153650]"
                  />
                  Include Travel Insurance
                </label>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#153650] mb-1.5">
                  Special Requests (Food, Mobility, Occasion)
                </label>
                <textarea
                  rows={3}
                  value={specialRequirements}
                  onChange={(e) => setSpecialRequirements(e.target.value)}
                  placeholder="e.g. Pure Veg / Jain food, Anniversary room decor, ground-floor rooms..."
                  className="w-full px-4 py-3 text-sm rounded-xl border border-[#CBD5E1]"
                />
              </div>
            </div>
          )}

          {/* Step 6: Contact Information */}
          {step === 6 && (
            <div className="space-y-4">
              <h2 className="text-lg font-extrabold text-[#153650]">
                6. Your Contact Information
              </h2>
              <div>
                <label className="block text-xs font-bold text-[#153650] mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full px-4 py-3 text-sm rounded-xl border border-[#CBD5E1]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#153650] mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-4 py-3 text-sm rounded-xl border border-[#CBD5E1]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#153650] mb-1">
                  Mobile Number *
                </label>
                <CountryPhoneInput
                  countryCode={phoneCountryCode}
                  phoneNumber={phoneNumber}
                  onCountryCodeChange={setPhoneCountryCode}
                  onPhoneNumberChange={setPhoneNumber}
                />
              </div>
            </div>
          )}

          {/* Step 7: Review & Submit */}
          {step === 7 && (
            <div className="space-y-4">
              <h2 className="text-lg font-extrabold text-[#153650]">
                7. Review Your Customized Trip Request
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#FAFBFD] p-4 rounded-2xl border border-[#E5E8ED]">
                <div><span className="font-bold text-[#64748B]">Destinations:</span> <span className="font-semibold text-[#153650]">{destinations}</span></div>
                <div><span className="font-bold text-[#64748B]">Dates:</span> <span className="font-semibold text-[#153650]">{flexibleDates ? `Flexible (${preferredMonth || 'Any month'})` : `${departureDate} to ${returnDate}`}</span></div>
                <div><span className="font-bold text-[#64748B]">Travellers:</span> <span className="font-semibold text-[#153650]">{adultsCount} Adults, {childrenCount} Children, {infantsCount} Infants</span></div>
                <div><span className="font-bold text-[#64748B]">Budget:</span> <span className="font-semibold text-[#153650]">{budgetBasis === 'FLEXIBLE' ? 'Flexible' : `${budgetCurrency} ${budgetAmount || 'Not specified'} (${budgetBasis})`}</span></div>
                <div><span className="font-bold text-[#64748B]">Stay & Meals:</span> <span className="font-semibold text-[#153650]">{hotelCategory.replace('_', ' ')} • {mealPlan}</span></div>
                <div><span className="font-bold text-[#64748B]">Transport:</span> <span className="font-semibold text-[#153650]">{transferPreference}</span></div>
                <div><span className="font-bold text-[#64748B]">Contact:</span> <span className="font-semibold text-[#153650]">{fullName} ({phoneCountryCode} {phoneNumber})</span></div>
                <div><span className="font-bold text-[#64748B]">Email:</span> <span className="font-semibold text-[#153650]">{email}</span></div>
              </div>
            </div>
          )}

          {errorMessage && (
            <div className="mt-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {errorMessage}
            </div>
          )}

          {/* Footer Navigation */}
          <div className="mt-8 pt-5 border-t border-[#E5E8ED] flex items-center justify-between">
            <button
              type="button"
              disabled={step === 1 || submitting}
              onClick={() => {
                setErrorMessage('');
                setStep((s) => Math.max(1, s - 1));
              }}
              className="px-4 py-2.5 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#153650] disabled:opacity-40 inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>

            {step < 7 ? (
              <button
                type="button"
                onClick={handleNext}
                className="px-6 py-2.5 rounded-xl bg-[#153650] text-white text-xs font-extrabold hover:bg-[#24689B] inline-flex items-center gap-1.5"
              >
                <span>Continue</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="px-6 py-3 rounded-xl bg-[#153650] text-white text-xs font-extrabold hover:bg-[#24689B] disabled:opacity-60"
              >
                {submitting ? 'Submitting Request...' : 'Submit Custom Trip Request'}
              </button>
            )}
          </div>
        </div>
      </div>

      <EnquirySuccessModal
        isOpen={!!successReference}
        onClose={() => setSuccessReference('')}
        referenceId={successReference}
        serviceType="Custom Holiday"
      />
    </div>
  );
}
