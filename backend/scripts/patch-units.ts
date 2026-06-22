import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const UNIT_PATCHES: Array<{ name: string; unit: string }> = [
  { name: 'Veg Poha',        unit: '1 Plate'   },
  { name: 'Idli Sambar',     unit: '1 Plate'   },
  { name: 'Dal Rice',        unit: '1 Portion' },
  { name: 'Chicken Biryani', unit: '1 Portion' },
  { name: 'Samosa (2 pcs)',  unit: '1 Pkt'     },
  { name: 'Masala Chai',     unit: '1 Cup'     },
  { name: 'Cold Coffee',     unit: '250 Ml'    },
  { name: 'Gulab Jamun',     unit: '1 Piece'   },
];

async function main() {
  for (const patch of UNIT_PATCHES) {
    const result = await prisma.menuItem.updateMany({
      where: { name: patch.name },
      data:  { unit: patch.unit },
    });
    console.log(`${patch.name} → ${patch.unit} (${result.count} row${result.count !== 1 ? 's' : ''})`);
  }
  console.log('\n✓ Unit patch complete');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
