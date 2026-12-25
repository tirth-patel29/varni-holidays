export type PackageOccupancyKey =
  | 'FOUR_SHARING'
  | 'TRIPLE_SHARING'
  | 'DOUBLE_SHARING'
  | 'SINGLE_OCCUPANCY';

export interface PublicPackagePriceEstimateInput {
  adultsCount: number;
  childrenCount: number;
  infantsCount: number;
  occupancyType?: PackageOccupancyKey | string | null;
  unitAdultPrice: number | null;
  singleOccupancyPrice?: number | null;
  childPrice?: number | null;
  infantPrice?: number | null;
  pricingMode?: string | null;
}

export interface PublicPackagePriceEstimateResult {
  hasPrice: boolean;
  isGroupFlatPrice: boolean;
  adultsCount: number;
  childrenCount: number;
  infantsCount: number;
  totalTravellers: number;
  unitAdultPrice: number | null;
  effectiveAdultUnitPrice: number | null;
  childUnitPrice: number | null;
  infantUnitPrice: number | null;
  childRateDefined: boolean;
  infantRateDefined: boolean;
  adultsSubtotal: number;
  childrenSubtotal: number;
  infantsSubtotal: number;
  estimatedTotal: number | null;
  roomsNeeded: number;
  capacityPerRoom: number;
  isOddRooming: boolean;
  requiresConfirmation: boolean;
  roomingNote: string | null;
}

export function getOccupancyCapacity(occupancyType?: string | null): number {
  switch (occupancyType) {
    case 'FOUR_SHARING':
      return 4;
    case 'TRIPLE_SHARING':
      return 3;
    case 'SINGLE_OCCUPANCY':
      return 1;
    case 'DOUBLE_SHARING':
    default:
      return 2;
  }
}

/**
 * Shared public package pricing estimator used by GroupPackageDetailView,
 * PersonalPackageDetailView, and handlePackageEnquiry so UI & CRM stay consistent.
 */
export function calculatePublicPackagePriceEstimate(
  input: PublicPackagePriceEstimateInput
): PublicPackagePriceEstimateResult {
  const adults = Math.max(1, Math.trunc(Number(input.adultsCount) || 1));
  const children = Math.max(0, Math.trunc(Number(input.childrenCount) || 0));
  const infants = Math.max(0, Math.trunc(Number(input.infantsCount) || 0));
  const totalTravellers = adults + children + infants;

  const baseUnit =
    typeof input.unitAdultPrice === 'number' && Number.isFinite(input.unitAdultPrice) && input.unitAdultPrice > 0
      ? input.unitAdultPrice
      : null;

  const singlePrice =
    typeof input.singleOccupancyPrice === 'number' &&
    Number.isFinite(input.singleOccupancyPrice) &&
    input.singleOccupancyPrice > 0
      ? input.singleOccupancyPrice
      : null;

  const childRate =
    typeof input.childPrice === 'number' && Number.isFinite(input.childPrice) && input.childPrice > 0
      ? input.childPrice
      : null;

  const infantRate =
    typeof input.infantPrice === 'number' && Number.isFinite(input.infantPrice) && input.infantPrice > 0
      ? input.infantPrice
      : null;

  const capacityPerRoom = getOccupancyCapacity(input.occupancyType);
  const roomsNeeded = Math.max(1, Math.ceil(adults / capacityPerRoom));
  const isGroupFlatPrice = input.pricingMode === 'GROUP';

  if (baseUnit === null) {
    return {
      hasPrice: false,
      isGroupFlatPrice,
      adultsCount: adults,
      childrenCount: children,
      infantsCount: infants,
      totalTravellers,
      unitAdultPrice: null,
      effectiveAdultUnitPrice: null,
      childUnitPrice: childRate,
      infantUnitPrice: infantRate,
      childRateDefined: childRate !== null,
      infantRateDefined: infantRate !== null,
      adultsSubtotal: 0,
      childrenSubtotal: 0,
      infantsSubtotal: 0,
      estimatedTotal: null,
      roomsNeeded,
      capacityPerRoom,
      isOddRooming: false,
      requiresConfirmation: true,
      roomingNote: null,
    };
  }

  let effectiveAdultUnitPrice = baseUnit;
  let adultsSubtotal = 0;
  let isOddRooming = false;
  let requiresConfirmation = false;
  let roomingNote: string | null = null;

  if (isGroupFlatPrice) {
    adultsSubtotal = baseUnit;
    requiresConfirmation = true;
    roomingNote = 'Group package base rate; per-person adjustments subject to confirmation.';
  } else {
    const isSharingOccupancy =
      !input.occupancyType ||
      input.occupancyType === 'DOUBLE_SHARING' ||
      input.occupancyType === 'TRIPLE_SHARING' ||
      input.occupancyType === 'FOUR_SHARING';

    if (adults === 1 && isSharingOccupancy) {
      if (singlePrice !== null) {
        effectiveAdultUnitPrice = singlePrice;
        adultsSubtotal = singlePrice;
        roomingNote = '1 room (Single occupancy rate applied for 1 adult).';
      } else {
        adultsSubtotal = baseUnit;
        isOddRooming = true;
        requiresConfirmation = true;
        roomingNote = '1 room (Single supplement applies on sharing rate — final quote on confirmation).';
      }
    } else {
      const remainder = adults % capacityPerRoom;
      if (isSharingOccupancy && remainder !== 0) {
        isOddRooming = true;
        requiresConfirmation = true;
        if (remainder === 1 && singlePrice !== null) {
          adultsSubtotal = (adults - 1) * baseUnit + singlePrice;
          roomingNote = `${roomsNeeded} rooms (${adults - 1} sharing + 1 single occupancy).`;
        } else {
          adultsSubtotal = adults * baseUnit;
          roomingNote = `${roomsNeeded} rooms needed for ${adults} adults (odd-pax rooming/extra-bed supplement may apply).`;
        }
      } else {
        adultsSubtotal = adults * baseUnit;
        roomingNote = `${roomsNeeded} ${roomsNeeded === 1 ? 'room' : 'rooms'} (${
          input.occupancyType === 'SINGLE_OCCUPANCY'
            ? 'Single Occupancy'
            : input.occupancyType === 'TRIPLE_SHARING'
            ? 'Triple Sharing'
            : input.occupancyType === 'FOUR_SHARING'
            ? 'Four Sharing'
            : 'Double / Twin Sharing'
        }).`;
      }
    }
  }

  const childrenSubtotal = children > 0 && childRate !== null ? children * childRate : 0;
  const infantsSubtotal = infants > 0 && infantRate !== null ? infants * infantRate : 0;

  if (children > 0 && childRate === null) {
    requiresConfirmation = true;
  }
  if (infants > 0 && infantRate === null) {
    requiresConfirmation = true;
  }

  const estimatedTotal = Math.round(adultsSubtotal + childrenSubtotal + infantsSubtotal);

  return {
    hasPrice: true,
    isGroupFlatPrice,
    adultsCount: adults,
    childrenCount: children,
    infantsCount: infants,
    totalTravellers,
    unitAdultPrice: baseUnit,
    effectiveAdultUnitPrice,
    childUnitPrice: childRate,
    infantUnitPrice: infantRate,
    childRateDefined: childRate !== null,
    infantRateDefined: infantRate !== null,
    adultsSubtotal: Math.round(adultsSubtotal),
    childrenSubtotal: Math.round(childrenSubtotal),
    infantsSubtotal: Math.round(infantsSubtotal),
    estimatedTotal,
    roomsNeeded,
    capacityPerRoom,
    isOddRooming,
    requiresConfirmation,
    roomingNote,
  };
}
