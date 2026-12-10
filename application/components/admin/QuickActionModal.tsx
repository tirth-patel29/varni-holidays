'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  X,
  PlusCircle,
  FileText,
  UserPlus,
  BookmarkCheck,
  CreditCard,
  Clock,
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Plane,
  Compass,
  Stamp,
  Shield,
} from 'lucide-react';
import { useCrm } from '@/components/crm/CrmContext';
import { createFollowUpAction as createUnifiedFollowUpAction } from '@/app/actions/crm-unified';
import { createManualBookingAction, recordPaymentAction } from '@/app/actions/phase3';
import { submitPackageEnquiry, submitVisaEnquiry } from '@/app/actions/enquiries';
import { createAdminFlightEnquiryAction, AdminFlightPassengerInput } from '@/app/actions/admin-flight-enquiry';
import CustomerQuickSearch, { QuickSearchCustomer } from '@/components/crm/CustomerQuickSearch';

export type QuickActionType =
  | 'enquiry'
  | 'customer'
  | 'booking'
  | 'quotation'
  | 'payment'
  | 'followup';

interface QuickActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialAction?: QuickActionType;
}

export default function QuickActionModal({
  isOpen,
  onClose,
  initialAction = 'enquiry',
}: QuickActionModalProps) {
  const router = useRouter();
  const { currentUser } = useCrm();
  const [activeTab, setActiveTab] = useState<QuickActionType>(initialAction);
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Form states
  // 1. Enquiry
  const [enquiryService, setEnquiryService] = useState<'FLIGHT' | 'PACKAGE' | 'VISA'>('FLIGHT');
  const [selectedEnquiryCustomer, setSelectedEnquiryCustomer] = useState<QuickSearchCustomer | null>(null);
  const [enquiryName, setEnquiryName] = useState('');
  const [enquiryEmail, setEnquiryEmail] = useState('');
  const [enquiryPhoneCode, setEnquiryPhoneCode] = useState('+91');
  const [enquiryPhone, setEnquiryPhone] = useState('');
  const [enquiryDest, setEnquiryDest] = useState('');
  const [enquiryDate, setEnquiryDate] = useState('');
  const [enquiryPax, setEnquiryPax] = useState('2');
  const [enquiryNotes, setEnquiryNotes] = useState('');

  // Complete Flight Enquiry Fields
  const [flightTripType, setFlightTripType] = useState<'ONE_WAY' | 'ROUND_TRIP' | 'MULTI_CITY'>('ROUND_TRIP');
  const [flightCabin, setFlightCabin] = useState<'ECONOMY' | 'PREMIUM_ECONOMY' | 'BUSINESS' | 'FIRST'>('ECONOMY');
  const [flightOrigin, setFlightOrigin] = useState('AMD - Ahmedabad');
  const [flightDest, setFlightDest] = useState('');
  const [flightDepartDate, setFlightDepartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [flightReturnDate, setFlightReturnDate] = useState('');
  const [extraSegments, setExtraSegments] = useState<Array<{ originAirport: string; destinationAirport: string; departureDate: string }>>([]);
  const [flightAdults, setFlightAdults] = useState(1);
  const [flightChildren, setFlightChildren] = useState(0);
  const [flightInfants, setFlightInfants] = useState(0);
  const [flightMeal, setFlightMeal] = useState('');
  const [flightWheelchair, setFlightWheelchair] = useState(false);
  const [showPassengerDetails, setShowPassengerDetails] = useState(true);
  const [saveToTravelWallet, setSaveToTravelWallet] = useState(true);
  const [flightPassengers, setFlightPassengers] = useState<AdminFlightPassengerInput[]>([
    {
      title: 'Mr',
      gender: 'Male',
      firstName: '',
      lastName: '',
      dateOfBirth: '',
      passportNumber: '',
      passportExpiry: '',
      issuingCountry: 'India',
      panNumber: '',
      mealPreference: '',
      frequentFlyerAirline: '',
      frequentFlyerNumber: '',
      specialAssistance: '',
      wheelchairRequired: false,
    },
  ]);

  // 2. Follow-up
  const [followUpLeadId, setFollowUpLeadId] = useState('');
  const [followUpCustomerName, setFollowUpCustomerName] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [followUpNotes, setFollowUpNotes] = useState('');

  // 3. Payment
  const [paymentBookingId, setPaymentBookingId] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BANK_TRANSFER' | 'UPI' | 'CREDIT_CARD'>('BANK_TRANSFER');
  const [paymentRef, setPaymentRef] = useState('');

  // 4. Booking
  const [bookingCustomerName, setBookingCustomerName] = useState('');
  const [bookingPhone, setBookingPhone] = useState('');
  const [bookingEmail, setBookingEmail] = useState('');
  const [bookingService, setBookingService] = useState<'FLIGHT' | 'PACKAGE' | 'HOTEL' | 'VISA'>('PACKAGE');
  const [bookingTotal, setBookingTotal] = useState('');
  const [bookingPaid, setBookingPaid] = useState('');
  const [bookingDates, setBookingDates] = useState('');

  if (!isOpen) return null;

  const resetForm = () => {
    setLoading(false);
    setSuccessMessage(null);
    setErrorMessage(null);
  };

  const handleSelectEnquiryCustomer = (cust: QuickSearchCustomer | null) => {
    setSelectedEnquiryCustomer(cust);
    if (!cust) return;
    setEnquiryName(cust.fullName);
    setEnquiryPhoneCode(cust.phoneCountryCode || '+91');
    setEnquiryPhone(cust.phoneNumber);
    setEnquiryEmail(cust.email || '');
    if (cust.mealPreference) setFlightMeal(cust.mealPreference);
    if (cust.wheelchairRequired) setFlightWheelchair(true);
    const parts = cust.fullName.trim().split(/\s+/);
    setFlightPassengers((prev) => {
      const next = [...prev];
      if (next[0]) {
        next[0] = {
          ...next[0],
          firstName: next[0].firstName || parts[0] || '',
          lastName: next[0].lastName || parts.slice(1).join(' ') || '',
          mealPreference: next[0].mealPreference || cust.mealPreference || '',
          frequentFlyerAirline: next[0].frequentFlyerAirline || cust.frequentFlyerAirline || '',
          frequentFlyerNumber: next[0].frequentFlyerNumber || cust.frequentFlyerNumber || '',
          specialAssistance: next[0].specialAssistance || cust.specialAssistance || '',
          wheelchairRequired: next[0].wheelchairRequired || Boolean(cust.wheelchairRequired),
        };
      }
      return next;
    });
  };

  // Submit Quick Enquiry
  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquiryName.trim() || !enquiryPhone.trim()) {
      setErrorMessage('Full name and mobile number are required.');
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      let res: any;
      if (enquiryService === 'FLIGHT') {
        if (!flightOrigin.trim() || !flightDest.trim() || !flightDepartDate) {
          setErrorMessage('Origin airport, destination airport, and departure date are required.');
          setLoading(false);
          return;
        }
        if (flightTripType === 'ROUND_TRIP' && !flightReturnDate) {
          setErrorMessage('Return date is required for round-trip flight enquiries.');
          setLoading(false);
          return;
        }
        const segments = [
          {
            originAirport: flightOrigin.trim(),
            destinationAirport: flightDest.trim(),
            departureDate: flightDepartDate,
          },
          ...(flightTripType === 'MULTI_CITY' ? extraSegments.filter((s) => s.originAirport && s.destinationAirport && s.departureDate) : []),
        ];
        res = await createAdminFlightEnquiryAction({
          selectedCustomerId: selectedEnquiryCustomer?.id || null,
          fullName: enquiryName.trim(),
          email: enquiryEmail.trim() || undefined,
          phoneCountryCode: enquiryPhoneCode || '+91',
          phoneNumber: enquiryPhone.trim(),
          tripType: flightTripType,
          cabinClass: flightCabin,
          adultsCount: flightAdults,
          childrenCount: flightChildren,
          infantsCount: flightInfants,
          segments,
          returnDate: flightTripType === 'ROUND_TRIP' ? flightReturnDate : undefined,
          mealPreference: flightMeal.trim() || undefined,
          wheelchairRequired: flightWheelchair,
          specialRequirements: enquiryNotes.trim() || undefined,
          passengers: flightPassengers.filter((p) => p.firstName.trim() || p.lastName.trim() || p.passportNumber?.trim() || p.panNumber?.trim()),
          savePrimaryToTravelWallet: saveToTravelWallet,
        });
      } else if (enquiryService === 'PACKAGE') {
        res = await submitPackageEnquiry({
          fullName: enquiryName.trim(),
          email: enquiryEmail.trim() || undefined,
          phoneCountryCode: '+91',
          phoneNumber: enquiryPhone.trim(),
          packageSlug: 'custom-package',
          packageTitle: enquiryDest.trim() || 'Custom Holiday Inquiry',
          destination: enquiryDest.trim() || 'Custom Destination',
          preferredTravelDate: enquiryDate || new Date().toISOString().split('T')[0],
          adultsCount: parseInt(enquiryPax) || 2,
          childrenWithBedCount: 0,
          childrenNoBedCount: 0,
          infantsCount: 0,
          hotelTier: 'DELUXE',
          specialRequests: enquiryNotes.trim() || undefined,
        });
      } else {
        res = await submitVisaEnquiry({
          fullName: enquiryName.trim(),
          email: enquiryEmail.trim() || undefined,
          phoneCountryCode: '+91',
          phoneNumber: enquiryPhone.trim(),
          destinationCountry: enquiryDest.trim() || 'UAE',
          visaType: 'TOURIST',
          preferredTravelDate: enquiryDate || undefined,
          applicantsCount: parseInt(enquiryPax) || 1,
          specialNotes: enquiryNotes.trim() || undefined,
        });
      }
      if (!res?.success) {
        setErrorMessage(res?.error || 'Failed to record enquiry.');
        return;
      }
      setSuccessMessage(`Enquiry recorded (${res.referenceId || 'Saved'})!`);
      setTimeout(() => {
        onClose();
        router.refresh();
      }, 1200);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to submit enquiry.');
    } finally {
      setLoading(false);
    }
  };

  // Submit Quick Follow-up
  const handleFollowUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!followUpDate || !followUpNotes) {
      setErrorMessage('Follow-up date and reminder notes are required.');
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await createUnifiedFollowUpAction({
        leadId: followUpLeadId || undefined,
        title: followUpCustomerName ? `Follow-up: ${followUpCustomerName}` : 'Scheduled Follow-Up',
        dueDate: followUpDate,
        notes: `${followUpCustomerName ? `[${followUpCustomerName}] ` : ''}${followUpNotes} [Channel: CALL]`.trim(),
      });
      if (!res?.success) {
        setErrorMessage(res?.error || 'Failed to schedule follow-up.');
        return;
      }
      setSuccessMessage('Follow-up scheduled successfully!');
      setTimeout(() => {
        onClose();
        router.refresh();
      }, 1200);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to schedule follow-up.');
    } finally {
      setLoading(false);
    }
  };

  // Submit Quick Payment
  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentBookingId || !paymentAmount) {
      setErrorMessage('Booking Reference and Payment Amount are required.');
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      await recordPaymentAction({
        bookingId: paymentBookingId,
        amountInr: parseFloat(paymentAmount),
        paymentMethod: (paymentMethod as any) || 'UPI',
        bankTransactionRef: paymentRef || `TXN-${Date.now()}`,
        recordedByUserId: currentUser.id,
      });
      setSuccessMessage('Payment logged successfully in financial ledger!');
      setTimeout(() => {
        onClose();
        router.refresh();
      }, 1200);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to record payment.');
    } finally {
      setLoading(false);
    }
  };

  // Submit Quick Booking
  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingCustomerName || !bookingPhone || !bookingTotal) {
      setErrorMessage('Customer Name, Phone, and Total Amount are required.');
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    try {
      const validService: 'FLIGHT' | 'PACKAGE' | 'VISA' | 'GENERAL' =
        bookingService === 'FLIGHT' || bookingService === 'PACKAGE' || bookingService === 'VISA'
          ? bookingService
          : 'GENERAL';

      await createManualBookingAction({
        customerId: `cust_${Date.now()}`,
        serviceType: validService,
        managedByUserId: currentUser.id,
        travelStartDate: bookingDates || new Date().toISOString().slice(0, 10),
        travelEndDate: bookingDates || new Date().toISOString().slice(0, 10),
        totalAmountInr: parseFloat(bookingTotal),
        initialPaidAmountInr: parseFloat(bookingPaid || '0'),
      });
      setSuccessMessage('Booking reservation created successfully!');
      setTimeout(() => {
        onClose();
        router.refresh();
      }, 1200);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to create booking.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#153650]/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-[#FFFFFF] border border-[#E5E8ED] w-full max-w-2xl shadow-2xl rounded-none flex flex-col max-h-[90vh] overflow-hidden select-none">
        {/* Modal Header */}
        <div className="h-14 px-5 border-b border-[#E5E8ED] flex items-center justify-between shrink-0 bg-[#F8FAFC]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 bg-[#153650] text-[#E9B95E] flex items-center justify-center rounded-none font-bold text-sm">
              +
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#153650] uppercase tracking-wider font-headline">
                Quick Actions Workspace
              </h3>
              <p className="text-[11px] text-[#718096]">
                Fast entry for enquiries, bookings, follow-ups & payments
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center text-[#718096] hover:text-[#153650] hover:bg-[#E5E8ED] rounded-none transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Action Tabs Bar */}
        <div className="flex items-center border-b border-[#E5E8ED] bg-[#FFFFFF] px-3 overflow-x-auto crm-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => { setActiveTab('enquiry'); resetForm(); }}
            className={`flex items-center gap-2 px-3 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'enquiry'
                ? 'border-[#24689B] text-[#24689B] bg-[#F7F8FA]'
                : 'border-transparent text-[#667085] hover:text-[#153650]'
            }`}
          >
            <PlusCircle size={14} />
            <span>New Enquiry</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('booking'); resetForm(); }}
            className={`flex items-center gap-2 px-3 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'booking'
                ? 'border-[#24689B] text-[#24689B] bg-[#F7F8FA]'
                : 'border-transparent text-[#667085] hover:text-[#153650]'
            }`}
          >
            <BookmarkCheck size={14} />
            <span>Create Booking</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('followup'); resetForm(); }}
            className={`flex items-center gap-2 px-3 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'followup'
                ? 'border-[#24689B] text-[#24689B] bg-[#F7F8FA]'
                : 'border-transparent text-[#667085] hover:text-[#153650]'
            }`}
          >
            <Clock size={14} />
            <span>Schedule Follow-up</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('payment'); resetForm(); }}
            className={`flex items-center gap-2 px-3 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
              activeTab === 'payment'
                ? 'border-[#24689B] text-[#24689B] bg-[#F7F8FA]'
                : 'border-transparent text-[#667085] hover:text-[#153650]'
            }`}
          >
            <CreditCard size={14} />
            <span>Record Payment</span>
          </button>
        </div>

        {/* Feedback Messages */}
        {successMessage && (
          <div className="mx-5 mt-4 p-3 bg-[#DEF7EC] border border-[#BCF0DA] text-[#03543F] text-xs flex items-center gap-2 rounded-none">
            <CheckCircle2 size={16} className="shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}
        {errorMessage && (
          <div className="mx-5 mt-4 p-3 bg-[#FEE2E2] border border-[#FECACA] text-[#991B1B] text-xs flex items-center gap-2 rounded-none">
            <AlertCircle size={16} className="shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Form Body Viewport */}
        <div className="p-5 overflow-y-auto crm-scrollbar flex-1">
          {/* TAB 1: NEW ENQUIRY */}
          {activeTab === 'enquiry' && (
            <form onSubmit={handleEnquirySubmit} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold uppercase text-[#718096] mb-1.5">
                  Travel Service Category
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setEnquiryService('FLIGHT')}
                    className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold border rounded-none transition-colors ${
                      enquiryService === 'FLIGHT'
                        ? 'border-[#24689B] bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'border-[#E5E8ED] bg-[#FFFFFF] text-[#667085] hover:bg-[#F9FAFB]'
                    }`}
                  >
                    <Plane size={13} />
                    <span>Flight</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnquiryService('PACKAGE')}
                    className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold border rounded-none transition-colors ${
                      enquiryService === 'PACKAGE'
                        ? 'border-[#C58A27] bg-[#FEF6E6] text-[#8F6111]'
                        : 'border-[#E5E8ED] bg-[#FFFFFF] text-[#667085] hover:bg-[#F9FAFB]'
                    }`}
                  >
                    <Compass size={13} />
                    <span>Tour Package</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEnquiryService('VISA')}
                    className={`flex items-center justify-center gap-1.5 py-2 text-xs font-semibold border rounded-none transition-colors ${
                      enquiryService === 'VISA'
                        ? 'border-[#15803D] bg-[#F0FDF4] text-[#15803D]'
                        : 'border-[#E5E8ED] bg-[#FFFFFF] text-[#667085] hover:bg-[#F9FAFB]'
                    }`}
                  >
                    <Stamp size={13} />
                    <span>Visa Assistance</span>
                  </button>
                </div>
              </div>

              <CustomerQuickSearch
                selectedCustomer={selectedEnquiryCustomer}
                onSelect={handleSelectEnquiryCustomer}
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Customer Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={enquiryName}
                    onChange={(e) => setEnquiryName(e.target.value)}
                    placeholder="e.g. Rajesh Shah"
                    className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Mobile / WhatsApp *
                  </label>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={enquiryPhoneCode}
                      onChange={(e) => setEnquiryPhoneCode(e.target.value)}
                      className="w-14 h-9 px-2 text-xs font-mono bg-[#F8FAFC] border border-[#E5E8ED] text-[#172B45] rounded-none"
                    />
                    <input
                      type="tel"
                      required
                      value={enquiryPhone}
                      onChange={(e) => setEnquiryPhone(e.target.value)}
                      placeholder="98250 12345"
                      className="flex-1 h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Customer Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={enquiryEmail}
                    onChange={(e) => setEnquiryEmail(e.target.value)}
                    placeholder="rajesh@example.com"
                    className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none"
                  />
                </div>
              </div>

              {enquiryService === 'FLIGHT' ? (
                <div className="space-y-3 border border-[#E5E8ED] bg-[#FAFBFD] p-3.5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-[#153650] mb-1">Trip Type *</label>
                      <select
                        value={flightTripType}
                        onChange={(e) => setFlightTripType(e.target.value as any)}
                        className="w-full h-9 px-2 text-xs bg-white border border-[#E5E8ED] rounded-none"
                      >
                        <option value="ONE_WAY">One Way</option>
                        <option value="ROUND_TRIP">Round Trip</option>
                        <option value="MULTI_CITY">Multi-City</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#153650] mb-1">Cabin Class *</label>
                      <select
                        value={flightCabin}
                        onChange={(e) => setFlightCabin(e.target.value as any)}
                        className="w-full h-9 px-2 text-xs bg-white border border-[#E5E8ED] rounded-none"
                      >
                        <option value="ECONOMY">Economy</option>
                        <option value="PREMIUM_ECONOMY">Premium Economy</option>
                        <option value="BUSINESS">Business</option>
                        <option value="FIRST">First Class</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#153650] mb-1">Adults</label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={flightAdults}
                        onChange={(e) => setFlightAdults(Number(e.target.value) || 1)}
                        className="w-full h-9 px-2 text-xs bg-white border border-[#E5E8ED] rounded-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label className="block text-[11px] font-bold text-[#153650] mb-1">Child</label>
                        <input
                          type="number"
                          min={0}
                          max={10}
                          value={flightChildren}
                          onChange={(e) => setFlightChildren(Number(e.target.value) || 0)}
                          className="w-full h-9 px-2 text-xs bg-white border border-[#E5E8ED] rounded-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#153650] mb-1">Infant</label>
                        <input
                          type="number"
                          min={0}
                          max={5}
                          value={flightInfants}
                          onChange={(e) => setFlightInfants(Number(e.target.value) || 0)}
                          className="w-full h-9 px-2 text-xs bg-white border border-[#E5E8ED] rounded-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-[#153650] mb-1">Origin Airport *</label>
                      <input
                        type="text"
                        required
                        value={flightOrigin}
                        onChange={(e) => setFlightOrigin(e.target.value)}
                        placeholder="e.g. AMD - Ahmedabad"
                        className="w-full h-9 px-2.5 text-xs bg-white border border-[#E5E8ED] rounded-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#153650] mb-1">Destination Airport *</label>
                      <input
                        type="text"
                        required
                        value={flightDest}
                        onChange={(e) => setFlightDest(e.target.value)}
                        placeholder="e.g. LHR - London"
                        className="w-full h-9 px-2.5 text-xs bg-white border border-[#E5E8ED] rounded-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#153650] mb-1">Departure Date *</label>
                      <input
                        type="date"
                        required
                        value={flightDepartDate}
                        onChange={(e) => setFlightDepartDate(e.target.value)}
                        className="w-full h-9 px-2 text-xs bg-white border border-[#E5E8ED] rounded-none"
                      />
                    </div>
                    {flightTripType === 'ROUND_TRIP' && (
                      <div>
                        <label className="block text-[11px] font-bold text-[#153650] mb-1">Return Date *</label>
                        <input
                          type="date"
                          required
                          value={flightReturnDate}
                          onChange={(e) => setFlightReturnDate(e.target.value)}
                          className="w-full h-9 px-2 text-xs bg-white border border-[#E5E8ED] rounded-none"
                        />
                      </div>
                    )}
                  </div>

                  {flightTripType === 'MULTI_CITY' && (
                    <div className="space-y-2 pt-1">
                      {extraSegments.map((seg, idx) => (
                        <div key={idx} className="grid grid-cols-3 gap-2">
                          <input
                            type="text"
                            placeholder="From Airport"
                            value={seg.originAirport}
                            onChange={(e) => {
                              const next = [...extraSegments];
                              next[idx].originAirport = e.target.value;
                              setExtraSegments(next);
                            }}
                            className="h-8 px-2 text-xs bg-white border border-[#E5E8ED]"
                          />
                          <input
                            type="text"
                            placeholder="To Airport"
                            value={seg.destinationAirport}
                            onChange={(e) => {
                              const next = [...extraSegments];
                              next[idx].destinationAirport = e.target.value;
                              setExtraSegments(next);
                            }}
                            className="h-8 px-2 text-xs bg-white border border-[#E5E8ED]"
                          />
                          <input
                            type="date"
                            value={seg.departureDate}
                            onChange={(e) => {
                              const next = [...extraSegments];
                              next[idx].departureDate = e.target.value;
                              setExtraSegments(next);
                            }}
                            className="h-8 px-2 text-xs bg-white border border-[#E5E8ED]"
                          />
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          setExtraSegments((prev) => [
                            ...prev,
                            { originAirport: '', destinationAirport: '', departureDate: flightDepartDate },
                          ])
                        }
                        className="text-[11px] font-bold text-[#24689B] hover:underline"
                      >
                        + Add Multi-City Segment
                      </button>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                    <div>
                      <label className="block text-[11px] font-bold text-[#153650] mb-1">Meal Preference</label>
                      <input
                        type="text"
                        value={flightMeal}
                        onChange={(e) => setFlightMeal(e.target.value)}
                        placeholder="e.g. Vegetarian (VGML) / Jain"
                        className="w-full h-9 px-2.5 text-xs bg-white border border-[#E5E8ED] rounded-none"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-xs font-semibold text-[#153650] pt-4 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={flightWheelchair}
                        onChange={(e) => setFlightWheelchair(e.target.checked)}
                      />
                      <span>Wheelchair / Special Mobility Assistance</span>
                    </label>
                  </div>

                  {/* Passenger Details */}
                  <div className="border-t border-[#E5E8ED] pt-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setShowPassengerDetails((v) => !v)}
                        className="text-[11px] font-bold uppercase tracking-wider text-[#24689B] hover:underline"
                      >
                        {showPassengerDetails ? '▼' : '▶'} Passenger Details ({flightPassengers.length})
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFlightPassengers((prev) => [
                            ...prev,
                            {
                              title: 'Mr',
                              gender: 'Male',
                              firstName: '',
                              lastName: '',
                              dateOfBirth: '',
                              passportNumber: '',
                              passportExpiry: '',
                              issuingCountry: 'India',
                              panNumber: '',
                              mealPreference: flightMeal,
                              frequentFlyerAirline: '',
                              frequentFlyerNumber: '',
                              specialAssistance: '',
                              wheelchairRequired: false,
                            },
                          ])
                        }
                        className="text-[11px] font-bold text-[#168653] hover:underline"
                      >
                        + Add Passenger
                      </button>
                    </div>

                    {showPassengerDetails && (
                      <div className="space-y-2.5">
                        {flightPassengers.map((pax, idx) => (
                          <div key={idx} className="p-2.5 bg-white border border-[#E5E8ED] space-y-2">
                            <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[#718096]">
                              <span>Passenger {idx + 1}</span>
                              {flightPassengers.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => setFlightPassengers((prev) => prev.filter((_, i) => i !== idx))}
                                  className="text-[#D54747] hover:underline"
                                >
                                  Remove
                                </button>
                              )}
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              <select
                                value={pax.title || 'Mr'}
                                onChange={(e) => {
                                  const next = [...flightPassengers];
                                  next[idx] = { ...next[idx], title: e.target.value };
                                  setFlightPassengers(next);
                                }}
                                className="h-8 px-2 text-xs border border-[#E5E8ED]"
                              >
                                <option value="Mr">Mr</option>
                                <option value="Mrs">Mrs</option>
                                <option value="Ms">Ms</option>
                                <option value="Master">Master</option>
                                <option value="Miss">Miss</option>
                              </select>
                              <select
                                value={pax.gender || 'Male'}
                                onChange={(e) => {
                                  const next = [...flightPassengers];
                                  next[idx] = { ...next[idx], gender: e.target.value };
                                  setFlightPassengers(next);
                                }}
                                className="h-8 px-2 text-xs border border-[#E5E8ED]"
                              >
                                <option value="Male">Male</option>
                                <option value="Female">Female</option>
                                <option value="Other">Other</option>
                              </select>
                              <input
                                type="text"
                                placeholder="First Name"
                                value={pax.firstName}
                                onChange={(e) => {
                                  const next = [...flightPassengers];
                                  next[idx] = { ...next[idx], firstName: e.target.value };
                                  setFlightPassengers(next);
                                }}
                                className="h-8 px-2 text-xs border border-[#E5E8ED]"
                              />
                              <input
                                type="text"
                                placeholder="Last Name"
                                value={pax.lastName}
                                onChange={(e) => {
                                  const next = [...flightPassengers];
                                  next[idx] = { ...next[idx], lastName: e.target.value };
                                  setFlightPassengers(next);
                                }}
                                className="h-8 px-2 text-xs border border-[#E5E8ED]"
                              />
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              <input
                                type="date"
                                title="Date of Birth"
                                value={pax.dateOfBirth || ''}
                                onChange={(e) => {
                                  const next = [...flightPassengers];
                                  next[idx] = { ...next[idx], dateOfBirth: e.target.value };
                                  setFlightPassengers(next);
                                }}
                                className="h-8 px-2 text-xs border border-[#E5E8ED]"
                              />
                              <input
                                type="text"
                                placeholder="Passport No."
                                value={pax.passportNumber || ''}
                                onChange={(e) => {
                                  const next = [...flightPassengers];
                                  next[idx] = { ...next[idx], passportNumber: e.target.value };
                                  setFlightPassengers(next);
                                }}
                                className="h-8 px-2 text-xs font-mono border border-[#E5E8ED]"
                              />
                              <input
                                type="date"
                                title="Passport Expiry"
                                value={pax.passportExpiry || ''}
                                onChange={(e) => {
                                  const next = [...flightPassengers];
                                  next[idx] = { ...next[idx], passportExpiry: e.target.value };
                                  setFlightPassengers(next);
                                }}
                                className="h-8 px-2 text-xs border border-[#E5E8ED]"
                              />
                              <input
                                type="text"
                                placeholder="PAN (e.g. ABCDE1234F)"
                                value={pax.panNumber || ''}
                                onChange={(e) => {
                                  const next = [...flightPassengers];
                                  next[idx] = { ...next[idx], panNumber: e.target.value.toUpperCase() };
                                  setFlightPassengers(next);
                                }}
                                className="h-8 px-2 text-xs font-mono border border-[#E5E8ED]"
                              />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input
                                type="text"
                                placeholder="Frequent Flyer Airline"
                                value={pax.frequentFlyerAirline || ''}
                                onChange={(e) => {
                                  const next = [...flightPassengers];
                                  next[idx] = { ...next[idx], frequentFlyerAirline: e.target.value };
                                  setFlightPassengers(next);
                                }}
                                className="h-8 px-2 text-xs border border-[#E5E8ED]"
                              />
                              <input
                                type="text"
                                placeholder="Frequent Flyer Number"
                                value={pax.frequentFlyerNumber || ''}
                                onChange={(e) => {
                                  const next = [...flightPassengers];
                                  next[idx] = { ...next[idx], frequentFlyerNumber: e.target.value };
                                  setFlightPassengers(next);
                                }}
                                className="h-8 px-2 text-xs font-mono border border-[#E5E8ED]"
                              />
                              <input
                                type="text"
                                placeholder="Special Assistance / Seat"
                                value={pax.specialAssistance || ''}
                                onChange={(e) => {
                                  const next = [...flightPassengers];
                                  next[idx] = { ...next[idx], specialAssistance: e.target.value };
                                  setFlightPassengers(next);
                                }}
                                className="h-8 px-2 text-xs border border-[#E5E8ED]"
                              />
                            </div>
                          </div>
                        ))}
                        <label className="flex items-center gap-2 text-[11px] font-semibold text-[#153650] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={saveToTravelWallet}
                            onChange={(e) => setSaveToTravelWallet(e.target.checked)}
                          />
                          <span>Encrypt &amp; save primary passenger Passport / PAN to Customer Travel Wallet</span>
                        </label>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#153650] mb-1">
                      Destination / Route
                    </label>
                    <input
                      type="text"
                      value={enquiryDest}
                      onChange={(e) => setEnquiryDest(e.target.value)}
                      placeholder="e.g. Dubai, Kerala, Singapore"
                      className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#153650] mb-1">
                      Travel Date
                    </label>
                    <input
                      type="date"
                      value={enquiryDate}
                      onChange={(e) => setEnquiryDate(e.target.value)}
                      className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#153650] mb-1">
                      Passengers / Count
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={enquiryPax}
                      onChange={(e) => setEnquiryPax(e.target.value)}
                      className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#153650] mb-1">
                  Special Notes or Requirements
                </label>
                <textarea
                  rows={2}
                  value={enquiryNotes}
                  onChange={(e) => setEnquiryNotes(e.target.value)}
                  placeholder="Meal preferences, budget, hotel star category..."
                  className="w-full p-2.5 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B] resize-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-[#E5E8ED]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold border border-[#E5E8ED] text-[#667085] hover:bg-[#F9FAFB] rounded-none"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 text-xs font-bold bg-[#153650] text-[#FFFFFF] hover:bg-[#24689B] rounded-none flex items-center gap-1.5 transition-colors"
                >
                  {loading ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                  <span>Register Enquiry</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: CREATE BOOKING */}
          {activeTab === 'booking' && (
            <form onSubmit={handleBookingSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Customer Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={bookingCustomerName}
                    onChange={(e) => setBookingCustomerName(e.target.value)}
                    placeholder="e.g. Anita Desai"
                    className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Customer Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    value={bookingPhone}
                    onChange={(e) => setBookingPhone(e.target.value)}
                    placeholder="e.g. +91 99090 12345"
                    className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Primary Service
                  </label>
                  <select
                    value={bookingService}
                    onChange={(e) => setBookingService(e.target.value as any)}
                    className="w-full h-9 px-2 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                  >
                    <option value="PACKAGE">Tour Package</option>
                    <option value="FLIGHT">Flight Ticket</option>
                    <option value="HOTEL">Hotel Accommodation</option>
                    <option value="VISA">Visa Process</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Total Amount (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    value={bookingTotal}
                    onChange={(e) => setBookingTotal(e.target.value)}
                    placeholder="e.g. 85000"
                    className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Initial Payment (₹)
                  </label>
                  <input
                    type="number"
                    value={bookingPaid}
                    onChange={(e) => setBookingPaid(e.target.value)}
                    placeholder="e.g. 25000"
                    className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#153650] mb-1">
                  Travel Dates / Details
                </label>
                <input
                  type="text"
                  value={bookingDates}
                  onChange={(e) => setBookingDates(e.target.value)}
                  placeholder="e.g. 15 Dec 2026 - 22 Dec 2026 (Kerala 7D/6N)"
                  className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-[#E5E8ED]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold border border-[#E5E8ED] text-[#667085] hover:bg-[#F9FAFB] rounded-none"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 text-xs font-bold bg-[#153650] text-[#FFFFFF] hover:bg-[#24689B] rounded-none flex items-center gap-1.5 transition-colors"
                >
                  {loading ? <Loader2 size={13} className="animate-spin" /> : <BookmarkCheck size={13} />}
                  <span>Confirm Booking</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: SCHEDULE FOLLOW-UP */}
          {activeTab === 'followup' && (
            <form onSubmit={handleFollowUpSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Customer Name / Reference
                  </label>
                  <input
                    type="text"
                    value={followUpCustomerName}
                    onChange={(e) => setFollowUpCustomerName(e.target.value)}
                    placeholder="e.g. Nilesh Patel"
                    className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Scheduled Date & Time *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#153650] mb-1">
                  Follow-up Reminder Notes *
                </label>
                <textarea
                  rows={3}
                  required
                  value={followUpNotes}
                  onChange={(e) => setFollowUpNotes(e.target.value)}
                  placeholder="Call to finalize flight timing, confirm visa documentation status..."
                  className="w-full p-2.5 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B] resize-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-[#E5E8ED]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold border border-[#E5E8ED] text-[#667085] hover:bg-[#F9FAFB] rounded-none"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 text-xs font-bold bg-[#153650] text-[#FFFFFF] hover:bg-[#24689B] rounded-none flex items-center gap-1.5 transition-colors"
                >
                  {loading ? <Loader2 size={13} className="animate-spin" /> : <Clock size={13} />}
                  <span>Schedule Reminder</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 4: RECORD PAYMENT */}
          {activeTab === 'payment' && (
            <form onSubmit={handlePaymentSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Booking Reference ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={paymentBookingId}
                    onChange={(e) => setPaymentBookingId(e.target.value)}
                    placeholder="e.g. BK-2026-1049"
                    className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Payment Amount (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    placeholder="e.g. 50000"
                    className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Payment Method
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as any)}
                    className="w-full h-9 px-2 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                  >
                    <option value="BANK_TRANSFER">NEFT / RTGS / IMPS Bank Transfer</option>
                    <option value="UPI">UPI / QR Code</option>
                    <option value="CREDIT_CARD">Credit / Debit Card</option>
                    <option value="CASH">Cash at Anand HQ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Transaction / Bank Reference
                  </label>
                  <input
                    type="text"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="e.g. UTR1234567890 / Cash Receipt 44"
                    className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B] font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-[#E5E8ED]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold border border-[#E5E8ED] text-[#667085] hover:bg-[#F9FAFB] rounded-none"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 text-xs font-bold bg-[#153650] text-[#FFFFFF] hover:bg-[#24689B] rounded-none flex items-center gap-1.5 transition-colors"
                >
                  {loading ? <Loader2 size={13} className="animate-spin" /> : <CreditCard size={13} />}
                  <span>Record Transaction</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

