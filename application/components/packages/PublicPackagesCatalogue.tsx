'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Clock,
  Compass,
  MapPin,
  Search,
  Sparkles,
} from 'lucide-react';

interface PublicPackagesCatalogueProps {
  packages: any[];
  initialSearch?: string;
  initialCategory?: string;
  initialDestination?: string;
}

const PAGE_SIZE = 9;

export default function PublicPackagesCatalogue({
  packages,
  initialSearch = '',
  initialCategory = 'ALL',
  initialDestination = 'ALL',
}: PublicPackagesCatalogueProps) {
  const [search, setSearch] = useState(initialSearch);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedDestination, setSelectedDestination] = useState(initialDestination);
  const [selectedDuration, setSelectedDuration] = useState('ALL');
  const [selectedTravelType, setSelectedTravelType] = useState('ALL');
  const [selectedBudget, setSelectedBudget] = useState('ALL');
  const [sortBy, setSortBy] = useState('FEATURED');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const categories = useMemo(
    () => Array.from(new Set(packages.map((p) => p.category).filter(Boolean))) as string[],
    [packages]
  );

  const destinations = useMemo(
    () => Array.from(new Set(packages.map((p) => p.destination).filter(Boolean))) as string[],
    [packages]
  );

  const travelTypes = useMemo(
    () =>
      Array.from(
        new Set(
          packages.flatMap((p) => (Array.isArray(p.suitableFor) ? p.suitableFor : [])).filter(Boolean)
        )
      ) as string[],
    [packages]
  );

  const filtered = useMemo(() => {
    const base = packages.filter((p) => {
      if (selectedCategory !== 'ALL' && p.category !== selectedCategory) return false;
      if (selectedDestination !== 'ALL' && p.destination !== selectedDestination) return false;
      if (selectedDuration !== 'ALL') {
        const nights = Number(p.durationNights ?? 0);
        if (selectedDuration === 'SHORT' && nights > 3) return false;
        if (selectedDuration === 'MEDIUM' && (nights < 4 || nights > 6)) return false;
        if (selectedDuration === 'LONG' && nights < 7) return false;
      }
      if (selectedTravelType !== 'ALL') {
        const types: string[] = Array.isArray(p.suitableFor) ? p.suitableFor : [];
        if (!types.includes(selectedTravelType)) return false;
      }
      if (selectedBudget !== 'ALL') {
        const price = !p.isEnquiryOnly && typeof p.startingPrice === 'number' && p.startingPrice > 0 ? p.startingPrice : null;
        if (selectedBudget === 'ON_REQUEST' && price !== null) return false;
        if (selectedBudget === 'UNDER_20K' && (price === null || price >= 20000)) return false;
        if (selectedBudget === '20K_40K' && (price === null || price < 20000 || price > 40000)) return false;
        if (selectedBudget === 'ABOVE_40K' && (price === null || price <= 40000)) return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase().slice(0, 80);
        const hay = `${p.title} ${p.destination} ${p.category} ${p.shortDescription || ''} ${(p.locations || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...base];
    if (sortBy === 'PRICE_ASC') {
      sorted.sort((a, b) => (a.startingPrice ?? Number.MAX_SAFE_INTEGER) - (b.startingPrice ?? Number.MAX_SAFE_INTEGER));
    } else if (sortBy === 'PRICE_DESC') {
      sorted.sort((a, b) => (b.startingPrice ?? -1) - (a.startingPrice ?? -1));
    } else if (sortBy === 'DURATION_ASC') {
      sorted.sort((a, b) => (a.durationDays ?? 0) - (b.durationDays ?? 0));
    } else if (sortBy === 'DURATION_DESC') {
      sorted.sort((a, b) => (b.durationDays ?? 0) - (a.durationDays ?? 0));
    } else {
      sorted.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
    }
    return sorted;
  }, [
    packages,
    selectedCategory,
    selectedDestination,
    selectedDuration,
    selectedTravelType,
    selectedBudget,
    search,
    sortBy,
  ]);

  const visiblePackages = filtered.slice(0, visibleCount);
  const resetFilters = () => {
    setSearch('');
    setSelectedCategory('ALL');
    setSelectedDestination('ALL');
    setSelectedDuration('ALL');
    setSelectedTravelType('ALL');
    setSelectedBudget('ALL');
    setSortBy('FEATURED');
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#172B45] overflow-x-hidden">
      {/* Hero Banner */}
      <section className="bg-[#153650] text-white py-12 sm:py-14 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/10 text-[#E9B95E] text-xs font-bold uppercase tracking-wider">
            <Compass size={14} /> Curated Holiday Packages
          </div>
          <h1 className="text-3xl sm:text-4xl font-serif font-bold">
            Explore Handpicked Domestic &amp; International Tours
          </h1>
          <p className="text-sm sm:text-base text-white/85 max-w-2xl">
            Every itinerary is curated by our Anand travel desk with transparent pricing, verified hotels, and dedicated concierge support.
          </p>

          {/* Search & Filters */}
          <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2 relative">
              <Search size={16} className="absolute left-3 top-3 text-[#718096]" />
              <input
                type="text"
                aria-label="Search holiday packages"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setVisibleCount(PAGE_SIZE);
                }}
                placeholder="Search Chardham, Kerala, Dubai, Honeymoon..."
                className="w-full pl-9 pr-3 py-2.5 text-sm bg-white text-[#172B45] focus:outline-none"
              />
            </div>
            <select
              aria-label="Filter by category"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              className="px-3 py-2.5 text-sm bg-white text-[#172B45]"
            >
              <option value="ALL">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by destination"
              value={selectedDestination}
              onChange={(e) => {
                setSelectedDestination(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              className="px-3 py-2.5 text-sm bg-white text-[#172B45]"
            >
              <option value="ALL">All Destinations</option>
              {destinations.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by duration"
              value={selectedDuration}
              onChange={(e) => {
                setSelectedDuration(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              className="px-3 py-2 text-xs bg-white text-[#172B45]"
            >
              <option value="ALL">Any Duration</option>
              <option value="SHORT">1–3 Nights (Short Break)</option>
              <option value="MEDIUM">4–6 Nights</option>
              <option value="LONG">7+ Nights (Extended)</option>
            </select>
            <select
              aria-label="Filter by travel type"
              value={selectedTravelType}
              onChange={(e) => {
                setSelectedTravelType(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              className="px-3 py-2 text-xs bg-white text-[#172B45]"
            >
              <option value="ALL">All Travel Types</option>
              {travelTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by budget"
              value={selectedBudget}
              onChange={(e) => {
                setSelectedBudget(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              className="px-3 py-2 text-xs bg-white text-[#172B45]"
            >
              <option value="ALL">Any Budget</option>
              <option value="UNDER_20K">Under ₹20,000</option>
              <option value="20K_40K">₹20,000 – ₹40,000</option>
              <option value="ABOVE_40K">Above ₹40,000</option>
              <option value="ON_REQUEST">Price on Request</option>
            </select>
            <select
              aria-label="Sort packages"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="px-3 py-2 text-xs bg-white text-[#172B45]"
            >
              <option value="FEATURED">Sort: Featured &amp; Popular</option>
              <option value="PRICE_ASC">Price: Low to High</option>
              <option value="PRICE_DESC">Price: High to Low</option>
              <option value="DURATION_ASC">Duration: Shortest First</option>
              <option value="DURATION_DESC">Duration: Longest First</option>
            </select>
          </div>
        </div>
      </section>

      {/* Package Grid */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#718096]">
          <span>
            Showing <strong className="text-[#153650]">{visiblePackages.length}</strong> of{' '}
            <strong className="text-[#153650]">{filtered.length}</strong> published holiday package(s)
          </span>
          {(search ||
            selectedCategory !== 'ALL' ||
            selectedDestination !== 'ALL' ||
            selectedDuration !== 'ALL' ||
            selectedTravelType !== 'ALL' ||
            selectedBudget !== 'ALL') && (
            <button
              type="button"
              onClick={resetFilters}
              className="font-bold text-[#153650] underline"
            >
              Clear All Filters
            </button>
          )}
        </div>

        {visiblePackages.length === 0 ? (
          <div className="bg-white border border-[#E5E8ED] p-12 text-center space-y-3">
            <p className="text-sm font-bold text-[#153650]">No published packages matched your filter.</p>
            <button
              type="button"
              onClick={resetFilters}
              className="px-4 py-2 text-xs font-bold bg-[#153650] text-white"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {visiblePackages.map((pkg) => {
                const hasPrice =
                  !pkg.isEnquiryOnly && typeof pkg.startingPrice === 'number' && pkg.startingPrice > 0;
                return (
                  <Link
                    key={pkg.id}
                    href={`/packages/${pkg.slug}`}
                    className="group bg-white border border-[#E5E8ED] hover:border-[#153650] transition-all flex flex-col overflow-hidden shadow-xs"
                  >
                    <div className="relative h-52 overflow-hidden bg-[#153650]">
                      <img
                        src={pkg.heroImageUrl}
                        alt={pkg.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                        <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-[#153650] text-white">
                          {pkg.category}
                        </span>
                        {pkg.featured && (
                          <span className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider bg-[#E9B95E] text-[#153650] inline-flex items-center gap-1">
                            <Sparkles size={10} /> Featured
                          </span>
                        )}
                      </div>
                      <div className="absolute bottom-3 left-3 px-2.5 py-1 bg-black/65 text-white text-xs font-semibold inline-flex items-center gap-1">
                        <Clock size={12} /> {pkg.durationNights}N / {pkg.durationDays}D
                      </div>
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-[#C58A27] inline-flex items-center gap-1">
                          <MapPin size={12} /> {pkg.destination}
                        </div>
                        <h2 className="text-base font-serif font-bold text-[#153650] group-hover:text-[#24689B] transition-colors">
                          {pkg.title}
                        </h2>
                        <p className="text-xs text-[#4A5568] line-clamp-2">
                          {pkg.shortDescription || pkg.overview}
                        </p>
                        {pkg.variants?.length > 1 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {pkg.variants.map((v: any) => (
                              <span
                                key={v.id}
                                className="px-2 py-0.5 text-[10px] font-semibold bg-[#F1F5F9] text-[#153650]"
                              >
                                {v.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-[#E5E8ED] flex items-center justify-between">
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-[#718096] font-bold">
                            {hasPrice ? 'Starting From' : 'Pricing'}
                          </div>
                          <div className="text-base font-bold text-[#153650]">
                            {hasPrice
                              ? `${pkg.currency === 'INR' ? '₹' : `${pkg.currency} `}${pkg.startingPrice.toLocaleString('en-IN')}`
                              : 'Price on Request'}
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#153650] group-hover:translate-x-0.5 transition-transform">
                          View Tour <ArrowRight size={14} />
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>

            {visibleCount < filtered.length && (
              <div className="text-center pt-4">
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                  className="px-6 py-2.5 text-xs font-bold bg-[#153650] text-white hover:bg-[#1E4A6D]"
                >
                  Load More Packages ({filtered.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
