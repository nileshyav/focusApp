"""
Ticket 03 tests: browser-local Task CRUD in IndexedDB, per-browser sorting,
deadline badges, browser isolation, and XSS-safe rendering.
"""

from datetime import date, timedelta
from playwright.sync_api import Browser, Page


def test_task_crud_persists_in_indexeddb_without_server_requests(
    page: Page, live_server_url: str
) -> None:
    forbidden_paths = ("/add", "/toggle/", "/delete/", "/todos", "/update-priority/", "/update-deadline/")
    sent_crud_requests: list[str] = []
    page.on(
        "request",
        lambda req: sent_crud_requests.append(req.url)
        if any(path in req.url for path in forbidden_paths)
        else None,
    )

    page.goto(f"{live_server_url}/", wait_until="domcontentloaded")
    page.wait_for_selector("#todo-list")

    page.fill('#add-todo-form input[name="title"]', "Write Playwright E2E")
    page.select_option('#add-todo-form select[name="priority"]', "high")
    page.click('#add-todo-form button[type="submit"]')

    todo_item = page.locator("#todo-list li").filter(has_text="Write Playwright E2E")
    todo_item.wait_for(state="visible")
    assert todo_item.locator('select[name="priority"]').input_value() == "high"

    # Reload and verify IndexedDB persistence
    page.reload(wait_until="domcontentloaded")
    todo_item = page.locator("#todo-list li").filter(has_text="Write Playwright E2E")
    todo_item.wait_for(state="visible")
    assert todo_item.locator('select[name="priority"]').input_value() == "high"

    # Toggle completion and verify across reload
    todo_item.locator('input[type="checkbox"]').click()
    page.wait_for_function(
        "() => document.querySelector('#todo-list li input[type=\"checkbox\"]')?.checked === true"
    )
    page.reload(wait_until="domcontentloaded")
    todo_item = page.locator("#todo-list li").filter(has_text="Write Playwright E2E")
    assert todo_item.locator('input[type="checkbox"]').is_checked()

    # Uncheck, change priority inline, and set deadline inline (today -> Due Today)
    todo_item.locator('input[type="checkbox"]').click()
    todo_item.locator('select[name="priority"]').select_option("low")
    today_iso = date.today().isoformat()
    todo_item.locator('input[type="date"][name="deadline"]').fill(today_iso)
    todo_item.locator('input[type="date"][name="deadline"]').dispatch_event("change")

    page.locator("#todo-list li").filter(has_text="Due Today").wait_for(state="visible")
    page.reload(wait_until="domcontentloaded")
    todo_item = page.locator("#todo-list li").filter(has_text="Write Playwright E2E")
    assert todo_item.locator('select[name="priority"]').input_value() == "low"
    assert "Due Today" in todo_item.inner_text()

    # Verify overdue and future deadline badges
    yesterday_iso = (date.today() - timedelta(days=1)).isoformat()
    todo_item.locator('input[type="date"][name="deadline"]').fill(yesterday_iso)
    todo_item.locator('input[type="date"][name="deadline"]').dispatch_event("change")
    page.locator("#todo-list li").filter(has_text="1 day overdue").wait_for(state="visible")

    tomorrow_iso = (date.today() + timedelta(days=1)).isoformat()
    todo_item.locator('input[type="date"][name="deadline"]').fill(tomorrow_iso)
    todo_item.locator('input[type="date"][name="deadline"]').dispatch_event("change")
    page.locator("#todo-list li").filter(has_text="1 day left").wait_for(state="visible")

    # Delete task and verify across reload
    todo_item.locator('button[title="Delete task"]').click()
    page.locator("#todo-list").filter(has_text="No tasks available").wait_for(state="visible")
    page.reload(wait_until="domcontentloaded")
    assert "No tasks available" in page.locator("#todo-list").inner_text()
    assert sent_crud_requests == []


def test_sort_preference_and_browser_isolation(
    browser: Browser, live_server_url: str
) -> None:
    ctx_a = browser.new_context()
    ctx_b = browser.new_context()
    try:
        page_a = ctx_a.new_page()
        page_b = ctx_b.new_page()

        page_a.goto(f"{live_server_url}/", wait_until="domcontentloaded")
        page_a.fill('#add-todo-form input[name="title"]', "Low Priority Task")
        page_a.select_option('#add-todo-form select[name="priority"]', "low")
        page_a.click('#add-todo-form button[type="submit"]')
        page_a.locator("#todo-list li").filter(has_text="Low Priority Task").wait_for(state="visible")

        page_a.fill('#add-todo-form input[name="title"]', "High Priority Task")
        page_a.select_option('#add-todo-form select[name="priority"]', "high")
        page_a.click('#add-todo-form button[type="submit"]')
        page_a.locator("#todo-list li").filter(has_text="High Priority Task").wait_for(state="visible")

        page_a.select_option("#sort-selector", "priority")
        page_a.reload(wait_until="domcontentloaded")
        assert page_a.locator("#sort-selector").input_value() == "priority"

        titles_a = page_a.locator("#todo-list li").evaluate_all(
            "els => els.map(e => e.textContent)"
        )
        assert "High Priority Task" in titles_a[0]
        assert "Low Priority Task" in titles_a[1]

        # Separate browser context B must be completely isolated
        page_b.goto(f"{live_server_url}/", wait_until="domcontentloaded")
        assert page_b.locator("#sort-selector").input_value() == "created_at"
        assert "No tasks available" in page_b.locator("#todo-list").inner_text()
    finally:
        ctx_a.close()
        ctx_b.close()


def test_xss_and_quote_titles_render_safely(page: Page, live_server_url: str) -> None:
    payload = '<img src=x onerror="window.__xssTriggered=true"> & \'single\' "double"'
    page.goto(f"{live_server_url}/", wait_until="domcontentloaded")

    page.fill('#add-todo-form input[name="title"]', payload)
    page.click('#add-todo-form button[type="submit"]')

    todo_item = page.locator("#todo-list li").filter(has_text="onerror")
    todo_item.wait_for(state="visible")
    assert payload in todo_item.inner_text()
    assert page.evaluate("() => window.__xssTriggered") is None

    # Clicking play button must pass literal title safely without JS syntax error
    todo_item.locator(".btn-task-play").click()
    assert page.locator("#active-task-title").inner_text() == payload
    page.locator("#start-btn").click()  # pause cleanly
