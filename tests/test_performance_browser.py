"""
Ticket 06 tests: client-side Performance Report analytics from browser IndexedDB.
"""

from datetime import datetime, timedelta
from playwright.sync_api import Page


def test_empty_workspace_performance_report_renders_zero_without_errors(
    page: Page, live_server_url: str
) -> None:
    page_errors: list[str] = []
    page.on("pageerror", lambda err: page_errors.append(str(err)))

    page.goto(f"{live_server_url}/performance", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__performanceReport !== undefined")

    assert page.locator("#kpi-weekly-hours").inner_text().strip() == "0"
    assert page.locator("#kpi-completed-tasks").inner_text().strip() == "0"
    assert page.locator("#kpi-avg-karma").inner_text().strip() == "0.0"
    assert page.locator("#priority-count-high").inner_text().strip() == "0"
    assert page.locator("#priority-count-medium").inner_text().strip() == "0"
    assert page.locator("#priority-count-low").inner_text().strip() == "0"
    assert page_errors == []


def test_performance_report_aggregates_browser_tasks_and_focus_sessions(
    page: Page, live_server_url: str
) -> None:
    page_errors: list[str] = []
    page.on("pageerror", lambda err: page_errors.append(str(err)))

    page.goto(f"{live_server_url}/", wait_until="domcontentloaded")

    # Add Task Alpha (High, completed, Karma 4)
    page.fill('#add-todo-form input[name="title"]', "Task Alpha")
    page.select_option('#add-todo-form select[name="priority"]', "high")
    page.click('#add-todo-form button[type="submit"]')
    alpha_row = page.locator("#todo-list li").filter(has_text="Task Alpha")
    alpha_row.wait_for(state="visible")
    alpha_row.locator('input[type="checkbox"]').click()
    alpha_row.locator("span.cursor-pointer").first.click()
    page.select_option('#task-detail-form select[name="karma"]', "4")
    page.click('#task-detail-form button[type="submit"]')
    page.locator("#task-detail-content").filter(
        has_text="Task details saved successfully!"
    ).wait_for(state="visible")
    page.locator('#task_detail_modal button:has-text("✕")').click()

    # Add Task Beta (Low, incomplete)
    page.fill('#add-todo-form input[name="title"]', "Task Beta")
    page.select_option('#add-todo-form select[name="priority"]', "low")
    page.click('#add-todo-form button[type="submit"]')
    page.locator("#todo-list li").filter(has_text="Task Beta").wait_for(state="visible")

    # Record two Focus Sessions: 90m this week (1.5h) and 60m last week (1.0h) -> +50% trend
    now_local = datetime.now()
    prev_week_local = now_local - timedelta(days=7)
    page.evaluate(
        """([thisWeekIso, prevWeekIso]) => new Promise((resolve, reject) => {
            const req = indexedDB.open('focus_workspace_db', 1);
            req.onsuccess = () => {
                const db = req.result;
                const tx = db.transaction('focusSessions', 'readwrite');
                const store = tx.objectStore('focusSessions');
                store.add({ todoId: null, durationMinutes: 90, completedAt: thisWeekIso });
                store.add({ todoId: null, durationMinutes: 60, completedAt: prevWeekIso });
                tx.oncomplete = () => resolve();
                tx.onerror = () => reject(tx.error);
            };
            req.onerror = () => reject(req.error);
        })""",
        [now_local.isoformat(), prev_week_local.isoformat()],
    )

    page.goto(f"{live_server_url}/performance", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__performanceReport !== undefined")

    assert page.locator("#kpi-weekly-hours").inner_text().strip() == "1.5"
    assert "50% vs last week" in page.locator("#kpi-weekly-trend").inner_text()
    assert page.locator("#kpi-completed-tasks").inner_text().strip() == "1"
    assert page.locator("#kpi-avg-karma").inner_text().strip() == "4.0"
    assert page.locator("#priority-count-high").inner_text().strip() == "1"
    assert page.locator("#priority-count-medium").inner_text().strip() == "0"
    assert page.locator("#priority-count-low").inner_text().strip() == "1"

    weeks_data = page.evaluate("() => window.__performanceReport.weeksData")
    assert len(weeks_data) == 26
    assert weeks_data[-1]["hours"] == 1.5
    assert weeks_data[-2]["hours"] == 1.0
    assert page_errors == []
