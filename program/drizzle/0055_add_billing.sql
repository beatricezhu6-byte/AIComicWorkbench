CREATE TABLE IF NOT EXISTS credit_accounts (
  user_id TEXT PRIMARY KEY,
  balance_credits INTEGER NOT NULL DEFAULT 0,
  lifetime_purchased_credits INTEGER NOT NULL DEFAULT 0,
  lifetime_spent_credits INTEGER NOT NULL DEFAULT 0,
  lifetime_refunded_credits INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS credit_transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('grant', 'purchase', 'debit', 'refund', 'failed_debit')),
  amount_credits INTEGER NOT NULL,
  balance_after_credits INTEGER NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('posted', 'failed')) DEFAULT 'posted',
  metadata TEXT DEFAULT '',
  created_at INTEGER NOT NULL
);
