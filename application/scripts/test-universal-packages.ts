import assert from 'node:assert/strict';
import { prisma } from '../lib/prisma';
import {
  getAdminPackageById,
  getPublishedPackageBySlug,
  listPublishedPackages,
  publishPackage,
  savePackageDraft,
  setPackageStatus,
} from '../lib/packages/package-service';
import { submitPackageEnquiry } from '../app/actions/enquiries';
import {
  listAdminPackagesAction,
  publishPackageAction,
  savePackageDraftAction,
} from '../app/actions/packages';
import { DEFAULT_ROLE_PERMISSIONS, hasPermission } from '../lib/auth/rbac';

function makeDays(count: number) {
  return Array.from({ length: count }, (_, idx) => ({
    dayNumber: idx + 1,
    title: `Day ${idx + 1}: Test Activity`,
    description: `Detailed itinerary description for day ${idx + 1} with sightseeing and transfers.`,
    stayDestination: `City ${idx + 1}`,
    activities: ['Sightseeing', 'Evening Leisure'],
    mealsIncluded: 'Breakfast & Dinner',
  }));
}

async function main() {
  process.env.RESEND_API_KEY = '';

  const createdPackageIds: string[] = [];
  const createdLeadIds: string[] = [];
  const createdCustomerIds: string[] = [];
  const createdRecordsLog: Array<{ type: string; id: string; label: string; createdAt: string }> = [];

  try {
    const admin = await prisma.user.findFirst({
      where: { isDeleted: false, status: 'ACTIVE' },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    assert.ok(admin, 'Active admin user required for tests');

    console.log('1. Creating 3D/2N, 5D/4N, and 12D/11N packages...');
    for (const [days, nights, label] of [
      [3, 2, 'goa-3d2n-pkg-test'],
      [5, 4, 'kashmir-5d4n-pkg-test'],
      [12, 11, 'europe-12d11n-pkg-test'],
    ] as Array<[number, number, string]>) {
      const res = await savePackageDraft(
        {
          title: `Test Universal Package ${days}D/${nights}N`,
          slug: `${label}-${Date.now()}`,
          destination: 'Test Destination',
          category: 'Family Holidays',
          durationDays: days,
          durationNights: nights,
          overview: `Complete ${days} days and ${nights} nights itinerary package for automated testing.`,
          itineraries: makeDays(days),
          variants: [
            {
              name: 'Standard',
              pricingMode: 'PER_PERSON',
              adultPrice: 15000,
              childPrice: 10000,
              isDefault: true,
              isActive: true,
            },
            {
              name: 'Deluxe',
              pricingMode: 'PER_PERSON',
              adultPrice: 22000,
              childPrice: 15000,
              isDefault: false,
              isActive: true,
            },
            {
              name: 'Premium',
              pricingMode: 'PER_PERSON',
              adultPrice: 32000,
              childPrice: 21000,
              isDefault: false,
              isActive: true,
            },
          ],
          departures: [
            {
              departureType: 'FIXED',
              departureDate: '2027-05-15',
              label: 'Fixed May Batch',
              totalSeats: 20,
              availableSeats: 12,
              status: 'AVAILABLE',
              isActive: true,
            },
            {
              departureType: 'FLEXIBLE',
              departureDate: null,
              label: 'Flexible Custom Dates',
              status: 'ON_REQUEST',
              isActive: true,
            },
          ],
        },
        admin.id
      );
      assert.equal(res.success, true, `Failed creating ${days}D/${nights}N: ${res.error}`);
      assert.ok(res.package);
      createdPackageIds.push(res.package.id);
      createdRecordsLog.push({
        type: 'Package',
        id: res.package.id,
        label: res.package.slug,
        createdAt: res.package.createdAt,
      });
      assert.equal(res.package.itineraries.length, days, `Expected ${days} itinerary days`);
      assert.equal(res.package.variants.length, 3, 'Expected Standard, Deluxe, Premium variants');
      assert.equal(res.package.departures.length, 2, 'Expected FIXED + FLEXIBLE departures');
    }
    console.log('   ✓ 3D/2N, 5D/4N, 12D/11N packages + 3 variants + departures verified');

    console.log('2. Testing itinerary editing & independent variant pricing...');
    const targetPkgId = createdPackageIds[0];
    const existingPkg = await getAdminPackageById(targetPkgId);
    assert.ok(existingPkg);
    const editedRes = await savePackageDraft(
      {
        ...existingPkg,
        itineraries: [
          ...existingPkg.itineraries.slice(0, 2),
          {
            ...existingPkg.itineraries[2],
            title: 'Day 3: Edited Departure Day',
            activities: ['Updated Activity 1', 'Updated Activity 2'],
          },
        ],
      },
      admin.id
    );
    assert.equal(editedRes.success, true);
    assert.equal(editedRes.package?.itineraries[2].title, 'Day 3: Edited Departure Day');
    assert.equal(editedRes.package?.variants[0].adultPrice, 15000);
    assert.equal(editedRes.package?.variants[1].adultPrice, 22000);
    assert.equal(editedRes.package?.variants[2].adultPrice, 32000);
    console.log('   ✓ Itinerary editing & independent variant pricing verified');

    console.log('3. Testing incomplete draft save & preventing incomplete publication...');
    const incompleteDraftRes = await savePackageDraft(
      {
        title: 'Incomplete Draft Package Test',
        slug: `incomplete-draft-${Date.now()}`,
        destination: '',
        durationDays: 4,
        durationNights: 3,
        overview: 'Short',
        itineraries: [],
        variants: [],
      },
      admin.id
    );
    assert.equal(incompleteDraftRes.success, true, 'Incomplete draft should save cleanly');
    assert.ok(incompleteDraftRes.package);
    createdPackageIds.push(incompleteDraftRes.package.id);
    createdRecordsLog.push({
      type: 'Package',
      id: incompleteDraftRes.package.id,
      label: incompleteDraftRes.package.slug,
      createdAt: incompleteDraftRes.package.createdAt,
    });
    assert.equal(incompleteDraftRes.package.status, 'DRAFT');

    const badPubRes = await publishPackage(incompleteDraftRes.package.id, admin.id);
    assert.equal(badPubRes.success, false, 'Incomplete package MUST NOT publish');
    assert.ok((badPubRes.errors || []).length > 0, 'Expected validation errors on publish');
    console.log('   ✓ Incomplete draft saved & incomplete publish blocked:', badPubRes.errors?.[0]);

    console.log('4. Testing publish & public listing/detail visibility...');
    const pubRes = await publishPackage(targetPkgId, admin.id);
    assert.equal(pubRes.success, true, `Valid package publish failed: ${pubRes.errors?.join('; ')}`);

    const publicList = await listPublishedPackages();
    assert.ok(
      publicList.some((p) => p.id === targetPkgId),
      'Published package must appear in public listing'
    );
    assert.ok(
      !publicList.some((p) => p.id === incompleteDraftRes.package!.id),
      'Draft package must NOT appear in public listing'
    );

    const publicDetail = await getPublishedPackageBySlug(pubRes.package!.slug);
    assert.ok(publicDetail, 'Published package detail should resolve by slug');
    assert.equal(publicDetail.variants.length, 3);
    const hiddenDraftDetail = await getPublishedPackageBySlug(incompleteDraftRes.package.slug);
    assert.equal(hiddenDraftDetail, null, 'Draft package must NOT resolve publicly');
    console.log('   ✓ Public listing & detail visibility verified');

    console.log('5. Testing package enquiry CRM lead creation & customer deduplication...');
    const testPhone = '9999988877';
    const testEmail = 'pkg-e2e-test@varniholidays.test';
    const deluxeVariant = publicDetail.variants.find((v: any) => v.name === 'Deluxe')!;
    const enq1 = await submitPackageEnquiry({
      fullName: 'Universal Pkg Test Guest',
      email: testEmail,
      phoneCountryCode: '+91',
      phoneNumber: testPhone,
      packageSlug: publicDetail.slug,
      packageTitle: publicDetail.title,
      destination: publicDetail.destination,
      variantId: deluxeVariant.id,
      variantName: deluxeVariant.name,
      duration: '2N/3D',
      hotelTier: deluxeVariant.name,
      adultsCount: 2,
      childrenWithBedCount: 1,
      roomsCount: 1,
      preferredTravelDate: '2027-05-15',
      specialRequests: 'Vegetarian meals preferred',
    });
    assert.equal(enq1.success, true, `Enquiry 1 failed: ${enq1.error}`);
    assert.ok(enq1.referenceId);

    const lead1 = await prisma.lead.findUnique({
      where: { referenceId: enq1.referenceId! },
      include: { packageDetail: true, customer: true },
    });
    assert.ok(lead1 && lead1.packageDetail, 'Linked Lead and PackageEnquiryDetail not found');
    assert.equal(lead1.packageDetail.packageId, targetPkgId);
    assert.equal(lead1.packageDetail.variantId, deluxeVariant.id);
    assert.equal(Number(lead1.packageDetail.quotedUnitPriceInr), 22000);
    createdLeadIds.push(lead1.id);
    createdCustomerIds.push(lead1.customerId);
    createdRecordsLog.push({
      type: 'Lead',
      id: lead1.id,
      label: lead1.referenceId,
      createdAt: lead1.createdAt.toISOString(),
    });
    createdRecordsLog.push({
      type: 'Customer',
      id: lead1.customerId,
      label: lead1.customer.phoneNumber,
      createdAt: lead1.customer.createdAt.toISOString(),
    });

    // Second enquiry with same phone must deduplicate Customer
    const enq2 = await submitPackageEnquiry({
      fullName: 'Universal Pkg Test Guest',
      email: testEmail,
      phoneCountryCode: '+91',
      phoneNumber: testPhone,
      packageSlug: publicDetail.slug,
      variantId: deluxeVariant.id,
      variantName: deluxeVariant.name,
      adultsCount: 2,
    });
    assert.equal(enq2.success, true);
    const lead2 = await prisma.lead.findUnique({ where: { referenceId: enq2.referenceId! } });
    assert.ok(lead2);
    createdLeadIds.push(lead2.id);
    assert.equal(lead2.customerId, lead1.customerId, 'Customer deduplication by phone failed');
    console.log('   ✓ Linked CRM lead + variant pricing + customer deduplication verified');

    console.log('6. Testing RBAC permissions & package archiving preservation...');
    assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS.ADMIN, 'packages.manage'), true);
    assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS.SALES_EXECUTIVE, 'packages.manage'), false);

    // Unauthenticated server actions must reject / fail closed
    const unauthList = await listAdminPackagesAction();
    assert.equal(unauthList.success, false, 'Unauthenticated listAdminPackagesAction must fail');
    const unauthSave = await savePackageDraftAction({ title: 'Hack', durationDays: 2, durationNights: 1 });
    assert.equal(unauthSave.success, false, 'Unauthenticated savePackageDraftAction must fail');
    const unauthPub = await publishPackageAction(targetPkgId);
    assert.equal(unauthPub.success, false, 'Unauthenticated publishPackageAction must fail');

    // Archive package and verify linked leads remain intact
    const archRes = await setPackageStatus(targetPkgId, 'ARCHIVED', admin.id);
    assert.equal(archRes.success, true);
    const afterArchiveList = await listPublishedPackages();
    assert.ok(!afterArchiveList.some((p) => p.id === targetPkgId), 'Archived package must not appear publicly');
    const preservedLead = await prisma.lead.findUnique({ where: { id: lead1.id } });
    assert.ok(preservedLead, 'Archiving package must preserve linked CRM leads');
    console.log('   ✓ RBAC fail-closed & archive preservation verified');

    console.log('\nALL UNIVERSAL PACKAGE SYSTEM TESTS PASSED!');
  } finally {
    console.log('\n--- TEST DATA OWNERSHIP & CLEANUP ---');
    console.log('Created records:', JSON.stringify(createdRecordsLog));

    const exactLeadIds = Array.from(new Set(createdLeadIds));
    const exactCustIds = Array.from(new Set(createdCustomerIds));
    const exactPkgIds = Array.from(new Set(createdPackageIds));

    if (exactLeadIds.length > 0) {
      await prisma.leadActivity.deleteMany({ where: { leadId: { in: exactLeadIds } } });
      await prisma.packageEnquiryDetail.deleteMany({ where: { leadId: { in: exactLeadIds } } });
      await prisma.auditLog.deleteMany({ where: { entityId: { in: exactLeadIds } } });
      await prisma.lead.deleteMany({ where: { id: { in: exactLeadIds } } });
    }
    if (exactCustIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { entityId: { in: exactCustIds } } });
      await prisma.customer.deleteMany({ where: { id: { in: exactCustIds } } });
    }
    if (exactPkgIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { entityId: { in: exactPkgIds } } });
      await prisma.package.deleteMany({ where: { id: { in: exactPkgIds } } });
    }

    const remLeads = exactLeadIds.length > 0 ? await prisma.lead.count({ where: { id: { in: exactLeadIds } } }) : 0;
    const remCusts = exactCustIds.length > 0 ? await prisma.customer.count({ where: { id: { in: exactCustIds } } }) : 0;
    const remPkgs = exactPkgIds.length > 0 ? await prisma.package.count({ where: { id: { in: exactPkgIds } } }) : 0;

    console.log(`Cleanup verified: remainingLeads=${remLeads}, remainingCustomers=${remCusts}, remainingPackages=${remPkgs}`);
    assert.equal(remLeads, 0);
    assert.equal(remCusts, 0);
    assert.equal(remPkgs, 0);
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('UNIVERSAL PACKAGE TEST FAILED:', err);
  process.exit(1);
});
