'use client';

import React, { useState, useRef, useEffect } from 'react';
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
  Upload,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import { FLIGHT_MEAL_OPTIONS } from '@/lib/config/flight-options';
import { VISA_COUNTRIES } from '@/lib/config/visa-options';
import { useCrm } from '@/components/crm/CrmContext';
import { createFollowUpAction as createUnifiedFollowUpAction } from '@/app/actions/crm-unified';
import {
  createManualBookingAction,
  getCustomerEnquiriesForBookingAction,
  recordPaymentAction,
} from '@/app/actions/phase3';
import { submitPackageEnquiry, submitVisaEnquiry } from '@/app/actions/enquiries';
import { createAdminFlightEnquiryAction, AdminFlightPassengerInput } from '@/app/actions/admin-flight-enquiry';
import CustomerQuickSearch, { QuickSearchCustomer } from '@/components/crm/CustomerQuickSearch';
import AirportAutocomplete from '@/components/AirportAutocomplete';
import { extractPassportFromDocument, validatePassportFile } from '@/lib/ocr/passport-ocr';
import FlightQuotationBuilder, {
  createDefaultFlightOption,
} from '@/components/admin/quotations/FlightQuotationBuilder';
import type { FlightQuotationDetails } from '@/lib/crm/types';

function extractAirportIata(val: string): string {
  const s = (val || '').trim().toUpperCase();
  if (!s) return '';
  const paren = s.match(/\(([A-Z]{3})\)/);
  if (paren) return paren[1];
  const prefix = s.match(/^([A-Z]{3})(?:\s*-|\s+|$)/);
  if (prefix) return prefix[1];
  return s;
}

function isoToDmy(iso?: string): string {
  if (!iso) return '';
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function IndianDateField({
  label,
  valueIso,
  onChangeIso,
}: {
  label: string;
  valueIso: string;
  onChangeIso: (iso: string) => void;
}) {
  const [text, setText] = useState(() => isoToDmy(valueIso));

  useEffect(() => {
    setText(isoToDmy(valueIso));
  }, [valueIso]);

  const handleTextChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    let formatted = digits;
    if (digits.length > 4) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    } else if (digits.length > 2) {
      formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    }
    setText(formatted);
    if (digits.length === 8) {
      const dd = parseInt(digits.slice(0, 2), 10);
      const mm = parseInt(digits.slice(2, 4), 10);
      const yyyy = parseInt(digits.slice(4, 8), 10);
      if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31 && yyyy >= 1900 && yyyy <= 2100) {
        onChangeIso(`${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`);
      }
    } else if (digits.length === 0) {
      onChangeIso('');
    }
  };

  return (
    <div>
      <label className="block text-[10px] font-bold uppercase tracking-wider text-[#718096] mb-1">
        {label}
      </label>
      <input
        type="text"
        inputMode="numeric"
        placeholder="DD/MM/YYYY"
        value={text}
        onChange={(e) => handleTextChange(e.target.value)}
        className="w-full h-8 px-2 text-xs font-mono border border-[#E5E8ED] bg-white"
      />
    </div>
  );
}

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
  const todayStr = new Date().toISOString().split('T')[0];
  const enquiryNameRef = useRef<HTMLInputElement | null>(null);
  const enquiryPhoneRef = useRef<HTMLInputElement | null>(null);
  const enquiryEmailRef = useRef<HTMLInputElement | null>(null);
  const flightOriginRef = useRef<HTMLInputElement | null>(null);
  const flightDestRef = useRef<HTMLInputElement | null>(null);
  const flightDepartRef = useRef<HTMLInputElement | null>(null);
  const flightReturnRef = useRef<HTMLInputElement | null>(null);
  const [dateNotice, setDateNotice] = useState<string | null>(null);
  const [passportUploads, setPassportUploads] = useState<
    Record<
      number,
      {
        fileName: string;
        kind: 'image' | 'pdf';
        previewUrl?: string;
        scanning: boolean;
        progress: number;
        statusText: string;
        error?: string;
        warning?: string;
      }
    >
  >({});

  useEffect(() => {
    return () => {
      Object.values(passportUploads).forEach((u) => {
        if (u?.previewUrl) URL.revokeObjectURL(u.previewUrl);
      });
    };
  }, [passportUploads]);

  const [flightCabin, setFlightCabin] = useState<'ECONOMY' | 'PREMIUM_ECONOMY' | 'BUSINESS' | 'FIRST'>('ECONOMY');
  const [flightOrigin, setFlightOrigin] = useState('AMD');
  const [flightDest, setFlightDest] = useState('');
  const [airportNotice, setAirportNotice] = useState<string | null>(null);
  const [flightDepartDate, setFlightDepartDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [flightReturnDate, setFlightReturnDate] = useState('');
  const [flightDepFlex, setFlightDepFlex] = useState<number>(0);
  const [flightRetFlex, setFlightRetFlex] = useState<number>(0);
  const [extraSegments, setExtraSegments] = useState<Array<{ originAirport: string; destinationAirport: string; departureDate: string }>>([]);
  const [flightAdults, setFlightAdults] = useState(1);
  const [flightAdultsOtherMode, setFlightAdultsOtherMode] = useState(false);
  const [flightChildren, setFlightChildren] = useState(0);
  const [flightInfants, setFlightInfants] = useState(0);
  const [flightMeal, setFlightMeal] = useState('NO_PREFERENCE');
  const submittingRef = useRef(false);
  const enquiryIdemKeyRef = useRef<string>('');
  const [flightWheelchair, setFlightWheelchair] = useState(false);
  const [showPassengerDetails, setShowPassengerDetails] = useState(true);
  const [showAdvancedItinerary, setShowAdvancedItinerary] = useState(false);
  const [quickFlightDetails, setQuickFlightDetails] = useState<FlightQuotationDetails>(() => ({
    tripType: 'ONE_WAY',
    adultsCount: 1,
    childrenCount: 0,
    infantsCount: 0,
    currency: 'INR',
    quotationDate: new Date().toISOString().split('T')[0],
    options: [createDefaultFlightOption(0, 1, 0, 0, true)],
  }));
  const [saveToTravelWallet, setSaveToTravelWallet] = useState(true);

  // Visa Assistance fields (reusing VISA_COUNTRIES from public /visa)
  const [visaCountry, setVisaCountry] = useState(VISA_COUNTRIES[0]?.country || 'Canada');
  const [visaOtherCountry, setVisaOtherCountry] = useState('');
  const [visaCountrySearch, setVisaCountrySearch] = useState('');
  const [visaCategory, setVisaCategory] = useState<'TOURIST' | 'BUSINESS' | 'STUDENT' | 'TRANSIT' | 'MEDICAL' | 'WORK' | 'OTHER'>('TOURIST');
  const [visaType, setVisaType] = useState('');
  const [visaPassportStatus, setVisaPassportStatus] = useState<'ALL_VALID' | 'SOME_EXPIRED_OR_PENDING' | 'APPLYING_FRESH'>('ALL_VALID');
  const [visaTravelPurpose, setVisaTravelPurpose] = useState('');
  const [flightPassengers, setFlightPassengers] = useState<AdminFlightPassengerInput[]>([
    {
      title: 'Mr',
      gender: 'Male',
      firstName: '',
      lastName: '',
      dateOfBirth: '',
      passportNumber: '',
      passportExpiry: '',
      passportIssueDate: '',
      placeOfIssue: '',
      nationality: '',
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
  const [selectedBookingCustomer, setSelectedBookingCustomer] = useState<QuickSearchCustomer | null>(null);
  const [customerEnquiries, setCustomerEnquiries] = useState<any[]>([]);
  const [loadingEnquiries, setLoadingEnquiries] = useState(false);
  const [selectedBookingEnquiryId, setSelectedBookingEnquiryId] = useState<string>('MANUAL');
  const [bookingCustomerName, setBookingCustomerName] = useState('');
  const [bookingPhone, setBookingPhone] = useState('');
  const [bookingEmail, setBookingEmail] = useState('');
  const [bookingService, setBookingService] = useState<'FLIGHT' | 'PACKAGE' | 'HOTEL' | 'VISA'>('PACKAGE');
  const [bookingRoute, setBookingRoute] = useState('');
  const [bookingStartDate, setBookingStartDate] = useState('');
  const [bookingEndDate, setBookingEndDate] = useState('');
  const [bookingPaxCount, setBookingPaxCount] = useState(1);
  const [bookingTotal, setBookingTotal] = useState('');
  const [bookingPaid, setBookingPaid] = useState('');
  const [bookingPaymentMethod, setBookingPaymentMethod] = useState<'UPI' | 'BANK_TRANSFER' | 'CARD' | 'CASH'>('UPI');
  const [bookingNotes, setBookingNotes] = useState('');
  const [createdBookingResult, setCreatedBookingResult] = useState<any | null>(null);
  const [bookingDates, setBookingDates] = useState('');

  if (!isOpen) return null;

  const resetForm = () => {
    setLoading(false);
    submittingRef.current = false;
    setSuccessMessage(null);
    setErrorMessage(null);
  };

  const clearEnquiryForm = (skipConfirm = false) => {
    const hasUnsaved =
      !successMessage &&
      Boolean(
        enquiryName.trim() ||
          enquiryPhone.trim() ||
          enquiryEmail.trim() ||
          enquiryDest.trim() ||
          enquiryNotes.trim() ||
          flightDest.trim() ||
          flightReturnDate.trim() ||
          visaTravelPurpose.trim()
      );
    if (!skipConfirm && hasUnsaved) {
      if (!window.confirm('Clear all entered enquiry fields? Previously saved records will not be affected.')) {
        return;
      }
    }
    const todayIso = new Date().toISOString().split('T')[0];
    setSelectedEnquiryCustomer(null);
    setEnquiryName('');
    setEnquiryPhoneCode('+91');
    setEnquiryPhone('');
    setEnquiryEmail('');
    setEnquiryDest('');
    setEnquiryDate('');
    setEnquiryPax('2');
    setEnquiryNotes('');
    setVisaCountry(VISA_COUNTRIES[0]?.country || 'Canada');
    setVisaOtherCountry('');
    setVisaCountrySearch('');
    setVisaCategory('TOURIST');
    setVisaType('');
    setVisaPassportStatus('ALL_VALID');
    setVisaTravelPurpose('');
    // Preserve active flightTripType so Return Date / Multi-City fields never disappear on Clear
    setFlightCabin('ECONOMY');
    setFlightOrigin('AMD');
    setFlightDest('');
    setAirportNotice(null);
    setDateNotice(null);
    setFlightDepartDate(todayIso);
    setFlightReturnDate('');
    setFlightDepFlex(0);
    setFlightRetFlex(0);
    setExtraSegments(
      flightTripType === 'MULTI_CITY'
        ? [{ originAirport: '', destinationAirport: '', departureDate: todayIso }]
        : []
    );
    setFlightAdults(1);
    setFlightAdultsOtherMode(false);
    setFlightChildren(0);
    setFlightInfants(0);
    setFlightMeal('NO_PREFERENCE');
    setFlightWheelchair(false);
    setQuickFlightDetails({
      tripType: flightTripType,
      adultsCount: 1,
      childrenCount: 0,
      infantsCount: 0,
      currency: 'INR',
      quotationDate: todayIso,
      options: [createDefaultFlightOption(0, 1, 0, 0, true)],
    });
    setPassportUploads({});
    setFlightPassengers([
      {
        title: 'Mr',
        gender: 'Male',
        firstName: '',
        lastName: '',
        dateOfBirth: '',
        passportNumber: '',
        passportExpiry: '',
        passportIssueDate: '',
        placeOfIssue: '',
        nationality: '',
        issuingCountry: 'India',
        panNumber: '',
        mealPreference: '',
        frequentFlyerAirline: '',
        frequentFlyerNumber: '',
        specialAssistance: '',
        wheelchairRequired: false,
      },
    ]);
    enquiryIdemKeyRef.current = '';
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const clearBookingForm = () => {
    if (!createdBookingResult && (bookingCustomerName.trim() || bookingPhone.trim() || bookingTotal.trim())) {
      if (!window.confirm('Clear all entered booking fields?')) return;
    }
    setSelectedBookingCustomer(null);
    setCustomerEnquiries([]);
    setSelectedBookingEnquiryId('MANUAL');
    setBookingCustomerName('');
    setBookingPhone('');
    setBookingEmail('');
    setBookingService('PACKAGE');
    setBookingRoute('');
    setBookingStartDate('');
    setBookingEndDate('');
    setBookingPaxCount(1);
    setBookingTotal('');
    setBookingPaid('');
    setBookingPaymentMethod('UPI');
    setBookingNotes('');
    setBookingDates('');
    setCreatedBookingResult(null);
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const clearFollowupForm = () => {
    setFollowUpLeadId('');
    setFollowUpCustomerName('');
    setFollowUpDate('');
    setFollowUpNotes('');
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const clearPaymentForm = () => {
    setPaymentBookingId('');
    setPaymentAmount('');
    setPaymentMethod('BANK_TRANSFER');
    setPaymentRef('');
    setErrorMessage(null);
    setSuccessMessage(null);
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

  const focusInvalidField = (ref: React.RefObject<HTMLInputElement | null>, message: string) => {
    setErrorMessage(message);
    if (ref.current) {
      ref.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
      ref.current.focus();
    }
  };

  const handlePassportFileSelect = async (idx: number, file: File | null) => {
    if (!file) return;
    const check = validatePassportFile(file);
    if (!check.valid || !check.kind) {
      setPassportUploads((prev) => ({
        ...prev,
        [idx]: {
          fileName: file.name,
          kind: 'image',
          scanning: false,
          progress: 0,
          statusText: '',
          error: check.error || 'Unsupported file format.',
        },
      }));
      return;
    }

    const oldPreview = passportUploads[idx]?.previewUrl;
    if (oldPreview) URL.revokeObjectURL(oldPreview);

    const previewUrl = check.kind === 'image' ? URL.createObjectURL(file) : undefined;
    setPassportUploads((prev) => ({
      ...prev,
      [idx]: {
        fileName: file.name,
        kind: check.kind!,
        previewUrl,
        scanning: true,
        progress: 5,
        statusText: 'Preparing passport scan...',
      },
    }));

    const result = await extractPassportFromDocument(file, (progress, statusText) => {
      setPassportUploads((prev) => ({
        ...prev,
        [idx]: {
          ...(prev[idx] || { fileName: file.name, kind: check.kind!, previewUrl }),
          scanning: true,
          progress,
          statusText,
        },
      }));
    });

    if (!result.success) {
      setPassportUploads((prev) => ({
        ...prev,
        [idx]: {
          ...(prev[idx] || { fileName: file.name, kind: check.kind!, previewUrl }),
          scanning: false,
          progress: 0,
          statusText: '',
          error: result.error || 'Extraction failed. Please enter passport details manually.',
        },
      }));
      return;
    }

    const currentPax = flightPassengers[idx];
    const hasManualData = Boolean(
      currentPax &&
        (currentPax.firstName?.trim() ||
          currentPax.lastName?.trim() ||
          currentPax.passportNumber?.trim() ||
          currentPax.dateOfBirth?.trim() ||
          currentPax.passportExpiry?.trim())
    );

    const shouldOverwrite =
      !hasManualData ||
      window.confirm(
        `Passenger ${idx + 1} already has entered details. Replace existing fields with extracted passport data?`
      );

    if (shouldOverwrite) {
      setFlightPassengers((prev) => {
        const next = [...prev];
        const target = next[idx];
        if (!target) return prev;
        next[idx] = {
          ...target,
          firstName: result.fields.firstName || target.firstName,
          lastName: result.fields.lastName || target.lastName,
          dateOfBirth: result.fields.dateOfBirth || target.dateOfBirth,
          passportNumber: result.fields.passportNumber || target.passportNumber,
          passportExpiry: result.fields.expiryDate || target.passportExpiry,
          passportIssueDate: result.fields.issueDate || target.passportIssueDate,
          placeOfIssue: result.fields.placeOfIssue || target.placeOfIssue,
          nationality: result.fields.nationality || target.nationality,
          issuingCountry: result.fields.issuingCountry || target.issuingCountry,
          gender: result.fields.gender || target.gender,
        };
        return next;
      });
    }

    const missingLabels: string[] = [];
    if (!result.fields.issueDate) missingLabels.push('Issue Date');
    if (!result.fields.placeOfIssue) missingLabels.push('Place of Issue');

    setPassportUploads((prev) => ({
      ...prev,
      [idx]: {
        ...(prev[idx] || { fileName: file.name, kind: check.kind!, previewUrl }),
        scanning: false,
        progress: 100,
        statusText: 'Extracted',
        warning:
          missingLabels.length > 0
            ? `Extracted via OCR. Please verify fields and fill ${missingLabels.join(' & ')} manually if not shown.`
            : undefined,
      },
    }));
  };

  const handleRemovePassportUpload = (idx: number) => {
    const existing = passportUploads[idx];
    if (existing?.previewUrl) URL.revokeObjectURL(existing.previewUrl);
    setPassportUploads((prev) => {
      const next = { ...prev };
      delete next[idx];
      return next;
    });
  };

  // Submit Quick Enquiry
  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || loading) return;
    if (!enquiryName.trim() || enquiryName.trim().length < 2) {
      focusInvalidField(enquiryNameRef, 'Customer Full Name is required (at least 2 characters).');
      return;
    }
    if (!enquiryPhone.trim() || enquiryPhone.replace(/\D/g, '').length < 5) {
      focusInvalidField(enquiryPhoneRef, 'Customer Mobile / WhatsApp number is required.');
      return;
    }
    if (!enquiryEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(enquiryEmail.trim())) {
      focusInvalidField(enquiryEmailRef, 'A valid Customer Email Address is required.');
      return;
    }
    submittingRef.current = true;
    setLoading(true);
    setErrorMessage(null);
    if (!enquiryIdemKeyRef.current) {
      enquiryIdemKeyRef.current =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `enq-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }
    try {
      let res: any;
      if (enquiryService === 'FLIGHT') {
        if (!Number.isInteger(flightAdults) || flightAdults < 1 || flightAdults > 99) {
          setLoading(false);
          submittingRef.current = false;
          setErrorMessage('Adult passenger count must be a whole number between 1 and 99.');
          return;
        }
        if (!flightOrigin.trim() || flightOrigin.trim().length < 2) {
          setLoading(false);
          setErrorMessage('Origin Airport / City is required.');
          return;
        }
        if (!flightDest.trim() || flightDest.trim().length < 2) {
          setLoading(false);
          setErrorMessage('Destination Airport / City is required.');
          return;
        }
        if (
          extractAirportIata(flightOrigin) &&
          extractAirportIata(flightOrigin) === extractAirportIata(flightDest)
        ) {
          setLoading(false);
          setErrorMessage('Origin and destination airports cannot be the same.');
          return;
        }
        if (!flightDepartDate) {
          setLoading(false);
          focusInvalidField(flightDepartRef, 'Departure Date is required.');
          return;
        }
        if (flightTripType === 'ROUND_TRIP') {
          if (!flightReturnDate) {
            setLoading(false);
            focusInvalidField(flightReturnRef, 'Return Date is required for round-trip flight enquiries.');
            return;
          }
          if (flightReturnDate < flightDepartDate) {
            setLoading(false);
            focusInvalidField(flightReturnRef, 'Return Date cannot be earlier than Departure Date.');
            return;
          }
        }
        if (flightTripType === 'MULTI_CITY') {
          const invalidSeg = extraSegments.findIndex((s) => !s.originAirport.trim() || !s.destinationAirport.trim() || !s.departureDate);
          if (extraSegments.length > 0 && invalidSeg !== -1) {
            setLoading(false);
            setErrorMessage(`Multi-City Segment ${invalidSeg + 2}: Origin, Destination, and Departure Date are required.`);
            return;
          }
          const sameSeg = extraSegments.findIndex(
            (s) => extractAirportIata(s.originAirport) && extractAirportIata(s.originAirport) === extractAirportIata(s.destinationAirport)
          );
          if (sameSeg !== -1) {
            setLoading(false);
            setErrorMessage(`Multi-City Segment ${sameSeg + 2}: Origin and destination airports cannot be the same.`);
            return;
          }
        }
        const segments = [
          {
            originAirport: flightOrigin.trim(),
            destinationAirport: flightDest.trim(),
            departureDate: flightDepartDate,
          },
          ...(flightTripType === 'MULTI_CITY' ? extraSegments.filter((s) => s.originAirport && s.destinationAirport && s.departureDate) : []),
        ];
        const selectedMealObj = FLIGHT_MEAL_OPTIONS.find((m) => m.code === flightMeal);
        res = await createAdminFlightEnquiryAction({
          idempotencyKey: enquiryIdemKeyRef.current,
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
          departureFlexibilityDays: flightDepFlex,
          returnFlexibilityDays: flightTripType === 'ROUND_TRIP' ? flightRetFlex : 0,
          mealPreference: flightMeal && flightMeal !== 'NO_PREFERENCE' ? flightMeal : undefined,
          mealPreferenceDescription:
            selectedMealObj && selectedMealObj.code !== 'NO_PREFERENCE' ? selectedMealObj.label : undefined,
          wheelchairRequired: flightWheelchair,
          specialRequirements: enquiryNotes.trim() || undefined,
          passengers: flightPassengers.filter((p) => p.firstName.trim() || p.lastName.trim() || p.passportNumber?.trim() || p.panNumber?.trim()),
          savePrimaryToTravelWallet: saveToTravelWallet,
          flightItineraryOptions: showAdvancedItinerary ? quickFlightDetails : undefined,
        });
      } else if (enquiryService === 'PACKAGE') {
        if (!enquiryDest.trim()) {
          setLoading(false);
          setErrorMessage('Destination / Package Name is required for Tour Package enquiries.');
          return;
        }
        res = await submitPackageEnquiry({
          fullName: enquiryName.trim(),
          email: enquiryEmail.trim(),
          phoneCountryCode: enquiryPhoneCode || '+91',
          phoneNumber: enquiryPhone.trim(),
          packageSlug: 'custom-package',
          packageTitle: enquiryDest.trim(),
          destination: enquiryDest.trim(),
          preferredTravelDate: enquiryDate || new Date().toISOString().split('T')[0],
          adultsCount: parseInt(enquiryPax) || 2,
          childrenWithBedCount: 0,
          childrenNoBedCount: 0,
          infantsCount: 0,
          hotelTier: 'DELUXE',
          specialRequests: enquiryNotes.trim() || undefined,
        });
      } else {
        const effectiveVisaCountry = visaCountry === 'Other' ? visaOtherCountry.trim() : visaCountry.trim();
        if (!effectiveVisaCountry || effectiveVisaCountry.length < 2) {
          setLoading(false);
          setErrorMessage('Please select or enter a valid Visa Destination Country.');
          return;
        }
        const parsedApplicants = Math.max(1, parseInt(enquiryPax, 10) || 1);
        if (parsedApplicants > 20) {
          setLoading(false);
          setErrorMessage('Applicant / Passenger Count cannot exceed 20 for a single Visa Assistance enquiry.');
          return;
        }
        const visaRemarksParts = [
          `Passport Status: ${visaPassportStatus.replace(/_/g, ' ')}`,
          enquiryNotes.trim(),
        ].filter(Boolean);
        res = await submitVisaEnquiry({
          fullName: enquiryName.trim(),
          email: enquiryEmail.trim(),
          phoneCountryCode: enquiryPhoneCode || '+91',
          phoneNumber: enquiryPhone.trim(),
          destinationCountry: visaCountry,
          otherCountryName: visaCountry === 'Other' ? visaOtherCountry.trim() : undefined,
          visaCategory,
          visaType: visaType.trim() || undefined,
          travelPurpose: visaTravelPurpose.trim() || undefined,
          plannedTravelDate: enquiryDate || undefined,
          applicantCount: parsedApplicants,
          specialCircumstances: visaRemarksParts.join(' | ') || undefined,
        });
      }
      if (!res?.success) {
        setErrorMessage(res?.error || 'Failed to record enquiry.');
        return;
      }
      enquiryIdemKeyRef.current = '';
      setSuccessMessage(
        res.emailDispatched
          ? `Enquiry recorded (${res.referenceId || 'Saved'})! Confirmation email sent to customer.`
          : `Enquiry recorded (${res.referenceId || 'Saved'})!`
      );
      setTimeout(() => {
        clearEnquiryForm(true);
        onClose();
        router.refresh();
      }, 1200);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to submit enquiry.');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  // Submit Quick Follow-up
  const handleFollowUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || loading) return;
    if (!followUpDate || !followUpNotes) {
      setErrorMessage('Follow-up date and reminder notes are required.');
      return;
    }
    submittingRef.current = true;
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
        clearFollowupForm();
        onClose();
        router.refresh();
      }, 1200);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to schedule follow-up.');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  // Submit Quick Payment
  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || loading) return;
    if (!paymentBookingId || !paymentAmount) {
      setErrorMessage('Booking Reference and Payment Amount are required.');
      return;
    }
    submittingRef.current = true;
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
        clearPaymentForm();
        onClose();
        router.refresh();
      }, 1200);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to record payment.');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const handleSelectBookingCustomer = async (c: QuickSearchCustomer | null) => {
    setSelectedBookingCustomer(c);
    if (!c) {
      setCustomerEnquiries([]);
      setSelectedBookingEnquiryId('MANUAL');
      return;
    }
    setBookingCustomerName(c.fullName);
    setBookingPhone(`${c.phoneCountryCode || '+91'} ${c.phoneNumber}`.trim());
    setBookingEmail(c.email || '');
    setSelectedBookingEnquiryId('MANUAL');
    setCustomerEnquiries([]);
    setLoadingEnquiries(true);
    try {
      const res = await getCustomerEnquiriesForBookingAction(c.id);
      if (res.success && Array.isArray(res.enquiries)) {
        setCustomerEnquiries(res.enquiries);
      }
    } finally {
      setLoadingEnquiries(false);
    }
  };

  const handleSelectBookingEnquiry = (enqId: string) => {
    setSelectedBookingEnquiryId(enqId);
    if (enqId === 'MANUAL') return;
    const enq = customerEnquiries.find((e) => e.id === enqId);
    if (!enq) return;

    if (enq.contactName) setBookingCustomerName(enq.contactName);
    if (enq.contactPhone) setBookingPhone(enq.contactPhone);
    if (enq.contactEmail) setBookingEmail(enq.contactEmail);

    const svc = enq.serviceType;
    if (svc === 'FLIGHT' || svc === 'PACKAGE' || svc === 'VISA' || svc === 'HOTEL') {
      setBookingService(svc);
    }
    setBookingRoute(enq.routeOrDestination || '');
    setBookingStartDate(enq.travelStartDate || '');
    setBookingEndDate(enq.travelEndDate || enq.travelStartDate || '');
    setBookingPaxCount(enq.passengerCount || 1);
    setBookingDates(
      [enq.travelStartDate, enq.travelEndDate && enq.travelEndDate !== enq.travelStartDate ? enq.travelEndDate : '']
        .filter(Boolean)
        .join(' to ') + (enq.routeOrDestination ? ` (${enq.routeOrDestination})` : '')
    );
    if (enq.latestQuoteAmountInr && !bookingTotal) {
      setBookingTotal(String(enq.latestQuoteAmountInr));
    }
  };

  // Submit Quick Booking
  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || loading) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!bookingCustomerName.trim() || !bookingPhone.trim() || !bookingTotal) {
      setErrorMessage('Customer Name, Phone, and Total Amount are required.');
      return;
    }

    const totalNum = parseFloat(bookingTotal);
    const paidNum = parseFloat(bookingPaid || '0');
    if (Number.isNaN(totalNum) || totalNum <= 0) {
      setErrorMessage('Total booking amount must be greater than ₹0.');
      return;
    }
    if (Number.isNaN(paidNum) || paidNum < 0) {
      setErrorMessage('Initial payment cannot be negative.');
      return;
    }
    if (paidNum > totalNum) {
      setErrorMessage('Initial payment cannot exceed the total booking amount.');
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    try {
      const validService: 'FLIGHT' | 'PACKAGE' | 'VISA' | 'HOTEL' | 'GENERAL' =
        bookingService === 'FLIGHT' ||
        bookingService === 'PACKAGE' ||
        bookingService === 'VISA' ||
        bookingService === 'HOTEL'
          ? bookingService
          : 'GENERAL';

      const res = await createManualBookingAction({
        customerId: selectedBookingCustomer?.id || undefined,
        manualCustomer: !selectedBookingCustomer
          ? {
              fullName: bookingCustomerName.trim(),
              phone: bookingPhone.trim(),
              email: bookingEmail.trim() || undefined,
            }
          : undefined,
        leadId: selectedBookingEnquiryId !== 'MANUAL' ? selectedBookingEnquiryId : null,
        serviceType: validService,
        managedByUserId: currentUser.id,
        travelStartDate: bookingStartDate || bookingDates || new Date().toISOString().slice(0, 10),
        travelEndDate: bookingEndDate || bookingStartDate || bookingDates || new Date().toISOString().slice(0, 10),
        totalAmountInr: totalNum,
        initialPaidAmountInr: paidNum,
        paymentMethod: bookingPaymentMethod,
        notes: [
          bookingRoute ? `Route/Dest: ${bookingRoute}` : '',
          bookingPaxCount ? `Pax: ${bookingPaxCount}` : '',
          bookingNotes.trim(),
        ]
          .filter(Boolean)
          .join(' | '),
      });

      if (!res?.success || !res.booking) {
        setErrorMessage(res?.error || 'Failed to create booking.');
        return;
      }

      setCreatedBookingResult(res.booking);
      setSuccessMessage(`Booking ${res.booking.bookingReference} created and linked in CRM!`);
      router.refresh();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to create booking.');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#153650]/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-[#FFFFFF] border border-[#E5E8ED] w-full max-w-2xl shadow-2xl rounded-none flex flex-col max-h-[90vh] overflow-hidden select-none">
        {/* Modal Header */}
        <div className="min-h-14 px-4 sm:px-5 py-2.5 border-b border-[#E5E8ED] flex flex-wrap items-center justify-between gap-2 shrink-0 bg-[#F8FAFC]">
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
            <form onSubmit={handleEnquirySubmit} noValidate className="space-y-4">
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
                    ref={enquiryNameRef}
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
                      ref={enquiryPhoneRef}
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
                    Customer Email *
                  </label>
                  <input
                    ref={enquiryEmailRef}
                    type="email"
                    required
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
                      <select
                        value={flightAdultsOtherMode || flightAdults > 9 ? 'OTHER' : String(flightAdults)}
                        onChange={(e) => {
                          if (e.target.value === 'OTHER') {
                            setFlightAdultsOtherMode(true);
                            if (flightAdults <= 9) setFlightAdults(10);
                          } else {
                            setFlightAdultsOtherMode(false);
                            setFlightAdults(Number(e.target.value) || 1);
                          }
                        }}
                        className="w-full h-9 px-2 text-xs bg-white border border-[#E5E8ED] rounded-none"
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                          <option key={n} value={String(n)}>
                            {n} {n === 1 ? 'Adult' : 'Adults'}
                          </option>
                        ))}
                        <option value="OTHER">Other / 9+</option>
                      </select>
                      {(flightAdultsOtherMode || flightAdults > 9) && (
                        <input
                          type="number"
                          min={10}
                          max={99}
                          step={1}
                          value={flightAdults}
                          onChange={(e) => {
                            const parsed = Math.floor(Number(e.target.value));
                            setFlightAdults(Number.isFinite(parsed) && parsed > 0 ? parsed : 10);
                          }}
                          placeholder="Enter total adults (10–99)"
                          className="mt-1.5 w-full h-8 px-2 text-xs font-mono bg-white border border-[#24689B] rounded-none"
                        />
                      )}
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
                      <AirportAutocomplete
                        label="Origin Airport"
                        required
                        value={flightOrigin}
                        placeholder="Search city or IATA (e.g. AMD)"
                        onChange={(iata) => {
                          setFlightOrigin(iata);
                          const newOrig = extractAirportIata(iata);
                          const curDest = extractAirportIata(flightDest);
                          if (newOrig && curDest && newOrig === curDest) {
                            setFlightDest('');
                            setAirportNotice('Origin and destination airports cannot be the same. Please select another destination.');
                          } else {
                            setAirportNotice(null);
                          }
                        }}
                      />
                    </div>
                    <div>
                      <AirportAutocomplete
                        label="Destination Airport"
                        required
                        value={flightDest}
                        excludeIata={extractAirportIata(flightOrigin)}
                        placeholder="Search city or IATA (e.g. LHR)"
                        onChange={(iata) => {
                          setFlightDest(iata);
                          setAirportNotice(null);
                        }}
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#153650] mb-1">Departure Date *</label>
                      <input
                        ref={flightDepartRef}
                        type="date"
                        required
                        min={todayStr}
                        value={flightDepartDate}
                        onChange={(e) => {
                          const newDepart = e.target.value;
                          setFlightDepartDate(newDepart);
                          if (flightReturnDate && newDepart && flightReturnDate < newDepart) {
                            setFlightReturnDate('');
                            setDateNotice('Departure date moved after previous return date. Please select a return date on or after departure.');
                          } else {
                            setDateNotice(null);
                          }
                        }}
                        className="w-full h-9 px-2 text-xs bg-white border border-[#E5E8ED] rounded-none"
                      />
                      <div className="mt-1.5">
                        <span className="block text-[10px] font-semibold text-[#718096] mb-1">
                          Departure Date Flexibility
                        </span>
                        <div className="inline-flex items-center border border-[#CBD5E1] bg-white">
                          <button
                            type="button"
                            onClick={() => setFlightDepFlex((v) => Math.max(0, v - 1))}
                            disabled={flightDepFlex <= 0}
                            aria-label="Decrease departure date flexibility"
                            className="w-7 h-7 text-xs font-bold text-[#153650] hover:bg-[#F8FAFC] disabled:opacity-40"
                          >
                            -
                          </button>
                          <span className="min-w-[2.25rem] text-center px-2 text-xs font-mono font-bold text-[#153650]">
                            {flightDepFlex}
                          </span>
                          <button
                            type="button"
                            onClick={() => setFlightDepFlex((v) => Math.min(99, v + 1))}
                            disabled={flightDepFlex >= 99}
                            aria-label="Increase departure date flexibility"
                            className="w-7 h-7 text-xs font-bold text-[#153650] hover:bg-[#F8FAFC] disabled:opacity-40"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                    {flightTripType === 'ROUND_TRIP' && (
                      <div>
                        <label className="block text-[11px] font-bold text-[#153650] mb-1">Return Date *</label>
                        <input
                          ref={flightReturnRef}
                          type="date"
                          required
                          min={flightDepartDate || todayStr}
                          value={flightReturnDate}
                          onChange={(e) => {
                            setFlightReturnDate(e.target.value);
                            setDateNotice(null);
                          }}
                          className="w-full h-9 px-2 text-xs bg-white border border-[#E5E8ED] rounded-none"
                        />
                        <div className="mt-1.5">
                          <span className="block text-[10px] font-semibold text-[#718096] mb-1">
                            Return Date Flexibility
                          </span>
                          <div className="inline-flex items-center border border-[#CBD5E1] bg-white">
                            <button
                              type="button"
                              onClick={() => setFlightRetFlex((v) => Math.max(0, v - 1))}
                              disabled={flightRetFlex <= 0}
                              aria-label="Decrease return date flexibility"
                              className="w-7 h-7 text-xs font-bold text-[#153650] hover:bg-[#F8FAFC] disabled:opacity-40"
                            >
                              -
                            </button>
                            <span className="min-w-[2.25rem] text-center px-2 text-xs font-mono font-bold text-[#153650]">
                              {flightRetFlex}
                            </span>
                            <button
                              type="button"
                              onClick={() => setFlightRetFlex((v) => Math.min(99, v + 1))}
                              disabled={flightRetFlex >= 99}
                              aria-label="Increase return date flexibility"
                              className="w-7 h-7 text-xs font-bold text-[#153650] hover:bg-[#F8FAFC] disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  {airportNotice && (
                    <div className="p-2 bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium">
                      {airportNotice}
                    </div>
                  )}
                  {dateNotice && (
                    <div className="p-2 bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium">
                      {dateNotice}
                    </div>
                  )}

                  {flightTripType === 'MULTI_CITY' && (
                    <div className="space-y-2 pt-1">
                      {extraSegments.map((seg, idx) => (
                        <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <AirportAutocomplete
                            placeholder="From Airport (e.g. DEL)"
                            value={seg.originAirport}
                            onChange={(iata) => {
                              const next = [...extraSegments];
                              next[idx].originAirport = iata;
                              if (
                                extractAirportIata(iata) &&
                                extractAirportIata(iata) === extractAirportIata(next[idx].destinationAirport)
                              ) {
                                next[idx].destinationAirport = '';
                              }
                              setExtraSegments(next);
                            }}
                          />
                          <AirportAutocomplete
                            placeholder="To Airport (e.g. DXB)"
                            value={seg.destinationAirport}
                            excludeIata={extractAirportIata(seg.originAirport)}
                            onChange={(iata) => {
                              const next = [...extraSegments];
                              next[idx].destinationAirport = iata;
                              setExtraSegments(next);
                            }}
                          />
                          <input
                            type="date"
                            min={flightDepartDate || todayStr}
                            value={seg.departureDate}
                            onChange={(e) => {
                              const next = [...extraSegments];
                              next[idx].departureDate = e.target.value;
                              setExtraSegments(next);
                            }}
                            className="h-10 px-2 text-xs bg-white border border-[#E5E8ED] rounded-none"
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
                      <select
                        value={flightMeal || 'NO_PREFERENCE'}
                        onChange={(e) => setFlightMeal(e.target.value)}
                        className="w-full h-9 px-2 text-xs bg-white border border-[#E5E8ED] rounded-none"
                      >
                        {FLIGHT_MEAL_OPTIONS.map((m) => (
                          <option key={m.code} value={m.code}>
                            {m.label}
                          </option>
                        ))}
                      </select>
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

                  {/* Advanced Multi-Option Flight Itinerary & OCR (Optional) */}
                  <div className="border-t border-[#E5E8ED] pt-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setShowAdvancedItinerary((v) => !v)}
                        className="text-[11px] font-bold uppercase tracking-wider text-[#24689B] hover:underline"
                      >
                        {showAdvancedItinerary ? '▼' : '▶'} Detailed Flight Itinerary, Multi-Option &amp; OCR (Optional)
                      </button>
                    </div>
                    {showAdvancedItinerary && (
                      <FlightQuotationBuilder
                        mode="enquiry"
                        value={{
                          ...quickFlightDetails,
                          tripType: flightTripType,
                          adultsCount: flightAdults,
                          childrenCount: flightChildren,
                          infantsCount: flightInfants,
                        }}
                        onChange={(next) => setQuickFlightDetails(next)}
                      />
                    )}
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
                              passportIssueDate: '',
                              placeOfIssue: '',
                              nationality: '',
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
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold uppercase text-[#718096]">
                              <span>Passenger {idx + 1}</span>
                              <div className="flex items-center gap-2">
                                <label className="inline-flex items-center gap-1 px-2 py-1 bg-[#F0F5FA] hover:bg-[#E2ECF5] border border-[#CBD5E1] text-[#153650] cursor-pointer normal-case font-semibold">
                                  <Upload size={11} />
                                  <span>{passportUploads[idx] ? 'Replace Passport' : 'Upload Passport (JPG/PNG/PDF)'}</span>
                                  <input
                                    type="file"
                                    accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                                    className="hidden"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0] || null;
                                      e.target.value = '';
                                      handlePassportFileSelect(idx, f);
                                    }}
                                  />
                                </label>
                                {flightPassengers.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleRemovePassportUpload(idx);
                                      setFlightPassengers((prev) => prev.filter((_, i) => i !== idx));
                                    }}
                                    className="text-[#D54747] hover:underline"
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                            </div>
                            {passportUploads[idx] && (
                              <div className="p-2 bg-[#F8FAFC] border border-[#E2E8F0] space-y-1.5">
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <div className="flex items-center gap-2 min-w-0">
                                    {passportUploads[idx].previewUrl ? (
                                      <img
                                        src={passportUploads[idx].previewUrl}
                                        alt="Passport preview"
                                        className="w-8 h-8 object-cover border border-[#CBD5E1] shrink-0"
                                      />
                                    ) : (
                                      <FileText size={16} className="text-[#24689B] shrink-0" />
                                    )}
                                    <span className="truncate font-semibold text-[#153650]">{passportUploads[idx].fileName}</span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleRemovePassportUpload(idx)}
                                    className="text-[#D54747] hover:opacity-80 inline-flex items-center gap-1 shrink-0"
                                  >
                                    <Trash2 size={11} /> Remove File
                                  </button>
                                </div>
                                {passportUploads[idx].scanning && (
                                  <div className="flex items-center gap-2 text-[11px] text-[#24689B]">
                                    <Loader2 size={12} className="animate-spin" />
                                    <span>{passportUploads[idx].statusText} ({passportUploads[idx].progress}%)</span>
                                  </div>
                                )}
                                {passportUploads[idx].error && (
                                  <div className="text-[11px] text-[#D54747] font-medium">{passportUploads[idx].error}</div>
                                )}
                                {passportUploads[idx].warning && (
                                  <div className="text-[11px] text-amber-700 font-medium">{passportUploads[idx].warning}</div>
                                )}
                              </div>
                            )}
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
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                              <IndianDateField
                                label="Date of Birth"
                                valueIso={pax.dateOfBirth || ''}
                                onChangeIso={(iso) => {
                                  const next = [...flightPassengers];
                                  next[idx] = { ...next[idx], dateOfBirth: iso };
                                  setFlightPassengers(next);
                                }}
                              />
                              <div>
                                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                                  Passport Number
                                </label>
                                <input
                                  type="text"
                                  placeholder="Passport No."
                                  value={pax.passportNumber || ''}
                                  onChange={(e) => {
                                    const next = [...flightPassengers];
                                    next[idx] = { ...next[idx], passportNumber: e.target.value };
                                    setFlightPassengers(next);
                                  }}
                                  className="w-full h-8 px-2 text-xs font-mono border border-[#E5E8ED]"
                                />
                              </div>
                              <IndianDateField
                                label="Passport Expiry Date"
                                valueIso={pax.passportExpiry || ''}
                                onChangeIso={(iso) => {
                                  const next = [...flightPassengers];
                                  next[idx] = { ...next[idx], passportExpiry: iso };
                                  setFlightPassengers(next);
                                }}
                              />
                              <div>
                                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                                  PAN Number
                                </label>
                                <input
                                  type="text"
                                  placeholder="PAN (e.g. ABCDE1234F)"
                                  value={pax.panNumber || ''}
                                  onChange={(e) => {
                                    const next = [...flightPassengers];
                                    next[idx] = { ...next[idx], panNumber: e.target.value.toUpperCase() };
                                    setFlightPassengers(next);
                                  }}
                                  className="w-full h-8 px-2 text-xs font-mono border border-[#E5E8ED]"
                                />
                              </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                              <div>
                                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                                  Nationality
                                </label>
                                <input
                                  type="text"
                                  placeholder="Nationality (e.g. IND)"
                                  value={pax.nationality || ''}
                                  onChange={(e) => {
                                    const next = [...flightPassengers];
                                    next[idx] = { ...next[idx], nationality: e.target.value.toUpperCase() };
                                    setFlightPassengers(next);
                                  }}
                                  className="w-full h-8 px-2 text-xs border border-[#E5E8ED]"
                                />
                              </div>
                              <IndianDateField
                                label="Passport Issue Date"
                                valueIso={pax.passportIssueDate || ''}
                                onChangeIso={(iso) => {
                                  const next = [...flightPassengers];
                                  next[idx] = { ...next[idx], passportIssueDate: iso };
                                  setFlightPassengers(next);
                                }}
                              />
                              <div>
                                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#718096] mb-1">
                                  Place of Issue
                                </label>
                                <input
                                  type="text"
                                  placeholder="Place of Issue"
                                  value={pax.placeOfIssue || ''}
                                  onChange={(e) => {
                                    const next = [...flightPassengers];
                                    next[idx] = { ...next[idx], placeOfIssue: e.target.value };
                                    setFlightPassengers(next);
                                  }}
                                  className="w-full h-8 px-2 text-xs border border-[#E5E8ED]"
                                />
                              </div>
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
              ) : enquiryService === 'VISA' ? (
                <div className="space-y-3 bg-[#F8FAFC] border border-[#E5E8ED] p-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#153650] mb-1">
                        Visa Destination Country *
                      </label>
                      <input
                        type="text"
                        value={visaCountrySearch}
                        onChange={(e) => setVisaCountrySearch(e.target.value)}
                        placeholder="Search supported country..."
                        className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45] mb-1"
                      />
                      <select
                        value={visaCountry}
                        onChange={(e) => {
                          setVisaCountry(e.target.value);
                          setVisaType('');
                        }}
                        className="w-full h-9 px-2.5 text-xs bg-white border border-[#E5E8ED] text-[#172B45]"
                      >
                        {VISA_COUNTRIES.filter(
                          (c) =>
                            !visaCountrySearch.trim() ||
                            c.country.toLowerCase().includes(visaCountrySearch.trim().toLowerCase())
                        ).map((c) => (
                          <option key={c.country} value={c.country}>
                            {c.country}
                          </option>
                        ))}
                        <option value="Other">Other Country (Specify)</option>
                      </select>
                      {visaCountry === 'Other' && (
                        <input
                          type="text"
                          required
                          value={visaOtherCountry}
                          onChange={(e) => setVisaOtherCountry(e.target.value)}
                          placeholder="Enter destination country name *"
                          className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45] mt-1.5"
                        />
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#153650] mb-1">
                        Visa Category / Purpose *
                      </label>
                      <select
                        value={visaCategory}
                        onChange={(e) => setVisaCategory(e.target.value as any)}
                        className="w-full h-9 px-2.5 text-xs bg-white border border-[#E5E8ED] text-[#172B45] mb-1.5"
                      >
                        <option value="TOURIST">Tourist / Visitor</option>
                        <option value="BUSINESS">Business</option>
                        <option value="STUDENT">Student</option>
                        <option value="TRANSIT">Transit</option>
                        <option value="MEDICAL">Medical</option>
                        <option value="WORK">Work / Employment</option>
                        <option value="OTHER">Other</option>
                      </select>
                      <input
                        type="text"
                        value={visaType}
                        onChange={(e) => setVisaType(e.target.value)}
                        placeholder={
                          VISA_COUNTRIES.find((c) => c.country === visaCountry)
                            ?.subtypes.map((s) => s.label)
                            .join(', ') || 'Visa subtype (e.g. 30 Days Single Entry)'
                        }
                        className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#153650] mb-1">
                        Planned Travel Date
                      </label>
                      <input
                        type="date"
                        value={enquiryDate}
                        onChange={(e) => setEnquiryDate(e.target.value)}
                        className="w-full h-9 px-3 text-xs bg-white border border-[#E5E8ED] text-[#172B45]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#153650] mb-1">
                        Number of Applicants *
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="20"
                        value={enquiryPax}
                        onChange={(e) => setEnquiryPax(e.target.value)}
                        className="w-full h-9 px-3 text-xs bg-white border border-[#E5E8ED] text-[#172B45]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#153650] mb-1">
                        Passport Availability
                      </label>
                      <select
                        value={visaPassportStatus}
                        onChange={(e) => setVisaPassportStatus(e.target.value as any)}
                        className="w-full h-9 px-2.5 text-xs bg-white border border-[#E5E8ED] text-[#172B45]"
                      >
                        <option value="ALL_VALID">All Passports Valid (6+ Months)</option>
                        <option value="SOME_EXPIRED_OR_PENDING">Some Expired / Renewal Pending</option>
                        <option value="APPLYING_FRESH">Applying for Fresh Passport</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#153650] mb-1">
                      Travel Purpose / Applicant Details
                    </label>
                    <input
                      type="text"
                      value={visaTravelPurpose}
                      onChange={(e) => setVisaTravelPurpose(e.target.value)}
                      placeholder="e.g. Family holiday, corporate conference, visiting relatives..."
                      className="w-full h-8 px-2.5 text-xs bg-white border border-[#CBD5E1] text-[#172B45]"
                    />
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

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-[#E5E8ED]">
                <button
                  type="button"
                  onClick={() => clearEnquiryForm(false)}
                  disabled={loading}
                  className="px-3.5 py-2 text-xs font-semibold border border-[#CBD5E1] text-[#153650] bg-[#F8FAFC] hover:bg-[#EEF2F6] rounded-none inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RotateCcw size={12} />
                  <span>Clear</span>
                </button>
                <div className="flex items-center gap-2">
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
                    className="px-5 py-2 text-xs font-bold bg-[#153650] text-[#FFFFFF] hover:bg-[#24689B] rounded-none flex items-center gap-1.5 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {loading ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                    <span>{loading ? 'Submitting...' : 'Register Enquiry'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* TAB 2: CREATE BOOKING */}
          {activeTab === 'booking' && (
            createdBookingResult ? (
              <div className="space-y-4 p-4 bg-[#F0FDF4] border border-[#BBF7D0]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#166534] font-bold">
                      Booking Registered in CRM &amp; Bookings Register
                    </div>
                    <h3 className="text-base font-bold text-[#153650] mt-0.5">
                      {createdBookingResult.bookingReference}
                    </h3>
                  </div>
                  <span className="px-2 py-0.5 bg-[#166534] text-white text-[10px] font-mono font-bold">
                    {createdBookingResult.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-white p-3 border border-[#E5E8ED]">
                  <div>
                    <span className="text-[10px] text-[#718096] block uppercase font-mono">Customer</span>
                    <span className="font-bold text-[#153650]">{createdBookingResult.customerName}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#718096] block uppercase font-mono">Linked Enquiry</span>
                    <span className="font-mono font-bold text-[#24689B]">
                      {createdBookingResult.leadReference || 'Manual (Unlinked)'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#718096] block uppercase font-mono">Service</span>
                    <span className="font-bold text-[#153650]">{createdBookingResult.serviceType}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#718096] block uppercase font-mono">Total Amount</span>
                    <span className="font-mono font-bold text-[#153650]">
                      ₹{Number(createdBookingResult.totalAmountInr || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#718096] block uppercase font-mono">Initial Paid</span>
                    <span className="font-mono font-bold text-[#166534]">
                      ₹{Number(createdBookingResult.paidAmountInr || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#718096] block uppercase font-mono">Balance Due</span>
                    <span className="font-mono font-bold text-[#B45309]">
                      ₹{Number(createdBookingResult.balanceAmountInr || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCreatedBookingResult(null);
                      setSuccessMessage(null);
                      setBookingTotal('');
                      setBookingPaid('');
                      setBookingNotes('');
                    }}
                    className="h-9 px-3.5 text-xs font-semibold border border-[#E5E8ED] bg-white text-[#153650] hover:bg-[#F8FAFC]"
                  >
                    Create Another
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = createdBookingResult.id;
                      onClose();
                      router.push(`/admin/bookings/${targetId}`);
                    }}
                    className="h-9 px-4 text-xs font-bold bg-[#153650] hover:bg-[#24689B] text-white inline-flex items-center gap-1.5"
                  >
                    <BookmarkCheck size={14} className="text-[#E9B95E]" />
                    <span>Open Booking →</span>
                  </button>
                </div>
              </div>
            ) : (
            <form onSubmit={handleBookingSubmit} className="space-y-4">
              {/* Step 1: Search Existing Customer */}
              <div className="p-3 bg-[#F8FAFC] border border-[#E5E8ED] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#24689B]">
                    Step 1 — Search Existing Customer (Name, Mobile or Email)
                  </span>
                  {selectedBookingCustomer && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBookingCustomer(null);
                        setCustomerEnquiries([]);
                        setSelectedBookingEnquiryId('MANUAL');
                      }}
                      className="text-[10px] font-bold text-[#D54747] underline"
                    >
                      Clear Customer
                    </button>
                  )}
                </div>
                <CustomerQuickSearch
                  selectedCustomer={selectedBookingCustomer}
                  onSelect={handleSelectBookingCustomer}
                  placeholder="Search customer by name, phone, or email..."
                />
              </div>

              {/* Step 2: Select Customer's Enquiry */}
              {selectedBookingCustomer && (
                <div className="p-3 bg-[#FFFFFF] border border-[#E5E8ED] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#24689B]">
                      Step 2 — Select Linked CRM Enquiry ({customerEnquiries.length} found)
                    </span>
                    {loadingEnquiries && <Loader2 size={13} className="animate-spin text-[#24689B]" />}
                  </div>

                  {!loadingEnquiries && customerEnquiries.length === 0 ? (
                    <div className="text-[11px] text-[#718096] bg-[#F8FAFC] p-2 border border-[#E5E8ED]">
                      No existing enquiries found for {selectedBookingCustomer.fullName}. Proceeding as a manual booking (not linked to an enquiry).
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-44 overflow-y-auto crm-scrollbar">
                      {customerEnquiries.map((enq) => {
                        const isSel = selectedBookingEnquiryId === enq.id;
                        return (
                          <button
                            key={enq.id}
                            type="button"
                            onClick={() => handleSelectBookingEnquiry(enq.id)}
                            className={`w-full text-left p-2 border text-xs transition-colors ${
                              isSel
                                ? 'bg-[#EFF6FF] border-[#24689B] ring-1 ring-[#24689B]'
                                : 'bg-[#F8FAFC] border-[#E5E8ED] hover:border-[#CBD5E1]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-bold text-[#153650]">{enq.referenceId}</span>
                              <span className="text-[10px] font-mono px-1.5 py-0.5 bg-white border border-[#E5E8ED] text-[#153650]">
                                {enq.serviceType} • {enq.stage}
                              </span>
                            </div>
                            <div className="text-[11px] font-semibold text-[#172B45] mt-0.5">
                              {enq.routeOrDestination}
                            </div>
                            <div className="text-[10px] text-[#718096] flex flex-wrap gap-2 mt-0.5">
                              <span>Travel: {enq.travelStartDate || 'Flexible'}</span>
                              <span>• {enq.passengerCount} Pax</span>
                              <span>• Staff: {enq.assignedUserName}</span>
                              <span>• {new Date(enq.createdAt).toLocaleDateString('en-GB')}</span>
                            </div>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={() => handleSelectBookingEnquiry('MANUAL')}
                        className={`w-full text-left p-2 border text-[11px] font-semibold ${
                          selectedBookingEnquiryId === 'MANUAL'
                            ? 'bg-[#FFFBEB] border-[#D97706] text-[#92400E]'
                            : 'bg-white border-[#E5E8ED] text-[#718096]'
                        }`}
                      >
                        + Create Manual Booking (Not linked to an enquiry)
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Step 3: Populated Customer & Travel Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={bookingEmail}
                    onChange={(e) => setBookingEmail(e.target.value)}
                    placeholder="customer@example.com"
                    className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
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
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Route / Destination
                  </label>
                  <input
                    type="text"
                    value={bookingRoute}
                    onChange={(e) => setBookingRoute(e.target.value)}
                    placeholder="e.g. Ahmedabad (AMD) → London (LHR)"
                    className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Passengers
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={bookingPaxCount}
                    onChange={(e) => setBookingPaxCount(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Travel Start Date
                  </label>
                  <input
                    type="date"
                    value={bookingStartDate}
                    onChange={(e) => setBookingStartDate(e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Travel End Date
                  </label>
                  <input
                    type="date"
                    value={bookingEndDate}
                    onChange={(e) => setBookingEndDate(e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                  />
                </div>
              </div>

              {/* Step 4: Financials */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Total Amount (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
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
                    min="0"
                    value={bookingPaid}
                    onChange={(e) => setBookingPaid(e.target.value)}
                    placeholder="e.g. 25000"
                    className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Remaining Balance (₹)
                  </label>
                  <div className="h-9 px-3 flex items-center text-xs font-mono font-bold bg-[#F8FAFC] border border-[#E5E8ED] text-[#153650]">
                    ₹{Math.max(0, (parseFloat(bookingTotal || '0') || 0) - (parseFloat(bookingPaid || '0') || 0)).toLocaleString('en-IN')}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#153650] mb-1">
                    Payment Method
                  </label>
                  <select
                    value={bookingPaymentMethod}
                    onChange={(e) => setBookingPaymentMethod(e.target.value as any)}
                    className="w-full h-9 px-2 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                  >
                    <option value="UPI">UPI</option>
                    <option value="BANK_TRANSFER">Bank Transfer / NEFT</option>
                    <option value="CARD">Card</option>
                    <option value="CASH">Cash</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#153650] mb-1">
                  Internal Booking Notes / PNR
                </label>
                <input
                  type="text"
                  value={bookingNotes}
                  onChange={(e) => setBookingNotes(e.target.value)}
                  placeholder="e.g. 25 DEC AUH-AMD PNR: NE2HHG"
                  className="w-full h-9 px-3 text-xs bg-[#FFFFFF] border border-[#E5E8ED] text-[#172B45] rounded-none focus:outline-none focus:border-[#24689B]"
                />
              </div>

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-[#E5E8ED]">
                <button
                  type="button"
                  onClick={clearBookingForm}
                  disabled={loading}
                  className="px-3.5 py-2 text-xs font-semibold border border-[#CBD5E1] text-[#153650] bg-[#F8FAFC] hover:bg-[#EEF2F6] rounded-none inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RotateCcw size={12} />
                  <span>Clear</span>
                </button>
                <div className="flex items-center gap-2">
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
                    className="px-5 py-2 text-xs font-bold bg-[#153650] text-[#FFFFFF] hover:bg-[#24689B] rounded-none flex items-center gap-1.5 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {loading ? <Loader2 size={13} className="animate-spin" /> : <BookmarkCheck size={13} />}
                    <span>{loading ? 'Submitting...' : 'Confirm Booking'}</span>
                  </button>
                </div>
              </div>
            </form>
            )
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

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-[#E5E8ED]">
                <button
                  type="button"
                  onClick={clearFollowupForm}
                  disabled={loading}
                  className="px-3.5 py-2 text-xs font-semibold border border-[#CBD5E1] text-[#153650] bg-[#F8FAFC] hover:bg-[#EEF2F6] rounded-none inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RotateCcw size={12} />
                  <span>Clear</span>
                </button>
                <div className="flex items-center gap-2">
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
                    className="px-5 py-2 text-xs font-bold bg-[#153650] text-[#FFFFFF] hover:bg-[#24689B] rounded-none flex items-center gap-1.5 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {loading ? <Loader2 size={13} className="animate-spin" /> : <Clock size={13} />}
                    <span>{loading ? 'Submitting...' : 'Schedule Reminder'}</span>
                  </button>
                </div>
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

              <div className="pt-2 flex items-center justify-between gap-2 border-t border-[#E5E8ED]">
                <button
                  type="button"
                  onClick={clearPaymentForm}
                  disabled={loading}
                  className="px-3.5 py-2 text-xs font-semibold border border-[#CBD5E1] text-[#153650] bg-[#F8FAFC] hover:bg-[#EEF2F6] rounded-none inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RotateCcw size={12} />
                  <span>Clear</span>
                </button>
                <div className="flex items-center gap-2">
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
                    className="px-5 py-2 text-xs font-bold bg-[#153650] text-[#FFFFFF] hover:bg-[#24689B] rounded-none flex items-center gap-1.5 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {loading ? <Loader2 size={13} className="animate-spin" /> : <CreditCard size={13} />}
                    <span>{loading ? 'Submitting...' : 'Record Transaction'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

