'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Search,
  MapPin,
  Users,
  UserCheck,
  SlidersHorizontal,
  ArrowRight,
  ShieldCheck,
  Clock,
  Award,
  Headphones,
  ChevronDown,
  Phone,
  MessageSquare,
  Globe,
  Compass,
  Sparkles,
} from 'lucide-react';
import { COMPANY_CONTACT } from '@/lib/config/contact';
import type {
  DestinationItem,
  PackageCardItem,
} from '@/lib/packages/public-catalogue';
import PackageCard from './PackageCard';
import BaliHeroShowcase from './BaliHeroShowcase';
import PackageEnquiryModal, { PackageModalInfo } from '@/components/PackageEnquiryModal';

interface PackagesHomepageProps {
  allCards: PackageCardItem[];
  indiaPackages: PackageCardItem[];
  internationalPackages: PackageCardItem[];
  featuredGroupTours: PackageCardItem[];
  personalExperiences: PackageCardItem[];
  trendingPackages: PackageCardItem[];
  popularDestinations: DestinationItem[];
  counts: {
    total: number;
    india: number;
    international: number;
    group: number;
    personal: number;
  };
}

const GENERAL_FAQS = [
  {
    q: 'What is the difference between Group Tours, Personal Tours, and Customized Tours?',
    a: 'Group Tours operate on fixed departure dates with curated group itineraries and sharing occupancy options. Personal Tours are private holidays tailored for couples, families, or friends with flexible travel dates. Customized Tours let you build your own trip from scratch with your preferred pace, hotels, and activities.',
  },
  {
    q: 'Can Varni Holidays arrange flights, visas, and travel insurance with my package?',
    a: 'Yes. Every package enquiry can include flight ticketing, tourist visa assistance, and comprehensive travel insurance handled directly by our Anand HQ specialists.',
  },
  {
    q: 'How do I receive a quotation for a package?',
    a: 'Click Quick Quote on any package card or select your departure date and occupancy on the package detail page. Your enquiry goes directly to our travel specialists, who send a detailed quotation via email and WhatsApp.',
  },
  {
    q: 'Are departure cities flexible for Group and Personal tours?',
    a: 'Group Tours list specific departure cities and dates, while Personal and Customized Tours can be arranged from Ahmedabad, Vadodara, Surat, Mumbai, Delhi, or any major airport.',
  },
];

export default function PackagesHomepage({
  allCards,
  indiaPackages,
  internationalPackages,
  featuredGroupTours,
  personalExperiences,
  trendingPackages,
  popularDestinations,
  counts,
}: PackagesHomepageProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPkg, setSelectedPkg] = useState<PackageModalInfo | null>(null);

  const searchSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const matchedPkgs = allCards
      .filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.destination.toLowerCase().includes(q) ||
          p.country.toLowerCase().includes(q) ||
          p.region.toLowerCase().includes(q)
      )
      .slice(0, 5);
    return matchedPkgs;
  }, [allCards, searchQuery]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      router.push('/packages/group');
      return;
    }
    router.push(`/packages/group?search=${encodeURIComponent(q)}`);
  };

  const handleQuickEnquire = (pkg: PackageCardItem) => {
    setSelectedPkg({
      slug: pkg.slug,
      title: pkg.title,
      route: pkg.destination,
      duration: `${pkg.durationNights}N/${pkg.durationDays}D`,
      price: pkg.startingPrice ? `₹${pkg.startingPrice.toLocaleString('en-IN')}` : 'Price on Request',
      image: pkg.heroImageUrl,
    });
    setModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#FAFBFD] text-[#153650]">
      {/* 1. Hero & Destination Search */}
      <section className="relative pt-28 pb-16 sm:pt-32 sm:pb-20 overflow-hidden bg-[#153650] text-white">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-30"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1800&q=80')",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#153650]/85 via-[#153650]/80 to-[#0F2438]" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-6 min-w-0">
              <div className="max-w-3xl">
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-xs font-semibold text-[#E9B95E] mb-5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Varni Holidays — Curated Travel Experiences
                </span>
                <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
                  Discover Your Next Journey.
                </h1>
                <p className="mt-4 text-base sm:text-lg text-white/85 leading-relaxed max-w-2xl">
                  Exceptional holidays, thoughtfully planned around you. Choose fixed-departure Group Tours, private Personal Holidays, or a 100% Customized itinerary.
                </p>
              </div>

              {/* Search Bar */}
              <div className="mt-8 max-w-3xl relative">
                <form
                  onSubmit={handleSearchSubmit}
                  className="flex flex-col sm:flex-row gap-2 bg-white p-2 rounded-2xl shadow-2xl"
                >
                  <div className="relative flex-1 flex items-center">
                    <Search className="w-5 h-5 text-[#64748B] ml-3 shrink-0" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onFocus={() => setSearchFocused(true)}
                      onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                      placeholder="Search destination, package, country, or region..."
                      className="w-full px-3 py-3 text-sm text-[#153650] placeholder:text-[#94A3B8] focus:outline-none bg-transparent"
                      aria-label="Search holiday packages"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-6 py-3 rounded-xl bg-[#153650] text-white text-sm font-bold hover:bg-[#24689B] transition-colors shrink-0 inline-flex items-center justify-center gap-2"
                  >
                    <span>Explore Packages</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                {/* Live Search Suggestions */}
                {searchFocused && searchSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-[#E5E8ED] overflow-hidden z-30">
                    {searchSuggestions.map((item) => {
                      const href =
                        item.tourType === 'GROUP'
                          ? `/packages/group/${item.slug}`
                          : `/packages/personal/${item.slug}`;
                      return (
                        <Link
                          key={item.id}
                          href={href}
                          className="flex items-center justify-between px-4 py-3 hover:bg-[#F8FAFC] border-b border-[#F1F5F9] last:border-b-0"
                        >
                          <div>
                            <div className="text-sm font-bold text-[#153650]">{item.title}</div>
                            <div className="text-xs text-[#64748B]">
                              {item.destination} • {item.durationNights}N/{item.durationDays}D
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-[#24689B]">
                            {item.tourType === 'GROUP' ? 'Group' : 'Personal'} →
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* India / International / Experience Discovery Pills */}
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href="/packages/group"
                  className="px-4 py-2 rounded-full bg-[#E9B95E] text-[#153650] text-xs font-bold hover:bg-[#f2c874] transition-colors inline-flex items-center gap-1.5"
                >
                  <Users className="w-3.5 h-3.5" />
                  Group Tours
                </Link>
                <Link
                  href="/packages/personal"
                  className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold border border-white/20 transition-colors inline-flex items-center gap-1.5"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Personal Tours
                </Link>
                <Link
                  href="/packages/customized"
                  className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold border border-white/20 transition-colors inline-flex items-center gap-1.5"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Customize a Trip
                </Link>
                <Link
                  href="/packages/personal/india"
                  className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white/90 text-xs font-medium transition-colors"
                >
                  Explore India ({counts.india})
                </Link>
                <Link
                  href="/packages/personal/international"
                  className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white/90 text-xs font-medium transition-colors"
                >
                  Explore International ({counts.international})
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6 min-w-0">
              <BaliHeroShowcase
                baliPackage={allCards.find((c) => c.slug === 'bali-air-inclusive-group-tour')}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Three Travel Experiences Bar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 relative z-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            href="/packages/group"
            className="bg-white rounded-2xl p-6 border border-[#E5E8ED] shadow-md hover:shadow-xl hover:border-[#24689B] transition-all group"
          >
            <div className="flex items-center justify-between">
              <div className="w-11 h-11 rounded-xl bg-[#153650]/10 text-[#153650] flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <ArrowRight className="w-4 h-4 text-[#64748B] group-hover:translate-x-1 transition-transform" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-[#153650]">Group Tours</h2>
            <p className="mt-1 text-xs text-[#4A5568] leading-relaxed">
              Fixed-departure curated group journeys with transparent occupancy pricing and tour managers.
            </p>
          </Link>

          <Link
            href="/packages/personal"
            className="bg-white rounded-2xl p-6 border border-[#E5E8ED] shadow-md hover:shadow-xl hover:border-[#24689B] transition-all group"
          >
            <div className="flex items-center justify-between">
              <div className="w-11 h-11 rounded-xl bg-[#24689B]/10 text-[#24689B] flex items-center justify-center">
                <UserCheck className="w-5 h-5" />
              </div>
              <ArrowRight className="w-4 h-4 text-[#64748B] group-hover:translate-x-1 transition-transform" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-[#153650]">Personal Tours</h2>
            <p className="mt-1 text-xs text-[#4A5568] leading-relaxed">
              Private holidays for couples, families, friends, and solo travellers with flexible departure dates.
            </p>
          </Link>

          <Link
            href="/packages/customized"
            className="bg-white rounded-2xl p-6 border border-[#E5E8ED] shadow-md hover:shadow-xl hover:border-[#24689B] transition-all group"
          >
            <div className="flex items-center justify-between">
              <div className="w-11 h-11 rounded-xl bg-[#E9B95E]/25 text-[#153650] flex items-center justify-center">
                <SlidersHorizontal className="w-5 h-5" />
              </div>
              <ArrowRight className="w-4 h-4 text-[#64748B] group-hover:translate-x-1 transition-transform" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-[#153650]">Customized Tours</h2>
            <p className="mt-1 text-xs text-[#4A5568] leading-relaxed">
              Share your dream destinations, dates, hotel tier, and budget — our specialists craft a bespoke quote.
            </p>
          </Link>
        </div>
      </section>

      {/* 2. Explore India */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="flex items-end justify-between gap-4 mb-7">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#24689B]">
              Domestic Escapes
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#153650] mt-1">
              Explore India
            </h2>
          </div>
          <Link
            href="/packages/personal/india"
            className="text-xs sm:text-sm font-bold text-[#24689B] hover:text-[#153650] inline-flex items-center gap-1"
          >
            <span>View All India</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {indiaPackages.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {indiaPackages.map((pkg) => (
              <PackageCard
                key={pkg.id}
                pkg={pkg}
                onQuickEnquire={handleQuickEnquire}
              />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-[#E5E8ED] p-8 text-center">
            <p className="text-sm text-[#4A5568]">
              New India packages are being curated. Plan a custom India holiday with our specialists.
            </p>
            <Link
              href="/packages/customized"
              className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#153650] text-white text-xs font-bold"
            >
              Build Custom India Trip
            </Link>
          </div>
        )}
      </section>

      {/* 3. Explore International */}
      <section className="bg-white border-y border-[#E5E8ED] py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-4 mb-7">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#24689B]">
                Global Holidays
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#153650] mt-1">
                Explore International
              </h2>
            </div>
            <Link
              href="/packages/personal/international"
              className="text-xs sm:text-sm font-bold text-[#24689B] hover:text-[#153650] inline-flex items-center gap-1"
            >
              <span>View All International</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {internationalPackages.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {internationalPackages.map((pkg) => (
                <PackageCard
                  key={pkg.id}
                  pkg={pkg}
                  onQuickEnquire={handleQuickEnquire}
                />
              ))}
            </div>
          ) : (
            <div className="bg-[#FAFBFD] rounded-2xl border border-dashed border-[#CBD5E1] p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[#24689B] mb-1">
                  <Globe className="w-4 h-4" />
                  Bespoke International Holidays
                </div>
                <h3 className="text-lg font-bold text-[#153650]">
                  Looking for Dubai, Bali, Thailand, Europe, or Singapore?
                </h3>
                <p className="text-sm text-[#4A5568] mt-1">
                  Our international packages are custom-quoted to your travel dates, flights, and visa needs.
                </p>
              </div>
              <Link
                href="/packages/customized"
                className="px-5 py-3 rounded-xl bg-[#153650] text-white text-xs font-bold hover:bg-[#24689B] transition-colors shrink-0"
              >
                Plan International Trip →
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Sacred Kailash Mansarovar Yatra 2027 Spotlight */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12">
        <div className="relative overflow-hidden rounded-3xl bg-[#0B2545] text-white shadow-xl">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="p-7 sm:p-10 lg:col-span-7 flex flex-col justify-center">
              <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[#C8A253]/40 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#F6E2A8]">
                <Sparkles className="h-3.5 w-3.5 text-[#C8A253]" />
                2027 NRI Special • 4 Sacred Routes
              </div>
              <h2 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight">
                Sacred Mount Kailash &amp; Lake Mansarovar Yatra
              </h2>
              <p className="mt-2.5 text-sm text-sky-100/90 leading-relaxed max-w-2xl">
                Choose from 4 curated pilgrimage routes — via Lhasa, Everest Base Camp (with optional
                Ali–Lhasa flight), Kathmandu, or the Qinghai–Tibet Sky Train across China. Includes
                Tibet permits, pure vegetarian meals, and 11 scheduled 2027 departures.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-4">
                <Link
                  href="/packages/kailash"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#C8A253] px-5 py-3 text-sm font-bold text-[#0B2545] hover:bg-[#d8b468] transition-colors shadow-md"
                >
                  <span>Explore Kailash Routes &amp; 2027 Dates</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <span className="text-xs font-semibold text-sky-100">
                  Starting from <strong className="text-white text-sm">$2,500 USD</strong>
                </span>
              </div>
            </div>
            <div className="relative min-h-[220px] lg:col-span-5">
              <img
                src="/images/packages/kailash/kailash-hero.jpg"
                alt="Mount Kailash at sunset"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-[#0B2545] via-[#0B2545]/30 to-transparent" />
            </div>
          </div>
        </div>
      </section>

      {/* 4. Featured Group Tours */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="flex items-end justify-between gap-4 mb-7">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#24689B]">
              Fixed Departures
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#153650] mt-1">
              Featured Group Tours
            </h2>
          </div>
          <Link
            href="/packages/group"
            className="text-xs sm:text-sm font-bold text-[#24689B] hover:text-[#153650] inline-flex items-center gap-1"
          >
            <span>Browse All Group Tours</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {featuredGroupTours.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {featuredGroupTours.map((pkg) => (
              <PackageCard
                key={`grp-${pkg.id}`}
                pkg={pkg}
                mode="GROUP"
                onQuickEnquire={handleQuickEnquire}
              />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-[#E5E8ED] p-8 text-center text-sm text-[#4A5568]">
            No group departures published yet.
          </div>
        )}
      </section>

      {/* 5. Personal Holiday Experiences */}
      <section className="bg-white border-y border-[#E5E8ED] py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-4 mb-7">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#24689B]">
                Private Holidays
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#153650] mt-1">
                Personal Holiday Experiences
              </h2>
              <p className="text-sm text-[#4A5568] mt-1">
                Designed for couples, families, friends, and solo travellers at your own pace.
              </p>
            </div>
            <Link
              href="/packages/personal"
              className="text-xs sm:text-sm font-bold text-[#24689B] hover:text-[#153650] inline-flex items-center gap-1"
            >
              <span>All Personal Tours</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {personalExperiences.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {personalExperiences.map((pkg) => (
                <PackageCard
                  key={`pers-${pkg.id}`}
                  pkg={pkg}
                  mode="PERSONAL"
                  onQuickEnquire={handleQuickEnquire}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 6. Customized Travel CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="rounded-3xl bg-[#153650] text-white p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8 shadow-xl">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#E9B95E]">
              <Compass className="w-4 h-4" />
              Tailor-Made Holidays
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold mt-2">
              Want a 100% Customized Itinerary?
            </h2>
            <p className="mt-3 text-sm sm:text-base text-white/85 leading-relaxed">
              Tell us where you want to go, your preferred travel dates, hotel category, and budget. Our Anand travel desk prepares a personalised day-by-day plan and quotation.
            </p>
          </div>
          <Link
            href="/packages/customized"
            className="px-7 py-4 rounded-2xl bg-[#E9B95E] text-[#153650] text-sm font-extrabold hover:bg-[#f2c874] transition-colors inline-flex items-center gap-2 shrink-0"
          >
            <span>Start Trip Builder</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>

      {/* 7. Popular Destinations */}
      {popularDestinations.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-14">
          <div className="mb-7">
            <span className="text-xs font-bold uppercase tracking-wider text-[#24689B]">
              Destinations
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#153650] mt-1">
              Popular Destinations
            </h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {popularDestinations.map((dest) => (
              <Link
                key={dest.id}
                href={`/packages/group?destination=${encodeURIComponent(dest.name)}`}
                className="group relative aspect-[4/3] rounded-2xl overflow-hidden bg-[#153650]"
              >
                <img
                  src={dest.coverImageUrl}
                  alt={dest.name}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 opacity-85"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0F2438]/90 via-[#0F2438]/20 to-transparent" />
                <div className="absolute bottom-3 left-3 right-3 text-white">
                  <div className="text-sm font-bold flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#E9B95E]" />
                    <span className="truncate">{dest.name}</span>
                  </div>
                  <div className="text-[11px] text-white/80">
                    {dest.country} • {dest.packageCount}{' '}
                    {dest.packageCount === 1 ? 'package' : 'packages'}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 8. Trending Packages */}
      {trendingPackages.length > 0 && (
        <section className="bg-white border-y border-[#E5E8ED] py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="mb-7">
              <span className="text-xs font-bold uppercase tracking-wider text-[#24689B]">
                Traveller Favourites
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#153650] mt-1">
                Trending Packages
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {trendingPackages.map((pkg) => (
                <PackageCard
                  key={`trend-${pkg.id}`}
                  pkg={pkg}
                  onQuickEnquire={handleQuickEnquire}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 9. Why Choose Varni Holidays */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <span className="text-xs font-bold uppercase tracking-wider text-[#24689B]">
            The Varni Standard
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#153650] mt-1">
            Why Choose Varni Holidays
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              icon: ShieldCheck,
              title: 'Transparent Pricing',
              desc: 'Clear per-person and occupancy rates with no hidden charges.',
            },
            {
              icon: Award,
              title: 'Curated Stays & Routes',
              desc: 'Handpicked hotels, verified ground transport, and balanced itineraries.',
            },
            {
              icon: Clock,
              title: 'End-to-End Handling',
              desc: 'Flights, visas, travel insurance, and sightseeing coordinated under one roof.',
            },
            {
              icon: Headphones,
              title: 'Dedicated Anand Desk',
              desc: 'Direct specialist support before, during, and after your trip.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-white rounded-2xl p-6 border border-[#E5E8ED] shadow-sm"
              >
                <div className="w-10 h-10 rounded-xl bg-[#153650]/10 text-[#153650] flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-[#153650]">{item.title}</h3>
                <p className="mt-1.5 text-xs text-[#4A5568] leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 10 & 11. Traveller Promise & Travel Inspiration */}
      <section className="bg-white border-y border-[#E5E8ED] py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="bg-[#FAFBFD] rounded-2xl p-7 border border-[#E5E8ED]">
            <span className="text-xs font-bold uppercase tracking-wider text-[#24689B]">
              Guest Feedback
            </span>
            <h2 className="text-xl font-extrabold text-[#153650] mt-1">
              Trusted by Families & Groups Across Gujarat
            </h2>
            <p className="mt-3 text-sm text-[#4A5568] leading-relaxed">
              Verified guest reviews are published directly on our Google Business Profile. Speak with our Anand travel desk for recent group references and family itinerary feedback.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <a
                href={COMPANY_CONTACT.whatsapp.buildUrl(
                  'Hello Varni Holidays, I would like to know more about your upcoming holiday packages.'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#153650] text-white text-xs font-bold"
              >
                <MessageSquare className="w-4 h-4 text-[#E9B95E]" />
                Chat with Specialist
              </a>
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#153650]"
              >
                Visit Anand Office
              </Link>
            </div>
          </div>

          <div className="bg-[#FAFBFD] rounded-2xl p-7 border border-[#E5E8ED]">
            <span className="text-xs font-bold uppercase tracking-wider text-[#24689B]">
              Travel Planning Guides
            </span>
            <h2 className="text-xl font-extrabold text-[#153650] mt-1">
              Everything You Need Before You Fly
            </h2>
            <div className="mt-4 space-y-3">
              {[
                {
                  title: 'Tourist Visa Assistance & Document Checklists',
                  href: '/visa',
                  tag: 'Visa Desk',
                },
                {
                  title: 'Comprehensive Travel Insurance Coverage',
                  href: '/travel-insurance',
                  tag: 'Protection',
                },
                {
                  title: 'Flight Ticketing & Group Fare Support',
                  href: '/flights',
                  tag: 'Flights',
                },
              ].map((guide) => (
                <Link
                  key={guide.href}
                  href={guide.href}
                  className="flex items-center justify-between p-3.5 rounded-xl bg-white border border-[#E5E8ED] hover:border-[#24689B] transition-colors"
                >
                  <div>
                    <div className="text-[11px] font-bold text-[#24689B]">{guide.tag}</div>
                    <div className="text-sm font-semibold text-[#153650]">{guide.title}</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#64748B]" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 12. Frequently Asked Questions */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="text-center mb-8">
          <span className="text-xs font-bold uppercase tracking-wider text-[#24689B]">
            FAQs
          </span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#153650] mt-1">
            Frequently Asked Questions
          </h2>
        </div>
        <div className="space-y-3">
          {GENERAL_FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={faq.q}
                className="bg-white rounded-2xl border border-[#E5E8ED] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-bold text-sm text-[#153650]"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-xs sm:text-sm text-[#4A5568] leading-relaxed border-t border-[#F1F5F9] pt-3">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 13. Final Enquiry CTA */}
      <section className="bg-[#153650] text-white py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div>
            <h2 className="text-2xl font-extrabold">Ready to Plan Your Holiday?</h2>
            <p className="text-sm text-white/80 mt-1">
              Talk to our travel specialists in Anand or request a custom quotation online.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/packages/customized"
              className="px-6 py-3 rounded-xl bg-[#E9B95E] text-[#153650] text-xs font-extrabold hover:bg-[#f2c874] transition-colors"
            >
              Customize My Trip
            </Link>
            <a
              href={COMPANY_CONTACT.phone.tel}
              className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-2 border border-white/20"
            >
              <Phone className="w-4 h-4 text-[#E9B95E]" />
              {COMPANY_CONTACT.phone.display}
            </a>
          </div>
        </div>
      </section>

      <PackageEnquiryModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        packageInfo={selectedPkg}
      />
    </div>
  );
}
