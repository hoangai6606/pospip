-- Create enum for product score classification
DO $$ BEGIN
  CREATE TYPE product_score_classification AS ENUM ('green', 'yellow', 'red', 'black');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Create product scores table
CREATE TABLE IF NOT EXISTS product_scores (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,

  total_score INTEGER NOT NULL,
  classification product_score_classification NOT NULL,

  stock_status_score INTEGER NOT NULL,
  turnover_score INTEGER NOT NULL,
  repurchase_rate_score INTEGER NOT NULL,
  expiry_warning_score INTEGER NOT NULL,
  profit_margin_score INTEGER NOT NULL,
  price_stability_score INTEGER NOT NULL,
  market_trend_score INTEGER NOT NULL,

  stock_status_raw INTEGER,
  turnover_raw INTEGER,
  repurchase_rate_raw INTEGER,
  expiry_warning_raw INTEGER,
  profit_margin_raw INTEGER,
  price_stability_raw INTEGER,
  market_trend_raw INTEGER,

  recommendation TEXT,
  recommendation_reason TEXT,

  calculated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Create product score history table
CREATE TABLE IF NOT EXISTS product_score_history (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,

  total_score INTEGER NOT NULL,
  classification product_score_classification NOT NULL,
  recommendation TEXT,

  recorded_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Create score calculation counter table
CREATE TABLE IF NOT EXISTS product_score_counter (
  id INTEGER PRIMARY KEY DEFAULT 1,
  counter INTEGER NOT NULL DEFAULT 0,
  last_calculated_at TIMESTAMP
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_product_scores_product_id ON product_scores(product_id);
CREATE INDEX IF NOT EXISTS idx_product_scores_classification ON product_scores(classification);
CREATE INDEX IF NOT EXISTS idx_product_scores_total_score ON product_scores(total_score);
CREATE INDEX IF NOT EXISTS idx_product_score_history_product_id ON product_score_history(product_id);
CREATE INDEX IF NOT EXISTS idx_product_score_history_recorded_at ON product_score_history(recorded_at);
