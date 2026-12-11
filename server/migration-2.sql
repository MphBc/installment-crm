-- Allow unused policy corrections only. Financial references, including soft-deleted
-- receipts and revision snapshots, continue to protect the original policy.
DROP TRIGGER IF EXISTS immutable_policy_update;
DROP TRIGGER IF EXISTS immutable_policy_delete;
CREATE TRIGGER immutable_policy_update BEFORE UPDATE ON interest_policies
WHEN OLD.id<>NEW.id OR OLD.version<>NEW.version OR OLD.contract_id IS NOT NEW.contract_id
 OR EXISTS(SELECT 1 FROM contracts,json_tree(contracts.data_json) j WHERE j.type='text' AND j.value=OLD.id)
 OR EXISTS(SELECT 1 FROM transactions,json_tree(transactions.data_json) j WHERE j.type='text' AND j.value=OLD.id)
 OR EXISTS(SELECT 1 FROM interest_assessments,json_tree(interest_assessments.segments_json) j WHERE j.type='text' AND j.value=OLD.id)
 OR EXISTS(SELECT 1 FROM transaction_revisions,json_tree(transaction_revisions.before_json) j WHERE j.type='text' AND j.value=OLD.id)
 OR EXISTS(SELECT 1 FROM transaction_revisions,json_tree(transaction_revisions.after_json) j WHERE j.type='text' AND j.value=OLD.id)
BEGIN SELECT RAISE(ABORT,'Referenced policy versions are immutable'); END;
CREATE TRIGGER immutable_policy_delete BEFORE DELETE ON interest_policies
WHEN EXISTS(SELECT 1 FROM contracts,json_tree(contracts.data_json) j WHERE j.type='text' AND j.value=OLD.id)
 OR EXISTS(SELECT 1 FROM transactions,json_tree(transactions.data_json) j WHERE j.type='text' AND j.value=OLD.id)
 OR EXISTS(SELECT 1 FROM interest_assessments,json_tree(interest_assessments.segments_json) j WHERE j.type='text' AND j.value=OLD.id)
 OR EXISTS(SELECT 1 FROM transaction_revisions,json_tree(transaction_revisions.before_json) j WHERE j.type='text' AND j.value=OLD.id)
 OR EXISTS(SELECT 1 FROM transaction_revisions,json_tree(transaction_revisions.after_json) j WHERE j.type='text' AND j.value=OLD.id)
BEGIN SELECT RAISE(ABORT,'Referenced policy history cannot be deleted'); END;
INSERT INTO schema_migrations VALUES(2,strftime('%Y-%m-%dT%H:%M:%fZ','now'));
