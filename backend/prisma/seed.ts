/**
 * Prisma seed — bootstraps admin user, categories, and menu items.
 * Run: pnpm db:seed   (which runs: tsx prisma/seed.ts)
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // Ensure order_number_seq exists (Prisma doesn't manage raw sequences)
  await prisma.$executeRawUnsafe(`
    CREATE SEQUENCE IF NOT EXISTS order_number_seq START 1000 INCREMENT 1;
  `);

  // ── Admin user ──────────────────────────────────────────────
  const passwordHash = await bcrypt.hash('Admin@1234', 12);
  const admin = await prisma.user.upsert({
    where:  { email: 'admin@canteen.local' },
    create: {
      fullName:     'System Admin',
      email:        'admin@canteen.local',
      passwordHash,
      role:         'admin',
      status:       'active',
      mfaEnabled:   false,
    },
    update: {},
  });
  console.log(`✓ Admin user: ${admin.email}`);

  // ── Categories ───────────────────────────────────────────────
  const categories = [
    { name: 'Breakfast',  displayOrder: 1 },
    { name: 'Lunch',      displayOrder: 2 },
    { name: 'Snacks',     displayOrder: 3 },
    { name: 'Beverages',  displayOrder: 4 },
    { name: 'Desserts',   displayOrder: 5 },
  ];

  const createdCats: Record<string, string> = {};
  for (const cat of categories) {
    const existing = await prisma.category.findFirst({ where: { name: cat.name } });
    if (existing) {
      createdCats[cat.name] = existing.id;
    } else {
      const created = await prisma.category.create({
        data: { ...cat, isActive: true, createdById: admin.id },
      });
      createdCats[cat.name] = created.id;
    }
  }
  console.log(`✓ Categories: ${Object.keys(createdCats).join(', ')}`);

  // ── Menu items ───────────────────────────────────────────────
  const items = [
    { categoryName: 'Breakfast', name: 'Veg Poha',        unit: '1 Plate',   basePrice: 40,  currentPrice: 40,  dietaryType: 'veg',     preparationTimeMins: 10, isFeatured: false },
    { categoryName: 'Breakfast', name: 'Idli Sambar',     unit: '1 Plate',   basePrice: 50,  currentPrice: 50,  dietaryType: 'veg',     preparationTimeMins: 12, isFeatured: true  },
    { categoryName: 'Lunch',     name: 'Dal Rice',        unit: '1 Portion', basePrice: 80,  currentPrice: 80,  dietaryType: 'veg',     preparationTimeMins: 20, isFeatured: true  },
    { categoryName: 'Lunch',     name: 'Chicken Biryani', unit: '1 Portion', basePrice: 120, currentPrice: 120, dietaryType: 'non_veg', preparationTimeMins: 25, isFeatured: true  },
    { categoryName: 'Snacks',    name: 'Samosa (2 pcs)',  unit: '1 Pkt',     basePrice: 30,  currentPrice: 30,  dietaryType: 'veg',     preparationTimeMins: 5,  isFeatured: false },
    { categoryName: 'Beverages', name: 'Masala Chai',     unit: '1 Cup',     basePrice: 15,  currentPrice: 15,  dietaryType: 'veg',     preparationTimeMins: 5,  isFeatured: false },
    { categoryName: 'Beverages', name: 'Cold Coffee',     unit: '250 Ml',    basePrice: 60,  currentPrice: 60,  dietaryType: 'veg',     preparationTimeMins: 7,  isFeatured: true  },
    { categoryName: 'Desserts',  name: 'Gulab Jamun',     unit: '1 Piece',   basePrice: 35,  currentPrice: 35,  dietaryType: 'veg',     preparationTimeMins: 5,  isFeatured: false },
  ] as const;

  for (const item of items) {
    const categoryId = createdCats[item.categoryName];
    const existing = await prisma.menuItem.findFirst({ where: { name: item.name, categoryId } });
    if (!existing) {
      await prisma.menuItem.create({
        data: {
          categoryId,
          name:                item.name,
          unit:                item.unit,
          basePrice:           item.basePrice,
          currentPrice:        item.currentPrice,
          dietaryType:         item.dietaryType as any,
          preparationTimeMins: item.preparationTimeMins,
          isFeatured:          item.isFeatured,
          status:              'available',
          createdById:         admin.id,
        },
      });
    }
  }
  console.log(`✓ Menu items seeded`);

  // ── Default station ───────────────────────────────────────────
  await prisma.station.upsert({
    where:  { terminalId: 'KIOSK-001' },
    create: { name: 'Main Counter', terminalId: 'KIOSK-001', isActive: true },
    update: {},
  });
  console.log(`✓ Station: Main Counter`);

  console.log('\n🎉 Seed complete. Login: admin@canteen.local / Admin@1234');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
