import { prisma } from '../lib/prisma';

const CANONICAL_ROLES = [
  {
    code: 'SUPER_ADMIN',
    name: 'Super Admin',
    description: 'Complete access to all modules, role management, user revocation, and security controls.',
    isSystem: true,
  },
  {
    code: 'ADMIN',
    name: 'Admin',
    description: 'View team, invite members, and manage permitted operations without user revocation or SUPER ADMIN controls.',
    isSystem: true,
  },
  {
    code: 'SALES',
    name: 'Sales',
    description: 'Sales operations, finance ledgers, payments, quotations, bookings, and customer/enquiry workflows.',
    isSystem: true,
  },
  {
    code: 'TRAVEL_SPECIALIST',
    name: 'Travel Specialist',
    description: 'Focused access to Overview, Bookings, and Inquiries only.',
    isSystem: true,
  },
];

function mapLegacyRole(code: string): 'SUPER_ADMIN' | 'ADMIN' | 'SALES' | 'TRAVEL_SPECIALIST' {
  const c = code.toUpperCase();
  if (c === 'OWNER' || c === 'SUPER_ADMIN') return 'SUPER_ADMIN';
  if (c === 'ADMIN' || c === 'OPERATIONS_MANAGER') return 'ADMIN';
  if (c === 'SALES' || c === 'SALES_MANAGER' || c === 'ACCOUNTANT') return 'SALES';
  return 'TRAVEL_SPECIALIST';
}

async function main() {
  const roleMap = new Map<string, string>();
  for (const r of CANONICAL_ROLES) {
    const dbRole = await prisma.role.upsert({
      where: { code: r.code },
      update: { name: r.name, description: r.description, isSystem: true },
      create: r,
    });
    roleMap.set(r.code, dbRole.id);
  }

  const users = await prisma.user.findMany({
    where: { isDeleted: false },
    include: { userRoles: { include: { role: true } } },
  });

  for (const u of users) {
    const codes = u.userRoles.map((ur) => ur.role.code);
    // Preserve SUPER_ADMIN if any assigned role is OWNER or SUPER_ADMIN
    const targetCode = codes.some((c) => c === 'OWNER' || c === 'SUPER_ADMIN')
      ? 'SUPER_ADMIN'
      : mapLegacyRole(codes[0] || 'TRAVEL_SPECIALIST');

    const targetRoleId = roleMap.get(targetCode)!;
    const alreadyExact = u.userRoles.length === 1 && u.userRoles[0].roleId === targetRoleId;
    if (!alreadyExact) {
      await prisma.userRole.deleteMany({ where: { userId: u.id } });
      await prisma.userRole.create({
        data: { userId: u.id, roleId: targetRoleId },
      });
      console.log(`Migrated ${u.email}: [${codes.join(', ')}] -> ${targetCode}`);
    }
  }

  console.log('4-role RBAC migration complete.');
}

main()
  .catch((err) => {
    console.error('Migration error:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
