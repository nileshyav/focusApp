"""
Ticket 01 tests: health probe, static asset serving, and theme selector parity.
"""

from fastapi.testclient import TestClient
from playwright.sync_api import Page


def test_health_endpoint_returns_ok(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_static_css_asset_is_served(client: TestClient) -> None:
    response = client.get("/static/css/app.css")
    assert response.status_code == 200
    assert "overscroll-behavior" in response.text


def test_theme_selector_parity_and_persistence(page: Page, live_server_url: str) -> None:
    expected_themes = ["night", "dracula", "dim", "cyberpunk", "synthwave", "emerald"]

    page.goto(f"{live_server_url}/", wait_until="domcontentloaded")
    dashboard_options = page.locator("#theme-selector option").evaluate_all(
        "els => els.map(e => e.value)"
    )
    assert dashboard_options == expected_themes
    assert page.locator("html").get_attribute("data-theme") == "night"

    page.select_option("#theme-selector", "synthwave")
    assert page.locator("html").get_attribute("data-theme") == "synthwave"

    page.goto(f"{live_server_url}/performance", wait_until="domcontentloaded")
    perf_options = page.locator("#theme-selector option").evaluate_all(
        "els => els.map(e => e.value)"
    )
    assert perf_options == expected_themes
    assert page.locator("html").get_attribute("data-theme") == "synthwave"
    assert page.locator("#theme-selector").input_value() == "synthwave"
