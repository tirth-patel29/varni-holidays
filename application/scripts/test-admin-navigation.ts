import assert from 'node:assert/strict';
import { AdminNavCategory, normalizePathname, resolveActiveAdminNav } from '../lib/admin/navigation';

const testCategories: AdminNavCategory<string>[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: 'dashboard',
    defaultHref: '/admin',
    children: [
      { id: 'overview-business', label: 'Business Overview', href: '/admin', exactOnly: true },
      { id: 'overview-tasks', label: 'Staff Tasks', href: '/admin/tasks' },
      { id: 'overview-inbox', label: 'Priority Inbox', href: '/admin?tab=inbox' },
      { id: 'overview-activity', label: 'Recent Activity', href: '/admin?tab=activity' },
    ],
  },
  {
    id: 'crm',
    label: 'Customers & CRM',
    icon: 'users',
    defaultHref: '/admin/enquiries',
    children: [
      { id: 'crm-enquiries', label: 'All Enquiries', href: '/admin/enquiries' },
      { id: 'crm-leads', label: 'Lead Pipeline', href: '/admin/leads' },
      { id: 'crm-customers', label: 'All Customers', href: '/admin/customers' },
      { id: 'crm-segments', label: 'Customer Segments', href: '/admin/customers/segments' },
    ],
  },
  {
    id: 'bookings',
    label: 'Bookings & Operations',
    icon: 'bookmark',
    defaultHref: '/admin/bookings',
    children: [
      { id: 'bookings-all', label: 'All Bookings', href: '/admin/bookings' },
      { id: 'bookings-flights', label: 'Flight Bookings', href: '/admin/bookings/flights' },
      { id: 'bookings-flight-hold-queue', label: 'Flight Hold Queue', href: '/admin/bookings/flights/hold-queue' },
      { id: 'bookings-flight-reminders', label: 'Issuance Reminders', href: '/admin/bookings/flights/reminders' },
      { id: 'bookings-hotel', label: 'Hotel Bookings', href: '/admin/bookings?service=HOTEL' },
      { id: 'bookings-package', label: 'Tour Package Bookings', href: '/admin/bookings?service=PACKAGE' },
    ],
  },
  {
    id: 'sales',
    label: 'Sales & Finance',
    icon: 'credit',
    defaultHref: '/admin/quotations',
    children: [
      { id: 'sales-quotations', label: 'Quotations', href: '/admin/quotations' },
      { id: 'sales-payments', label: 'Payments', href: '/admin/payments', exactOnly: true },
      { id: 'sales-payments-pending', label: 'Pending Payments', href: '/admin/payments/pending' },
    ],
  },
  {
    id: 'communications',
    label: 'Communications',
    icon: 'message',
    defaultHref: '/admin/communications/visa',
    children: [
      { id: 'comm-visa', label: 'Visa Management', href: '/admin/communications/visa' },
      { id: 'comm-visa-templates', label: 'Visa Email Templates', href: '/admin/communications/visa/templates' },
      { id: 'comm-history', label: 'Communication History', href: '/admin/communications', exactOnly: true },
      { id: 'comm-emails', label: 'Email Records', href: '/admin/communications/emails' },
      { id: 'comm-whatsapp', label: 'WhatsApp Records', href: '/admin/communications/whatsapp' },
      { id: 'comm-calls', label: 'Call Logs', href: '/admin/communications/calls' },
      { id: 'comm-templates', label: 'Templates', href: '/admin/communications/templates' },
    ],
  },
  {
    id: 'reports',
    label: 'Reports & Analytics',
    icon: 'chart',
    defaultHref: '/admin/reports',
    children: [
      { id: 'reports-business', label: 'Business Performance', href: '/admin/reports', exactOnly: true },
      { id: 'reports-enquiries', label: 'Enquiry Analytics', href: '/admin/reports/enquiries' },
    ],
  },
];

// 1. Communications regression cases
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin/communications/visa/templates'),
  { activeItemId: 'comm-visa-templates', activeCategoryId: 'communications' }
);
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin/communications/visa/templates/'),
  { activeItemId: 'comm-visa-templates', activeCategoryId: 'communications' }
);
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin/communications/whatsapp'),
  { activeItemId: 'comm-whatsapp', activeCategoryId: 'communications' }
);
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin/communications'),
  { activeItemId: 'comm-history', activeCategoryId: 'communications' }
);
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin/communications/visa/123'),
  { activeItemId: 'comm-visa', activeCategoryId: 'communications' }
);

// 2. Bookings & Operations regression cases
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin/bookings/flights/hold-queue'),
  { activeItemId: 'bookings-flight-hold-queue', activeCategoryId: 'bookings' }
);
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin/bookings'),
  { activeItemId: 'bookings-all', activeCategoryId: 'bookings' }
);
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin/bookings/flights'),
  { activeItemId: 'bookings-flights', activeCategoryId: 'bookings' }
);
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin/bookings/flights/reminders'),
  { activeItemId: 'bookings-flight-reminders', activeCategoryId: 'bookings' }
);
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin/bookings/flights/issued'),
  { activeItemId: 'bookings-flights', activeCategoryId: 'bookings' }
);
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin/bookings', new URLSearchParams('service=HOTEL')),
  { activeItemId: 'bookings-hotel', activeCategoryId: 'bookings' }
);
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin/bookings', new URLSearchParams('page=2')),
  { activeItemId: 'bookings-all', activeCategoryId: 'bookings' }
);

// 3. Dynamic detail pages, siblings, and query/hash normalization
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin/customers/segments'),
  { activeItemId: 'crm-segments', activeCategoryId: 'crm' }
);
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin/customers/cust-42'),
  { activeItemId: 'crm-customers', activeCategoryId: 'crm' }
);
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin/payments/pending'),
  { activeItemId: 'sales-payments-pending', activeCategoryId: 'sales' }
);
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin/reports/enquiries'),
  { activeItemId: 'reports-enquiries', activeCategoryId: 'reports' }
);
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin', new URLSearchParams('tab=inbox')),
  { activeItemId: 'overview-inbox', activeCategoryId: 'overview' }
);
assert.deepEqual(
  resolveActiveAdminNav(testCategories, '/admin/'),
  { activeItemId: 'overview-business', activeCategoryId: 'overview' }
);
assert.equal(normalizePathname('/admin/bookings/?foo=bar#top'), '/admin/bookings');

console.log('ALL_ADMIN_NAVIGATION_TESTS_PASSED (19/19)');
