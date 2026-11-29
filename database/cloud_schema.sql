-- =========================================================================
-- Cloud Database Schema (Supabase Cloud Free Tier)
-- Lightweight, distributed master data & aggregated daily financial summaries
-- =========================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Farms Table
CREATE TABLE IF NOT EXISTS farms (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    location VARCHAR(500) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Users Table
CREATE TYPE user_role AS ENUM ('SUPER_ADMIN', 'FARM_MANAGER', 'TECHNICIAN');

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role user_role NOT NULL DEFAULT 'TECHNICIAN',
    farm_id UUID REFERENCES farms(id) ON DELETE CASCADE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Cloud Daily Financial Summary (Aggregated nightly from local nodes)
CREATE TABLE IF NOT EXISTS cloud_daily_financial_summary (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    farm_id UUID REFERENCES farms(id) ON DELETE CASCADE,
    category VARCHAR(100) NOT NULL, -- e.g., 'FEED', 'ELECTRICITY', 'LABOR', 'MEDICINE', 'REVENUE'
    total_amount_encrypted TEXT NOT NULL, -- AES-256 encrypted total amount
    summary_date DATE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_farm_category_date UNIQUE (farm_id, category, summary_date)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_farm_id ON users(farm_id);
CREATE INDEX IF NOT EXISTS idx_cloud_fin_summary_date ON cloud_daily_financial_summary(summary_date, farm_id);
