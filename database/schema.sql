-- =============================================================
--  CANTEEN MANAGEMENT SYSTEM — PostgreSQL Database Schema
--  Version: 1.0.0  |  Engine: PostgreSQL 16+
-- =============================================================

-- Required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- =============================================================
--  CUSTOM TYPES (ENUMS)
-- =============================================================
CREATE TYPE user_role        AS ENUM ('admin', 'operator', 'employee');
CREATE TYPE user_status      AS ENUM ('active', 'inactive', 'suspended');
CREATE TYPE card_status      AS ENUM ('active', 'inactive', 'blocked', 'expired', 'lost');
CREATE TYPE item_status      AS ENUM ('available', 'out_of_stock', 'discontinued');
CREATE TYPE dietary_type     AS ENUM ('veg', 'non_veg', 'vegan', 'contains_egg');
CREATE TYPE order_status     AS ENUM ('pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled', 'refunded');
CREATE TYPE order_type       AS ENUM ('dine_in', 'takeaway');
CREATE TYPE payment_method   AS ENUM ('rfid_wallet', 'upi', 'credit_card', 'debit_card', 'net_banking', 'cash');
CREATE TYPE payment_status   AS ENUM ('pending', 'processing', 'success', 'failed', 'refunded', 'partially_refunded');
CREATE TYPE wallet_tx_type   AS ENUM ('credit', 'debit', 'refund', 'reversal');
CREATE TYPE wallet_tx_source AS ENUM ('admin_recharge', 'payment_gateway', 'order_deduction', 'order_refund', 'adjustment');
CREATE TYPE receipt_type     AS ENUM ('customer_receipt', 'kitchen_ticket');
CREATE TYPE printer_status   AS ENUM ('pending', 'printed', 'failed', 'reprinted');
CREATE TYPE discount_type    AS ENUM ('percentage', 'flat');
CREATE TYPE audit_action     AS ENUM ('create', 'update', 'delete', 'login', 'logout', 'rfid_scan', 'permission_change');

-- =============================================================
--  SCHEMA HELPER FUNCTION
-- =============================================================
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- =============================================================
--  1. USERS & AUTHENTICATION
-- =============================================================
CREATE TABLE users (
  id                  UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_code       VARCHAR(32)     UNIQUE,
  full_name           VARCHAR(128)    NOT NULL,
  email               VARCHAR(255)    UNIQUE NOT NULL,
  phone               VARCHAR(20),
  password_hash       TEXT            NOT NULL,
  role                user_role       NOT NULL DEFAULT 'employee',
  status              user_status     NOT NULL DEFAULT 'active',
  department          VARCHAR(128),
  designation         VARCHAR(128),
  photo_url           TEXT,
  mfa_secret          TEXT,
  mfa_enabled         BOOLEAN         NOT NULL DEFAULT FALSE,
  last_login_at       TIMESTAMPTZ,
  last_login_ip       INET,
  failed_login_count  INT             NOT NULL DEFAULT 0,
  locked_until        TIMESTAMPTZ,
  created_by          UUID            REFERENCES users(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  deleted_at          TIMESTAMPTZ
);

CREATE INDEX idx_users_role      ON users(role) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_status    ON users(status) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_email     ON users(email) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_emp_code  ON users(employee_code) WHERE employee_code IS NOT NULL;
CREATE INDEX idx_users_name_trgm ON users USING GIN (full_name gin_trgm_ops);

CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 1a. REFRESH TOKENS
CREATE TABLE refresh_tokens (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT        NOT NULL UNIQUE,
  device_info TEXT,
  ip_address  INET,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_refresh_tokens_user    ON refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_expires ON refresh_tokens(expires_at);

-- 1b. OPERATOR PERMISSIONS
CREATE TABLE operator_permissions (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  operator_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission_key  VARCHAR(64) NOT NULL,
  granted_by      UUID        NOT NULL REFERENCES users(id),
  granted_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at      TIMESTAMPTZ,
  UNIQUE (operator_id, permission_key)
);

CREATE INDEX idx_op_perms_operator ON operator_permissions(operator_id) WHERE revoked_at IS NULL;

-- =============================================================
--  2. RFID CARDS
-- =============================================================
CREATE TABLE rfid_cards (
  id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  card_uid_hash       TEXT        NOT NULL UNIQUE,
  employee_id         UUID        REFERENCES users(id) ON DELETE SET NULL,
  status              card_status NOT NULL DEFAULT 'active',
  issued_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  issued_by           UUID        NOT NULL REFERENCES users(id),
  expires_at          TIMESTAMPTZ,
  deactivated_at      TIMESTAMPTZ,
  deactivated_by      UUID        REFERENCES users(id),
  deactivation_reason TEXT,
  last_used_at        TIMESTAMPTZ,
  failed_scan_count   INT         NOT NULL DEFAULT 0,
  locked_until        TIMESTAMPTZ,
  notes               TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_rfid_employee ON rfid_cards(employee_id) WHERE status = 'active';
CREATE INDEX idx_rfid_status   ON rfid_cards(status);

CREATE TRIGGER trg_rfid_updated_at
BEFORE UPDATE ON rfid_cards
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2a. RFID SCAN LOG
CREATE TABLE rfid_scan_logs (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  card_uid_hash TEXT        NOT NULL,
  terminal_id   VARCHAR(64),
  scan_result   VARCHAR(32) NOT NULL,
  employee_id   UUID        REFERENCES users(id) ON DELETE SET NULL,
  scanned_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip_address    INET
);

CREATE INDEX idx_rfid_scan_card     ON rfid_scan_logs(card_uid_hash, scanned_at DESC);
CREATE INDEX idx_rfid_scan_terminal ON rfid_scan_logs(terminal_id, scanned_at DESC);
CREATE INDEX idx_rfid_scan_failures ON rfid_scan_logs(card_uid_hash, scanned_at DESC)
  WHERE scan_result != 'success';

-- =============================================================
--  3. WALLET
-- =============================================================
CREATE TABLE wallets (
  id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id     UUID            NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  balance         NUMERIC(12,2)   NOT NULL DEFAULT 0.00 CHECK (balance >= 0),
  total_credited  NUMERIC(12,2)   NOT NULL DEFAULT 0.00,
  total_debited   NUMERIC(12,2)   NOT NULL DEFAULT 0.00,
  created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_wallets_employee ON wallets(employee_id);

CREATE TRIGGER trg_wallets_updated_at
BEFORE UPDATE ON wallets
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3a. WALLET TRANSACTIONS
CREATE TABLE wallet_transactions (
  id               UUID                PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id        UUID                NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
  transaction_type wallet_tx_type      NOT NULL,
  source           wallet_tx_source    NOT NULL,
  amount           NUMERIC(12,2)       NOT NULL CHECK (amount > 0),
  balance_before   NUMERIC(12,2)       NOT NULL,
  balance_after    NUMERIC(12,2)       NOT NULL,
  reference_id     UUID,
  reference_type   VARCHAR(32),
  notes            TEXT,
  performed_by     UUID                REFERENCES users(id) ON DELETE SET NULL,
  created_at       TIMESTAMPTZ         NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_wallet_tx_wallet    ON wallet_transactions(wallet_id, created_at DESC);
CREATE INDEX idx_wallet_tx_reference ON wallet_transactions(reference_id) WHERE reference_id IS NOT NULL;
CREATE INDEX idx_wallet_tx_date      ON wallet_transactions(created_at DESC);

-- =============================================================
--  4. MENU — CATEGORIES & ITEMS
-- =============================================================
CREATE TABLE categories (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(128) NOT NULL,
  description   TEXT,
  image_url     TEXT,
  display_order INT          NOT NULL DEFAULT 0,
  is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
  created_by    UUID         REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_categories_active ON categories(display_order) WHERE is_active = TRUE;

CREATE TRIGGER trg_categories_updated_at
BEFORE UPDATE ON categories
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE menu_items (
  id                    UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id           UUID            NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  name                  VARCHAR(256)    NOT NULL,
  description           TEXT,
  image_url             TEXT,
  base_price            NUMERIC(10,2)   NOT NULL CHECK (base_price >= 0),
  current_price         NUMERIC(10,2)   NOT NULL CHECK (current_price >= 0),
  dietary_type          dietary_type    NOT NULL DEFAULT 'veg',
  allergens             TEXT[],
  preparation_time_mins INT             NOT NULL DEFAULT 10,
  status                item_status     NOT NULL DEFAULT 'available',
  is_featured           BOOLEAN         NOT NULL DEFAULT FALSE,
  display_order         INT             NOT NULL DEFAULT 0,
  sku                   VARCHAR(64)     UNIQUE,
  created_by            UUID            REFERENCES users(id) ON DELETE SET NULL,
  created_at            TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_items_category  ON menu_items(category_id) WHERE status != 'discontinued';
CREATE INDEX idx_items_status    ON menu_items(status);
CREATE INDEX idx_items_name_trgm ON menu_items USING GIN (name gin_trgm_ops);
CREATE INDEX idx_items_dietary   ON menu_items(dietary_type);
CREATE INDEX idx_items_featured  ON menu_items(is_featured) WHERE is_featured = TRUE;

CREATE TRIGGER trg_menu_items_updated_at
BEFORE UPDATE ON menu_items
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 4a. ITEM PRICE HISTORY
CREATE TABLE item_price_history (
  id             UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id        UUID            NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  old_price      NUMERIC(10,2)   NOT NULL,
  new_price      NUMERIC(10,2)   NOT NULL,
  reason         TEXT,
  changed_by     UUID            NOT NULL REFERENCES users(id),
  effective_from TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  created_at     TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_price_history_item ON item_price_history(item_id, effective_from DESC);

-- 4b. SCHEDULED PRICE CHANGES
CREATE TABLE scheduled_price_changes (
  id           UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id      UUID            NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  new_price    NUMERIC(10,2)   NOT NULL CHECK (new_price >= 0),
  effective_at TIMESTAMPTZ     NOT NULL,
  applied_at   TIMESTAMPTZ,
  created_by   UUID            NOT NULL REFERENCES users(id),
  created_at   TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_sched_price_pending ON scheduled_price_changes(effective_at)
  WHERE applied_at IS NULL;

-- 4c. DISCOUNTS
CREATE TABLE discounts (
  id              UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
  code            VARCHAR(32)     UNIQUE,
  name            VARCHAR(128)    NOT NULL,
  discount_type   discount_type   NOT NULL,
  value           NUMERIC(10,2)   NOT NULL CHECK (value > 0),
  max_discount    NUMERIC(10,2),
  min_order_value NUMERIC(10,2)   NOT NULL DEFAULT 0,
  applies_to      VARCHAR(32)     NOT NULL DEFAULT 'order',
  applies_to_id   UUID,
  is_active       BOOLEAN         NOT NULL DEFAULT TRUE,
  valid_from      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  valid_until     TIMESTAMPTZ,
  usage_limit     INT,
  usage_count     INT             NOT NULL DEFAULT 0,
  created_by      UUID            NOT NULL REFERENCES users(id),
  created_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_discounts_active ON discounts(valid_from, valid_until) WHERE is_active = TRUE;

CREATE TRIGGER trg_discounts_updated_at
BEFORE UPDATE ON discounts
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =============================================================
--  5. STATIONS
-- =============================================================
CREATE TABLE stations (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  name        VARCHAR(128) NOT NULL,
  description TEXT,
  terminal_id VARCHAR(64) UNIQUE,
  is_active   BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_stations_active ON stations(is_active);

CREATE TRIGGER trg_stations_updated_at
BEFORE UPDATE ON stations
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 5a. STATION OPERATORS
CREATE TABLE station_operators (
  station_id  UUID        NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
  operator_id UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_by UUID        NOT NULL REFERENCES users(id),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  removed_at  TIMESTAMPTZ,
  PRIMARY KEY (station_id, operator_id)
);

CREATE INDEX idx_station_operators ON station_operators(operator_id) WHERE removed_at IS NULL;

-- =============================================================
--  6. ORDERS
-- =============================================================
CREATE TABLE orders (
  id                   UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number         BIGSERIAL       UNIQUE NOT NULL,
  customer_id          UUID            REFERENCES users(id) ON DELETE SET NULL,
  customer_name        VARCHAR(128),
  rfid_card_id         UUID            REFERENCES rfid_cards(id) ON DELETE SET NULL,
  order_type           order_type      NOT NULL DEFAULT 'dine_in',
  status               order_status    NOT NULL DEFAULT 'pending',
  station_id           UUID            REFERENCES stations(id) ON DELETE SET NULL,
  subtotal             NUMERIC(10,2)   NOT NULL CHECK (subtotal >= 0),
  discount_amount      NUMERIC(10,2)   NOT NULL DEFAULT 0.00,
  discount_id          UUID            REFERENCES discounts(id) ON DELETE SET NULL,
  cgst_rate            NUMERIC(5,2)    NOT NULL DEFAULT 0.00,
  sgst_rate            NUMERIC(5,2)    NOT NULL DEFAULT 0.00,
  cgst_amount          NUMERIC(10,2)   NOT NULL DEFAULT 0.00,
  sgst_amount          NUMERIC(10,2)   NOT NULL DEFAULT 0.00,
  total_tax            NUMERIC(10,2)   NOT NULL DEFAULT 0.00,
  grand_total          NUMERIC(10,2)   NOT NULL CHECK (grand_total >= 0),
  special_instructions TEXT,
  estimated_ready_at   TIMESTAMPTZ,
  confirmed_at         TIMESTAMPTZ,
  preparing_at         TIMESTAMPTZ,
  ready_at             TIMESTAMPTZ,
  completed_at         TIMESTAMPTZ,
  cancelled_at         TIMESTAMPTZ,
  cancellation_reason  TEXT,
  cancelled_by         UUID            REFERENCES users(id) ON DELETE SET NULL,
  terminal_id          VARCHAR(64),
  created_at           TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_orders_customer  ON orders(customer_id, created_at DESC);
CREATE INDEX idx_orders_status    ON orders(status, created_at DESC);
CREATE INDEX idx_orders_number    ON orders(order_number);
CREATE INDEX idx_orders_date      ON orders(created_at DESC);
CREATE INDEX idx_orders_station   ON orders(station_id, status);
CREATE INDEX idx_orders_terminal  ON orders(terminal_id, created_at DESC);

CREATE TRIGGER trg_orders_updated_at
BEFORE UPDATE ON orders
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 6a. ORDER ITEMS
CREATE TABLE order_items (
  id                   UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id             UUID            NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_id              UUID            REFERENCES menu_items(id) ON DELETE SET NULL,
  item_name            VARCHAR(256)    NOT NULL,
  item_sku             VARCHAR(64),
  unit_price           NUMERIC(10,2)   NOT NULL,
  quantity             INT             NOT NULL CHECK (quantity > 0),
  line_total           NUMERIC(10,2)   NOT NULL,
  special_instructions TEXT,
  created_at           TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_order_items_order ON order_items(order_id);
CREATE INDEX idx_order_items_item  ON order_items(item_id);

-- 6b. ORDER STATUS HISTORY
CREATE TABLE order_status_history (
  id         UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id   UUID            NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  old_status order_status,
  new_status order_status    NOT NULL,
  changed_by UUID            REFERENCES users(id) ON DELETE SET NULL,
  notes      TEXT,
  created_at TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_order_status_hist ON order_status_history(order_id, created_at DESC);

-- =============================================================
--  7. PAYMENTS
-- =============================================================
CREATE TABLE payments (
  id                 UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id           UUID            NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  payment_method     payment_method  NOT NULL,
  payment_status     payment_status  NOT NULL DEFAULT 'pending',
  amount             NUMERIC(10,2)   NOT NULL CHECK (amount > 0),
  currency           CHAR(3)         NOT NULL DEFAULT 'INR',
  gateway_name       VARCHAR(64),
  gateway_order_id   VARCHAR(256)    UNIQUE,
  gateway_payment_id VARCHAR(256)    UNIQUE,
  gateway_signature  TEXT,
  gateway_response   JSONB,
  idempotency_key    VARCHAR(256)    UNIQUE NOT NULL,
  initiated_at       TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  confirmed_at       TIMESTAMPTZ,
  failed_at          TIMESTAMPTZ,
  failure_reason     TEXT,
  refunded_amount    NUMERIC(10,2)   NOT NULL DEFAULT 0.00,
  created_at         TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_payments_order      ON payments(order_id);
CREATE INDEX idx_payments_status     ON payments(payment_status, created_at DESC);
CREATE INDEX idx_payments_method     ON payments(payment_method);
CREATE INDEX idx_payments_gateway_id ON payments(gateway_payment_id) WHERE gateway_payment_id IS NOT NULL;
CREATE INDEX idx_payments_date       ON payments(created_at DESC);

CREATE TRIGGER trg_payments_updated_at
BEFORE UPDATE ON payments
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 7a. REFUNDS
CREATE TABLE refunds (
  id               UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id       UUID            NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
  order_id         UUID            NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  amount           NUMERIC(10,2)   NOT NULL CHECK (amount > 0),
  reason           TEXT,
  gateway_refund_id VARCHAR(256)   UNIQUE,
  refund_status    payment_status  NOT NULL DEFAULT 'pending',
  initiated_by     UUID            NOT NULL REFERENCES users(id),
  initiated_at     TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  completed_at     TIMESTAMPTZ,
  notes            TEXT,
  created_at       TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_refunds_payment ON refunds(payment_id);
CREATE INDEX idx_refunds_order   ON refunds(order_id);
CREATE INDEX idx_refunds_status  ON refunds(refund_status);

CREATE TRIGGER trg_refunds_updated_at
BEFORE UPDATE ON refunds
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =============================================================
--  8. RECEIPTS & KITCHEN TICKETS
-- =============================================================
CREATE TABLE receipts (
  id             UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id       UUID            NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  receipt_type   receipt_type    NOT NULL,
  receipt_number VARCHAR(64)     UNIQUE NOT NULL,
  content_json   JSONB           NOT NULL,
  printer_status printer_status  NOT NULL DEFAULT 'pending',
  terminal_id    VARCHAR(64),
  print_attempts INT             NOT NULL DEFAULT 0,
  printed_at     TIMESTAMPTZ,
  last_error     TEXT,
  created_at     TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_receipts_order  ON receipts(order_id);
CREATE INDEX idx_receipts_type   ON receipts(receipt_type, printer_status);
CREATE INDEX idx_receipts_number ON receipts(receipt_number);

CREATE TRIGGER trg_receipts_updated_at
BEFORE UPDATE ON receipts
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- =============================================================
--  9. SYSTEM CONFIGURATION
-- =============================================================
CREATE TABLE system_config (
  key         VARCHAR(128)    PRIMARY KEY,
  value       JSONB           NOT NULL,
  description TEXT,
  updated_by  UUID            REFERENCES users(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

INSERT INTO system_config (key, value, description) VALUES
  ('tax.cgst_rate',            '9.0',          'CGST rate (%)'),
  ('tax.sgst_rate',            '9.0',          'SGST rate (%)'),
  ('canteen.name',             '"Canteen"',     'Display name on receipts'),
  ('canteen.gstin',            '""',            'GSTIN number for GST receipts'),
  ('canteen.address',          '""',            'Address printed on receipts'),
  ('kiosk.idle_timeout_secs',  '30',            'Seconds before auto-logout on kiosk'),
  ('kiosk.rfid_lockout_secs',  '60',            'Lockout duration after 5 failed RFID scans'),
  ('printer.paper_width_mm',   '80',            '58 or 80mm thermal roll'),
  ('payment.gateway',          '"razorpay"',    'Active payment gateway'),
  ('session.access_token_ttl', '900',           'Access token TTL in seconds'),
  ('session.refresh_token_ttl','2592000',       'Refresh token TTL in seconds (30d)');

-- =============================================================
--  10. AUDIT LOG (IMMUTABLE)
-- =============================================================
CREATE TABLE audit_logs (
  id          UUID            PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id    UUID            REFERENCES users(id) ON DELETE SET NULL,
  actor_role  user_role,
  action      audit_action    NOT NULL,
  entity_type VARCHAR(64)     NOT NULL,
  entity_id   UUID,
  old_value   JSONB,
  new_value   JSONB,
  ip_address  INET,
  terminal_id VARCHAR(64),
  metadata    JSONB,
  created_at  TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_actor  ON audit_logs(actor_id, created_at DESC);
CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id, created_at DESC);
CREATE INDEX idx_audit_action ON audit_logs(action, created_at DESC);
CREATE INDEX idx_audit_date   ON audit_logs(created_at DESC);

CREATE RULE audit_no_update AS ON UPDATE TO audit_logs DO INSTEAD NOTHING;
CREATE RULE audit_no_delete AS ON DELETE TO audit_logs DO INSTEAD NOTHING;

-- =============================================================
--  11. RECEIPT NUMBER SEQUENCE
-- =============================================================
CREATE SEQUENCE receipt_seq START 1 INCREMENT 1;

CREATE OR REPLACE FUNCTION generate_receipt_number(r_type receipt_type)
RETURNS VARCHAR LANGUAGE plpgsql AS $$
BEGIN
  RETURN CASE r_type
    WHEN 'customer_receipt' THEN 'RCP-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || LPAD(nextval('receipt_seq')::TEXT, 5, '0')
    WHEN 'kitchen_ticket'   THEN 'KT-'  || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || LPAD(nextval('receipt_seq')::TEXT, 5, '0')
  END;
END;
$$;

-- =============================================================
--  12. REPORTING VIEWS
-- =============================================================
CREATE OR REPLACE VIEW v_daily_sales AS
SELECT
  DATE(o.created_at)        AS sale_date,
  COUNT(o.id)               AS total_orders,
  SUM(o.grand_total)        AS total_revenue,
  SUM(o.subtotal)           AS total_subtotal,
  SUM(o.total_tax)          AS total_tax,
  SUM(o.discount_amount)    AS total_discounts,
  COUNT(CASE WHEN o.status = 'cancelled' THEN 1 END) AS cancelled_orders
FROM orders o
WHERE o.status NOT IN ('pending')
GROUP BY DATE(o.created_at);

CREATE OR REPLACE VIEW v_revenue_by_payment_method AS
SELECT
  p.payment_method,
  DATE(p.created_at)        AS sale_date,
  COUNT(p.id)               AS transaction_count,
  SUM(p.amount)             AS total_amount
FROM payments p
WHERE p.payment_status = 'success'
GROUP BY p.payment_method, DATE(p.created_at);

CREATE OR REPLACE VIEW v_item_popularity AS
SELECT
  oi.item_id,
  oi.item_name,
  SUM(oi.quantity)          AS total_quantity_sold,
  COUNT(DISTINCT oi.order_id) AS order_count,
  SUM(oi.line_total)        AS total_revenue
FROM order_items oi
JOIN orders o ON o.id = oi.order_id
WHERE o.status = 'completed'
GROUP BY oi.item_id, oi.item_name
ORDER BY total_quantity_sold DESC;

CREATE OR REPLACE VIEW v_employee_wallets AS
SELECT
  u.id            AS employee_id,
  u.employee_code,
  u.full_name,
  u.department,
  w.balance       AS current_balance,
  w.total_credited,
  w.total_debited,
  w.updated_at    AS last_transaction_at
FROM users u
JOIN wallets w ON w.employee_id = u.id
WHERE u.role = 'employee' AND u.deleted_at IS NULL;

CREATE OR REPLACE VIEW v_peak_hours AS
SELECT
  EXTRACT(HOUR FROM created_at) AS hour_of_day,
  TO_CHAR(created_at, 'Day')    AS day_of_week,
  COUNT(id)                     AS order_count,
  SUM(grand_total)              AS total_revenue
FROM orders
WHERE status = 'completed'
GROUP BY hour_of_day, day_of_week
ORDER BY order_count DESC;

-- =============================================================
--  13. ROW-LEVEL SECURITY (RLS)
-- =============================================================
ALTER TABLE orders             ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE rfid_scan_logs     ENABLE ROW LEVEL SECURITY;

CREATE POLICY employee_own_orders ON orders FOR SELECT
  USING (current_setting('app.current_role', TRUE) = 'employee'
    AND customer_id::text = current_setting('app.current_user_id', TRUE));

CREATE POLICY admin_operator_all_orders ON orders FOR ALL
  USING (current_setting('app.current_role', TRUE) IN ('admin', 'operator'));

CREATE POLICY employee_own_wallet_tx ON wallet_transactions FOR SELECT
  USING (wallet_id IN (
    SELECT id FROM wallets
    WHERE employee_id::text = current_setting('app.current_user_id', TRUE)
  ));

CREATE POLICY admin_all_wallet_tx ON wallet_transactions FOR ALL
  USING (current_setting('app.current_role', TRUE) = 'admin');

-- END OF SCHEMA
