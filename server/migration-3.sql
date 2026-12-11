CREATE TABLE overdue_overrides (
  id TEXT PRIMARY KEY,
  contract_id TEXT NOT NULL REFERENCES contracts(id),
  source_transaction_id TEXT NOT NULL REFERENCES transactions(id),
  gap_reference TEXT NOT NULL,
  period_start TEXT,
  period_end TEXT NOT NULL,
  original_days INTEGER NOT NULL CHECK(original_days>=0),
  original_periods INTEGER NOT NULL CHECK(original_periods>=0),
  adjusted_days INTEGER NOT NULL CHECK(adjusted_days>=0),
  adjusted_periods INTEGER NOT NULL CHECK(adjusted_periods>=0),
  action_type TEXT NOT NULL CHECK(action_type IN ('edit','waive','void')),
  status TEXT NOT NULL CHECK(status IN ('active','restored')),
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT NOT NULL REFERENCES users(id),
  UNIQUE(contract_id,source_transaction_id)
);
CREATE INDEX overdue_override_contract ON overdue_overrides(contract_id,status);
INSERT INTO schema_migrations VALUES(3,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
