-- =========================================================================
-- Local Sharding Database Schema (PostgreSQL / TimescaleDB at Farm Node)
-- Supports Multi-Farm Multi-Sector (Shrimp, Chicken, Pig) with Secure Encryption
-- =========================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Farming Sectors / Types
CREATE TYPE farming_sector AS ENUM ('SHRIMP', 'CHICKEN', 'PIG');

-- 2. Production Areas (Ponds, Chicken Houses, Pig Pens)
CREATE TABLE IF NOT EXISTS production_areas (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    farm_id UUID NOT NULL,
    sector farming_sector NOT NULL,
    name VARCHAR(255) NOT NULL, -- e.g., "Đìa tôm số 01", "Trại gà lạnh A", "Chuồng heo nái 03"
    capacity DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Production Batch Seasons (Lứa / Đàn nuôi)
CREATE TYPE batch_status AS ENUM ('ACTIVE', 'HARVESTED', 'SUSPENDED');

CREATE TABLE IF NOT EXISTS production_batch_seasons (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    area_id UUID REFERENCES production_areas(id) ON DELETE CASCADE,
    batch_name VARCHAR(255) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE,
    initial_quantity INT NOT NULL,
    status batch_status NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4. Local Growth Telemetry (IoT & Daily manual logs)
CREATE TABLE IF NOT EXISTS local_growth_telemetry (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    batch_id UUID REFERENCES production_batch_seasons(id) ON DELETE CASCADE,
    recorded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    avg_weight_grams DECIMAL(10,2) NOT NULL, -- Trọng lượng TB (gram)
    feed_amount_kg DECIMAL(10,2) NOT NULL,   -- Lượng thức ăn (kg)
    survival_rate_pct DECIMAL(5,2) NOT NULL  -- Tỷ lệ sống (%)
);

-- 5. Local Employees (HR with AES-256 encrypted PII & Face Embeddings)
CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    title VARCHAR(100) UNIQUE NOT NULL
);

INSERT INTO roles (title) VALUES ('SUPER_ADMIN'), ('FARM_MANAGER'), ('TECHNICIAN'), ('WORKER') ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS local_employees (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    full_name_encrypted TEXT NOT NULL,
    phone_encrypted TEXT NOT NULL,
    id_card_encrypted TEXT NOT NULL,
    id_card_hash VARCHAR(64) UNIQUE NOT NULL, -- SHA-256 for fast duplicate lookup
    bank_account_encrypted TEXT NOT NULL,
    base_salary_encrypted TEXT NOT NULL,
    face_embedding_encrypted TEXT NOT NULL, -- JSON serialized 128-dim vector encrypted
    chip_face_base64_encrypted TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    role_id INTEGER REFERENCES roles(id)
);

-- 6. Advance Requests (Salary Advance & Material Advance)
CREATE TYPE request_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE advance_type AS ENUM ('SALARY_ADVANCE', 'MATERIAL_ADVANCE');

CREATE TABLE IF NOT EXISTS local_advance_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    employee_id UUID REFERENCES local_employees(id) ON DELETE CASCADE,
    request_type advance_type NOT NULL,
    amount_encrypted TEXT NOT NULL,
    reason TEXT NOT NULL,
    status request_status NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 7. Leave Requests
CREATE TABLE IF NOT EXISTS local_leave_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    employee_id UUID REFERENCES local_employees(id) ON DELETE CASCADE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    reason TEXT NOT NULL,
    status request_status NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 8. Material & Operational Logs
CREATE TABLE IF NOT EXISTS local_material_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    batch_id UUID REFERENCES production_batch_seasons(id) ON DELETE CASCADE,
    item_name VARCHAR(255) NOT NULL,
    quantity DECIMAL(10,2) NOT NULL,
    unit VARCHAR(50) NOT NULL,
    cost_encrypted TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS local_operational_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    farm_id UUID NOT NULL,
    category VARCHAR(100) NOT NULL, -- 'ELECTRICITY', 'LABOR', 'MEAL', 'MAINTENANCE'
    amount_encrypted TEXT NOT NULL,
    description TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 9. Financial Receipts (Local storage paths & OCR text)
CREATE TABLE IF NOT EXISTS local_financial_receipts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    farm_id UUID NOT NULL,
    image_path VARCHAR(512) NOT NULL, -- e.g. /data/receipts/2026-11/receipt_uuid.jpg
    amount DECIMAL(15,2) NOT NULL,
    receiver_name VARCHAR(255),
    receiver_account VARCHAR(100),
    content TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 10. Investors & Smart Ledger Dividends
CREATE TABLE IF NOT EXISTS local_investors (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    investor_name_encrypted TEXT NOT NULL,
    capital_encrypted TEXT NOT NULL,
    equity_pct DECIMAL(5,2) NOT NULL, -- e.g., 25.00%
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_prod_areas_farm ON production_areas(farm_id, sector);
CREATE INDEX IF NOT EXISTS idx_batch_seasons_area ON production_batch_seasons(area_id, status);
CREATE INDEX IF NOT EXISTS idx_growth_telemetry_batch ON local_growth_telemetry(batch_id, recorded_at);
CREATE INDEX IF NOT EXISTS idx_employees_id_hash ON local_employees(id_card_hash);
CREATE INDEX IF NOT EXISTS idx_receipts_created ON local_financial_receipts(created_at);
