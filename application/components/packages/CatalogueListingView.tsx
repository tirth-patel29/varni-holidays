'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
  SlidersHorizontal,
  X,
  Search,
  ChevronLeft,
  ChevronRight,
  Compass,
  RotateCcw,
} from 'lucide-react';
import type { PackageCardItem } from '@/lib/packages/public-catalogue';
import PackageCard from './PackageCard';
import PackageEnquiryModal, { PackageModalInfo } from '@/components/PackageEnquiryModal';

interface CatalogueListingViewProps {
  mode: 'GROUP' | 'PERSONAL';
  title: string;
  subtitle: string;
  items: PackageCardItem[];
  total: number;
  page: number;
  totalPages: number;
  facets: {
    departureCities: string[];
    destinations: string[];
    categories: string[];
    months: string[];
  };
  initialFilters: {
    region: 'ALL' | 'INDIA' | 'INTERNATIONAL';
    destination: string;
    departureCity: string;
    duration: 'ALL' | 'SHORT' | 'MEDIUM' | 'LONG';
    minPrice: string;
    maxPrice: string;
    month: string;
    category: string;
    search: string;
    sort: string;
  };
  lockRegion?: boolean;
}

const BUDGET_PRESETS = [
  { label: 'Under ₹25,000', min: '', max: '25000' },
  { label: '₹25,000 – ₹50,000', min: '25000', max: '50000' },
  { label: '₹50,000 – ₹1,00,000', min: '50000', max: '100000' },
  { label: '₹1,00,000+', min: '100000', max: '' },
];

export default function CatalogueListingView({
  mode,
  title,
  subtitle,
  items,
  total,
  page,
  totalPages,
  facets,
  initialFilters,
  lockRegion = false,
}: CatalogueListingViewProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [region, setRegion] = useState(initialFilters.region);
  const [destination, setDestination] = useState(initialFilters.destination);
  const [destSearch, setDestSearch] = useState('');
  const [departureCity, setDepartureCity] = useState(initialFilters.departureCity);
  const [duration, setDuration] = useState(initialFilters.duration);
  const [minPrice, setMinPrice] = useState(initialFilters.minPrice);
  const [maxPrice, setMaxPrice] = useState(initialFilters.maxPrice);
  const [month, setMonth] = useState(initialFilters.month);
  const [category, setCategory] = useState(initialFilters.category);
  const [search, setSearch] = useState(initialFilters.search);
  const [sort, setSort] = useState(initialFilters.sort);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPkg, setSelectedPkg] = useState<PackageModalInfo | null>(null);

  useEffect(() => {
    setRegion(initialFilters.region);
    setDestination(initialFilters.destination);
    setDepartureCity(initialFilters.departureCity);
    setDuration(initialFilters.duration);
    setMinPrice(initialFilters.minPrice);
    setMaxPrice(initialFilters.maxPrice);
    setMonth(initialFilters.month);
    setCategory(initialFilters.category);
    setSearch(initialFilters.search);
    setSort(initialFilters.sort);
  }, [initialFilters]);

  const applyFiltersToUrl = (overrides: Record<string, string | number> = {}) => {
    const next: Record<string, string> = {
      region: String(overrides.region ?? region),
      destination: String(overrides.destination ?? destination),
      departureCity: String(overrides.departureCity ?? departureCity),
      duration: String(overrides.duration ?? duration),
      minPrice: String(overrides.minPrice ?? minPrice),
      maxPrice: String(overrides.maxPrice ?? maxPrice),
      month: String(overrides.month ?? month),
      category: String(overrides.category ?? category),
      search: String(overrides.search ?? search),
      sort: String(overrides.sort ?? sort),
      page: String(overrides.page ?? 1),
    };

    const params = new URLSearchParams();
    if (!lockRegion && next.region && next.region !== 'ALL') params.set('region', next.region);
    if (next.destination && next.destination !== 'ALL') params.set('destination', next.destination);
    if (next.departureCity && next.departureCity !== 'ALL') params.set('departureCity', next.departureCity);
    if (next.duration && next.duration !== 'ALL') params.set('duration', next.duration);
    if (next.minPrice) params.set('minPrice', next.minPrice);
    if (next.maxPrice) params.set('maxPrice', next.maxPrice);
    if (next.month && next.month !== 'ALL') params.set('month', next.month);
    if (next.category && next.category !== 'ALL') params.set('category', next.category);
    if (next.search.trim()) params.set('search', next.search.trim());
    if (next.sort && next.sort !== 'popular') params.set('sort', next.sort);
    if (next.page && next.page !== '1') params.set('page', next.page);

    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname || '/packages', { scroll: false });
  };

  const resetAllFilters = () => {
    setRegion(lockRegion ? initialFilters.region : 'ALL');
    setDestination('ALL');
    setDepartureCity('ALL');
    setDuration('ALL');
    setMinPrice('');
    setMaxPrice('');
    setMonth('ALL');
    setCategory('ALL');
    setSearch('');
    setSort('popular');
    router.push(pathname || '/packages', { scroll: false });
  };

  const filteredDestinations = facets.destinations.filter((d) =>
    d.toLowerCase().includes(destSearch.trim().toLowerCase())
  );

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

  const filterPanelContent = (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#153650]">
          Filters
        </h2>
        <button
          type="button"
          onClick={resetAllFilters}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#24689B] hover:text-[#153650]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>

      {/* Keyword Search */}
      <div>
        <label className="block text-xs font-bold text-[#153650] mb-2">
          Search
        </label>
        <div className="flex gap-1.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') applyFiltersToUrl({ search, page: 1 });
              }}
              placeholder="Destination or package..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-[#CBD5E1] bg-white focus:outline-none focus:border-[#24689B]"
            />
          </div>
          <button
            type="button"
            onClick={() => applyFiltersToUrl({ search, page: 1 })}
            className="px-3 py-2 rounded-xl bg-[#153650] text-white text-xs font-bold"
          >
            Go
          </button>
        </div>
      </div>

      {/* Departure City */}
      {facets.departureCities.length > 0 && (
        <div>
          <label className="block text-xs font-bold text-[#153650] mb-2">
            Departure City
          </label>
          <select
            value={departureCity}
            onChange={(e) => {
              setDepartureCity(e.target.value);
              applyFiltersToUrl({ departureCity: e.target.value, page: 1 });
            }}
            className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1] bg-white focus:outline-none focus:border-[#24689B]"
          >
            <option value="ALL">All Departure Cities</option>
            {facets.departureCities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Destination */}
      {facets.destinations.length > 0 && (
        <div>
          <label className="block text-xs font-bold text-[#153650] mb-2">
            Destination
          </label>
          {facets.destinations.length > 5 && (
            <input
              type="text"
              value={destSearch}
              onChange={(e) => setDestSearch(e.target.value)}
              placeholder="Filter destinations..."
              className="w-full px-3 py-1.5 mb-2 text-xs rounded-lg border border-[#E2E8F0] bg-white"
            />
          )}
          <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                setDestination('ALL');
                applyFiltersToUrl({ destination: 'ALL', page: 1 });
              }}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                destination === 'ALL'
                  ? 'bg-[#153650] text-white border-[#153650]'
                  : 'bg-white text-[#4A5568] border-[#CBD5E1] hover:border-[#24689B]'
              }`}
            >
              All
            </button>
            {filteredDestinations.map((dest) => (
              <button
                key={dest}
                type="button"
                onClick={() => {
                  setDestination(dest);
                  applyFiltersToUrl({ destination: dest, page: 1 });
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                  destination.toLowerCase() === dest.toLowerCase()
                    ? 'bg-[#153650] text-white border-[#153650]'
                    : 'bg-white text-[#4A5568] border-[#CBD5E1] hover:border-[#24689B]'
                }`}
              >
                {dest}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Duration */}
      <div>
        <label className="block text-xs font-bold text-[#153650] mb-2">
          Duration
        </label>
        <div className="grid grid-cols-2 gap-1.5">
          {[
            { id: 'ALL', label: 'Any Length' },
            { id: 'SHORT', label: '1–4 Days' },
            { id: 'MEDIUM', label: '5–8 Days' },
            { id: 'LONG', label: '9+ Days' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => {
                setDuration(opt.id as any);
                applyFiltersToUrl({ duration: opt.id, page: 1 });
              }}
              className={`px-2.5 py-2 rounded-xl text-[11px] font-semibold border transition-colors ${
                duration === opt.id
                  ? 'bg-[#153650] text-white border-[#153650]'
                  : 'bg-white text-[#4A5568] border-[#CBD5E1] hover:border-[#24689B]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Budget */}
      <div>
        <label className="block text-xs font-bold text-[#153650] mb-2">
          Budget (Per Person)
        </label>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {BUDGET_PRESETS.map((preset) => {
            const active = minPrice === preset.min && maxPrice === preset.max;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setMinPrice(preset.min);
                  setMaxPrice(preset.max);
                  applyFiltersToUrl({
                    minPrice: preset.min,
                    maxPrice: preset.max,
                    page: 1,
                  });
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                  active
                    ? 'bg-[#153650] text-white border-[#153650]'
                    : 'bg-white text-[#4A5568] border-[#CBD5E1]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min={0}
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            placeholder="Min ₹"
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#CBD5E1] bg-white"
          />
          <input
            type="number"
            min={0}
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="Max ₹"
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#CBD5E1] bg-white"
          />
        </div>
        <button
          type="button"
          onClick={() => applyFiltersToUrl({ minPrice, maxPrice, page: 1 })}
          className="mt-2 w-full py-1.5 rounded-lg bg-[#F1F5F9] hover:bg-[#E2E8F0] text-xs font-bold text-[#153650]"
        >
          Apply Budget
        </button>
      </div>

      {/* Departure Month (Group) */}
      {mode === 'GROUP' && facets.months.length > 0 && (
        <div>
          <label className="block text-xs font-bold text-[#153650] mb-2">
            Departure Month
          </label>
          <select
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              applyFiltersToUrl({ month: e.target.value, page: 1 });
            }}
            className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1] bg-white"
          >
            <option value="ALL">All Upcoming Months</option>
            {facets.months.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Category */}
      {facets.categories.length > 0 && (
        <div>
          <label className="block text-xs font-bold text-[#153650] mb-2">
            Tour Category
          </label>
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              applyFiltersToUrl({ category: e.target.value, page: 1 });
            }}
            className="w-full px-3 py-2 text-xs rounded-xl border border-[#CBD5E1] bg-white"
          >
            <option value="ALL">All Categories</option>
            {facets.categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAFBFD] pt-24 sm:pt-28 pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb & Header */}
        <div className="mb-8">
          <nav className="text-xs text-[#64748B] flex items-center gap-2 mb-3">
            <Link href="/" className="hover:text-[#153650]">
              Home
            </Link>
            <span>/</span>
            <Link href="/packages" className="hover:text-[#153650]">
              Packages
            </Link>
            <span>/</span>
            <span className="font-semibold text-[#153650]">{title}</span>
          </nav>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-[#153650]">
                {title}
              </h1>
              <p className="mt-2 text-sm text-[#4A5568] max-w-2xl">{subtitle}</p>
            </div>
            <Link
              href="/packages/customized"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E9B95E] text-[#153650] text-xs font-extrabold hover:bg-[#f2c874] transition-colors shrink-0 self-start"
            >
              <Compass className="w-4 h-4" />
              Need Custom Dates? Build Trip
            </Link>
          </div>
        </div>

        {/* Region Tabs + Sort Bar */}
        <div className="bg-white rounded-2xl border border-[#E5E8ED] p-3 sm:p-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            {!lockRegion ? (
              <>
                {[
                  { id: 'ALL', label: 'All Tours' },
                  { id: 'INDIA', label: 'India' },
                  { id: 'INTERNATIONAL', label: 'International' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setRegion(tab.id as any);
                      applyFiltersToUrl({ region: tab.id, page: 1 });
                    }}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                      region === tab.id
                        ? 'bg-[#153650] text-white'
                        : 'bg-[#F8FAFC] text-[#4A5568] hover:bg-[#EEF2F6]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </>
            ) : (
              <span className="text-xs font-bold text-[#153650] px-2">
                {total} {total === 1 ? 'package' : 'packages'} found
              </span>
            )}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#153650]"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Filters
            </button>

            <div className="flex items-center gap-2">
              <span className="text-xs text-[#64748B] hidden sm:inline">
                {total} {total === 1 ? 'tour' : 'tours'} • Sort:
              </span>
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  applyFiltersToUrl({ sort: e.target.value, page: 1 });
                }}
                aria-label="Sort packages"
                className="px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#153650] bg-white"
              >
                <option value="popular">Popularity</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="duration">Duration</option>
                {mode === 'GROUP' && (
                  <option value="departure">Upcoming Departure</option>
                )}
              </select>
            </div>
          </div>
        </div>

        {/* Main 2-column Desktop Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Desktop Filter Sidebar */}
          <aside className="hidden lg:block lg:col-span-3 bg-white rounded-2xl border border-[#E5E8ED] p-5 sticky top-24">
            {filterPanelContent}
          </aside>

          {/* Package Grid */}
          <div className="lg:col-span-9 min-w-0">
            {items.length > 0 ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 min-w-0">
                  {items.map((pkg) => (
                    <PackageCard
                      key={pkg.id}
                      pkg={pkg}
                      mode={mode}
                      onQuickEnquire={handleQuickEnquire}
                    />
                  ))}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="mt-8 flex items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => applyFiltersToUrl({ page: page - 1 })}
                      className="px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-bold text-[#153650] disabled:opacity-40 inline-flex items-center gap-1"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Prev
                    </button>
                    <span className="px-4 py-2 text-xs font-semibold text-[#4A5568]">
                      Page {page} of {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => applyFiltersToUrl({ page: page + 1 })}
                      className="px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-bold text-[#153650] disabled:opacity-40 inline-flex items-center gap-1"
                    >
                      Next
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div className="bg-white rounded-2xl border border-[#E5E8ED] p-10 text-center">
                <h2 className="text-lg font-bold text-[#153650]">
                  No packages match your current filters
                </h2>
                <p className="text-sm text-[#4A5568] mt-2 max-w-md mx-auto">
                  Try clearing some filters or let our specialists craft a customized itinerary for your exact dates and destination.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="px-5 py-2.5 rounded-xl border border-[#CBD5E1] text-xs font-bold text-[#153650]"
                  >
                    Clear Filters
                  </button>
                  <Link
                    href="/packages/customized"
                    className="px-5 py-2.5 rounded-xl bg-[#153650] text-white text-xs font-bold"
                  >
                    Build Custom Trip
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFiltersOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-[#0F2438]/50 backdrop-blur-xs"
            onClick={() => setMobileFiltersOpen(false)}
          />
          <div className="relative w-full max-w-sm bg-white h-full overflow-y-auto p-5 z-10 shadow-2xl">
            <div className="flex items-center justify-between pb-4 mb-4 border-b border-[#E5E8ED]">
              <span className="text-sm font-extrabold text-[#153650]">
                Filter Tours
              </span>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="p-1.5 rounded-lg hover:bg-[#F1F5F9]"
                aria-label="Close filters"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {filterPanelContent}
          </div>
        </div>
      )}

      <PackageEnquiryModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        packageInfo={selectedPkg}
      />
    </div>
  );
}
