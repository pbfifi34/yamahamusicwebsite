from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
MIGRATIONS = ROOT / "supabase" / "migrations"

def read_text(path):
    return path.read_text(encoding="utf-8")

def test_migrations_apply_in_order():
    files = [MIGRATIONS / f"{i:03d}_*.sql" for i in range(1, 5)]
    import glob as glob_module
    paths = []
    for pattern in files:
        matches = sorted(glob_module.glob(str(pattern)))
        assert matches, f"Missing migration pattern {pattern}"
        paths.extend(matches)
    names = [Path(p).name for p in paths]
    assert names == sorted(names)

def test_rls_enabled_on_all_tables():
    sql = read_text(MIGRATIONS / "004_rls_and_grants.sql")
    for table in ["public.profiles", "public.tasks", "public.kpis", "public.products", "public.transactions"]:
        assert f"alter table {table} enable row level security;" in sql

def test_direct_writes_revoked():
    sql = read_text(MIGRATIONS / "004_rls_and_grants.sql")
    assert "revoke all on table" in sql
    assert "from anon, authenticated;" in sql

def test_rpcs_are_security_definer():
    sql = read_text(MIGRATIONS / "002_functions_and_rpcs.sql")
    assert sql.count("security definer") >= 10
    assert "set search_path = public, pg_temp" in sql

def test_rpc_execute_granted_to_authenticated():
    sql = read_text(MIGRATIONS / "004_rls_and_grants.sql")
    assert "grant execute on function" in sql
    assert "to authenticated;" in sql

def test_no_secret_keys_in_web_files():
    secrets = ["sk_live", "service_role", "secret_key"]
    for path in WEB.rglob("*"):
        if path.is_file():
            text = read_text(path)
            low = text.lower()
            for secret in secrets:
                assert secret not in low, f"Secret pattern {secret} found in {path}"
