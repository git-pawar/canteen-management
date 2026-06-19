-- ============================================================
--  CMS Seed Data  —  run AFTER schema.sql
-- ============================================================

-- Order number sequence (separate from receipt_seq)
CREATE SEQUENCE IF NOT EXISTS order_number_seq START 1000 INCREMENT 1;

-- ── Default Admin user ──────────────────────────────────────
-- Password: Admin@1234  (bcrypt hash — CHANGE IN PRODUCTION)
INSERT INTO users (
  id, full_name, email, password_hash, role, status, mfa_enabled
) VALUES (
  gen_random_uuid(),
  'System Admin',
  'admin@canteen.local',
  '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TiGTqmgFaEjxBz5QzI6k5VmdCBry',  -- Admin@1234
  'admin',
  'active',
  false
) ON CONFLICT (email) DO NOTHING;

-- ── Sample categories ────────────────────────────────────────
INSERT INTO categories (id, name, description, display_order, is_active) VALUES
  ('a1000000-0000-0000-0000-000000000001', 'Breakfast',   'Morning meals',      1, true),
  ('a1000000-0000-0000-0000-000000000002', 'Lunch',       'Afternoon meals',    2, true),
  ('a1000000-0000-0000-0000-000000000003', 'Snacks',      'Quick bites',        3, true),
  ('a1000000-0000-0000-0000-000000000004', 'Beverages',   'Hot & cold drinks',  4, true),
  ('a1000000-0000-0000-0000-000000000005', 'Desserts',    'Sweet treats',       5, true)
ON CONFLICT (id) DO NOTHING;

-- ── Sample menu items ────────────────────────────────────────
INSERT INTO menu_items (
  id, category_id, name, description, base_price, current_price,
  dietary_type, preparation_time_mins, status, is_featured, display_order
) VALUES
  ('b1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001',
   'Veg Poha',        'Light flattened rice with veggies',  40.00, 40.00, 'veg',     10, 'available', false, 1),
  ('b1000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000001',
   'Idli Sambar',     '3 idlis with sambar & chutney',       50.00, 50.00, 'veg',     12, 'available', true,  2),
  ('b1000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000002',
   'Dal Rice',        'Dal fry with steamed rice & pickle', 80.00, 80.00, 'veg',     20, 'available', true,  1),
  ('b1000000-0000-0000-0000-000000000004', 'a1000000-0000-0000-0000-000000000002',
   'Chicken Biryani', 'Aromatic chicken biryani + raita',  120.00,120.00, 'non_veg', 25, 'available', true,  2),
  ('b1000000-0000-0000-0000-000000000005', 'a1000000-0000-0000-0000-000000000003',
   'Samosa (2 pcs)',  'Crispy veg samosa with chutney',      30.00, 30.00, 'veg',      5, 'available', false, 1),
  ('b1000000-0000-0000-0000-000000000006', 'a1000000-0000-0000-0000-000000000004',
   'Masala Chai',     'Ginger cardamom tea',                 15.00, 15.00, 'veg',      5, 'available', false, 1),
  ('b1000000-0000-0000-0000-000000000007', 'a1000000-0000-0000-0000-000000000004',
   'Cold Coffee',     'Chilled blended coffee with ice',    60.00, 60.00, 'veg',      7, 'available', true,  2),
  ('b1000000-0000-0000-0000-000000000008', 'a1000000-0000-0000-0000-000000000005',
   'Gulab Jamun',     'Soft khoya dumplings in sugar syrup', 35.00, 35.00, 'veg',      5, 'available', false, 1)
ON CONFLICT (id) DO NOTHING;

-- ── Default station ──────────────────────────────────────────
INSERT INTO stations (id, name, description, terminal_id, is_active) VALUES
  ('c1000000-0000-0000-0000-000000000001', 'Main Counter', 'Primary serving counter', 'KIOSK-001', true)
ON CONFLICT (id) DO NOTHING;

-- ── System config defaults (idempotent) ──────────────────────
INSERT INTO system_config (key, value, description) VALUES
  ('canteen.name',    '"Company Canteen"', 'Canteen display name'),
  ('canteen.address', '"Ground Floor, Tower A"', 'Address on receipts'),
  ('canteen.gstin',   '"27AAAAA0000A1Z5"', 'GSTIN for tax receipts')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
