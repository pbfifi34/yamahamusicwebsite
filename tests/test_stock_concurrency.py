import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIGRATIONS = ROOT / "supabase" / "migrations"

def read_text(path):
    return path.read_text(encoding="utf-8")

def test_record_transaction_locks_product_row():
    sql = read_text(MIGRATIONS / "002_functions_and_rpcs.sql")
    assert "for update" in sql.lower()
    assert "insufficient stock" in sql.lower()

def test_delete_transaction_rejects_negative_stock():
    sql = read_text(MIGRATIONS / "002_functions_and_rpcs.sql")
    assert "would make stock negative" in sql.lower()

def test_concurrency_live_test_skipped_without_credentials():
    if not os.environ.get("SUPABASE_URL") or not os.environ.get("SUPABASE_KEY"):
        import pytest
        pytest.skip("Live Supabase credentials are not configured")
