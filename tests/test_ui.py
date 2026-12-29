from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"

def read_text(path):
    return path.read_text(encoding="utf-8")

def test_index_includes_vendor_and_modules():
    html = read_text(WEB / "index.html")
    assert 'vendor/supabase.js' in html
    assert 'vendor/xlsx.full.min.js' in html
    assert 'js/app.js' in html
    for tab in ["employee", "manage", "performance", "sales", "products"]:
        assert f'data-tab="{tab}"' in html

def test_js_modules_export_render():
    for name in ["employee", "manage", "performance", "sales", "products", "import"]:
        text = read_text(WEB / "js" / f"{name}.js")
        assert "export function render" in text

def test_config_has_public_placeholders_only():
    text = read_text(WEB / "js" / "config.js")
    assert "SUPABASE_URL" in text
    assert "SUPABASE_KEY" in text
    assert "service_role" not in text.lower()
