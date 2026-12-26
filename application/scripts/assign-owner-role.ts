import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const OWNER_EMAIL = 'neel248@gmail.com';

/**
 * Idempotent script to assign the exclusive OWNER role solely to neel248@gmail.com.
 * Run during deployment: npx tsx scripts/assign-owner-role.ts
 */
async function main() {
  const user = await prisma.user.findFirst({
    where: { email: { equals: OWNER_EMAIL, mode: 'insensitive' }, isDeleted: false },
    select: { id: true, fullName: true, email: true, status: true },
  });

  if (!user) {
    throw new Error(`Owner target user ${OWNER_EMAIL} not found in database.`);
  }

  const ownerRole = await prisma.role.upsert({
    where: { code: 'OWNER' },
    update: { name: 'Owner', isSystem: true },
    create: {
      code: 'OWNER',
      name: 'Owner',
      description: 'Exclusive business owner with complete authority including enquiry soft-deletion.',
      isSystem: true,
    },
  });

  await prisma.$transaction(async (tx) => {
    // Ensure NO other user holds OWNER
    await tx.userRole.deleteMany({
      where: {
        roleId: ownerRole.id,
        userId: { not: user.id },
      },
    });

    // Replace target user's roles with exclusive OWNER role
    await tx.userRole.deleteMany({ where: { userId: user.id } });
    await tx.userRole.create({
      data: {
        userId: user.id,
        roleId: ownerRole.id,
      },
    });
  });

  console.log(`Assigned exclusive OWNER role to ${user.fullName} (${user.email}, id=${user.id}).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
