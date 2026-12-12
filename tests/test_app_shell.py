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
    expected_themes = [
        "charcoal",
        "night",
        "dracula",
        "dim",
        "cyberpunk",
        "synthwave",
        "emerald",
    ]

    page.goto(f"{live_server_url}/", wait_until="domcontentloaded")
    dashboard_options = page.locator("#theme-selector option").evaluate_all(
        "els => els.map(e => e.value)"
    )
    assert dashboard_options == expected_themes
    assert page.locator("html").get_attribute("data-theme") == "charcoal"
    assert page.locator("#theme-selector").input_value() == "charcoal"

    page.select_option("#theme-selector", "synthwave")
    assert page.locator("html").get_attribute("data-theme") == "synthwave"

    page.goto(f"{live_server_url}/performance", wait_until="domcontentloaded")
    perf_options = page.locator("#theme-selector option").evaluate_all(
        "els => els.map(e => e.value)"
    )
    assert perf_options == expected_themes
    assert page.locator("html").get_attribute("data-theme") == "synthwave"
    assert page.locator("#theme-selector").input_value() == "synthwave"


def test_invalid_stored_theme_falls_back_to_charcoal(page: Page, live_server_url: str) -> None:
    page.goto(f"{live_server_url}/", wait_until="domcontentloaded")
    page.evaluate("() => localStorage.setItem('pomodoro_ui_theme', 'nonexistent-theme')")
    page.reload(wait_until="domcontentloaded")
    assert page.locator("html").get_attribute("data-theme") == "charcoal"
    assert page.locator("#theme-selector").input_value() == "charcoal"


def test_pre_paint_theme_restores_before_body_renders(page: Page, live_server_url: str) -> None:
    page.goto(f"{live_server_url}/", wait_until="domcontentloaded")
    page.select_option("#theme-selector", "emerald")
    # Block JS modules so only the inline <head> pre-paint script can set data-theme
    page.route("**/static/js/**", lambda route: route.abort())
    page.goto(f"{live_server_url}/performance", wait_until="domcontentloaded")
    assert page.locator("html").get_attribute("data-theme") == "emerald"


def test_seven_theme_parity_including_light_themes_across_pages(
    page: Page, live_server_url: str
) -> None:
    page.goto(f"{live_server_url}/", wait_until="domcontentloaded")
    page.fill('#add-todo-form input[name="title"]', "Multi-Theme Task")
    page.click('#add-todo-form button[type="submit"]')
    page.locator("#todo-list li").filter(has_text="Multi-Theme Task").wait_for(state="visible")

    expected_schemes = {
        "charcoal": "dark",
        "night": "dark",
        "dracula": "dark",
        "dim": "dark",
        "synthwave": "dark",
        "cyberpunk": "light",
        "emerald": "light",
    }

    snapshots: dict[str, dict[str, str]] = {}
    for theme_name in expected_schemes:
        page.select_option("#theme-selector", theme_name)
        snapshots[theme_name] = page.evaluate(
            """() => ({
                scheme: getComputedStyle(document.documentElement).colorScheme,
                bodyBg: getComputedStyle(document.body).backgroundColor,
                bodyColor: getComputedStyle(document.body).color,
                rowBg: getComputedStyle(document.querySelector('#todo-list li')).backgroundColor,
            })"""
        )
        assert snapshots[theme_name]["scheme"] == expected_schemes[theme_name]

    # Night Glass keeps its dark slate canvas
    assert snapshots["night"]["bodyBg"] == "rgb(2, 6, 23)"
    assert snapshots["night"]["bodyColor"] == "rgb(241, 245, 249)"

    # Emerald light theme uses light canvas/card and dark text (no dark-slate bleed)
    assert snapshots["emerald"]["bodyBg"] != "rgb(2, 6, 23)"
    assert snapshots["emerald"]["bodyBg"] != "rgb(18, 18, 21)"
    assert snapshots["emerald"]["bodyColor"] == "rgb(15, 23, 42)"
    assert snapshots["emerald"]["rowBg"] != snapshots["night"]["rowBg"]

    # Verify primary CTA color and DaisyUI --p scoping across charcoal, night, and emerald
    cta_colors: dict[str, str] = {}
    daisy_p_tokens: dict[str, str] = {}
    for theme_name in ("charcoal", "night", "emerald"):
        page.select_option("#theme-selector", theme_name)
        cta_colors[theme_name] = page.evaluate(
            "() => getComputedStyle(document.querySelector('a[href=\"/performance\"]')).backgroundColor"
        )
        daisy_p_tokens[theme_name] = page.evaluate(
            "() => getComputedStyle(document.documentElement).getPropertyValue('--p').trim()"
        )
    assert cta_colors == {
        "charcoal": "rgb(56, 189, 248)",
        "night": "rgb(99, 102, 241)",
        "emerald": "rgb(5, 150, 105)",
    }
    assert daisy_p_tokens["charcoal"] != ""
    assert daisy_p_tokens["night"] != daisy_p_tokens["charcoal"]
    assert daisy_p_tokens["emerald"] != daisy_p_tokens["charcoal"]

    # Verify Task Detail Modal in Emerald light theme uses light modal surface and dark text
    page.select_option("#theme-selector", "emerald")
    page.locator("#todo-list li span.cursor-pointer").first.click()
    page.locator("#task_detail_modal").wait_for(state="visible")
    modal_emerald = page.evaluate(
        """() => ({
            boxBg: getComputedStyle(document.querySelector('#task_detail_modal .modal-box')).backgroundColor,
            inputColor: getComputedStyle(document.querySelector('#task-title-input')).color,
        })"""
    )
    assert modal_emerald["boxBg"] == "rgb(255, 255, 255)"
    assert modal_emerald["inputColor"] == "rgb(15, 23, 42)"
    page.locator('#task_detail_modal button:has-text("✕")').click()

    # Cyberpunk light theme also uses light canvas and dark text
    assert snapshots["cyberpunk"]["bodyColor"] == "rgb(24, 24, 27)"

    # Dracula, Dim, Synthwave each have distinct themed canvas colors
    assert snapshots["dracula"]["bodyBg"] == "rgb(40, 42, 54)"
    assert snapshots["dim"]["bodyBg"] == "rgb(42, 48, 60)"
    assert snapshots["synthwave"]["bodyBg"] == "rgb(26, 16, 61)"

    # Emerald persists cleanly onto /performance
    page.select_option("#theme-selector", "emerald")
    page.goto(f"{live_server_url}/performance", wait_until="domcontentloaded")
    perf_emerald = page.evaluate(
        """() => ({
            scheme: getComputedStyle(document.documentElement).colorScheme,
            bodyBg: getComputedStyle(document.body).backgroundColor,
            bodyColor: getComputedStyle(document.body).color,
        })"""
    )
    assert perf_emerald["scheme"] == "light"
    assert perf_emerald["bodyColor"] == "rgb(15, 23, 42)"
