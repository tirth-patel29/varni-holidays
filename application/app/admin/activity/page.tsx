import { redirect } from 'next/navigation';

/**
 * Customer Activity Stream has been removed from the CRM navigation.
 * Historical audit and activity records remain preserved in PostgreSQL.
 */
export default function RemovedCustomerActivityPage() {
  redirect('/admin');
}
