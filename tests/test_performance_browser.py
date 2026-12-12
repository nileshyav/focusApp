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


def test_performance_surfaces_and_live_chart_retheming(
    page: Page, live_server_url: str
) -> None:
    chart_stub_js = """
        window.__chartInstances = [];
        window.Chart = function Chart(ctx, config) {
            this.ctx = ctx;
            this.config = config;
            this.data = config.data;
            this.options = config.options;
            this.scales = { x: { min: 0, max: 25 } };
            this.chartArea = { left: 0, right: 100 };
            this.updateCalls = 0;
            this.update = () => { this.updateCalls += 1; };
            this.destroy = () => {
                const idx = window.__chartInstances.indexOf(this);
                if (idx >= 0) window.__chartInstances.splice(idx, 1);
            };
            window.__chartInstances.push(this);
        };
    """
    page.route(
        "https://cdn.jsdelivr.net/npm/chart.js*",
        lambda route: route.fulfill(status=200, content_type="application/javascript", body=chart_stub_js),
    )

    page.goto(f"{live_server_url}/performance", wait_until="domcontentloaded")
    page.wait_for_function("() => window.__chartInstances && window.__chartInstances.length === 3")

    perf_styles = page.evaluate(
        """() => {
            const body = getComputedStyle(document.body);
            const h1 = getComputedStyle(document.querySelector('h1'));
            const card = getComputedStyle(document.querySelector('section .card'));
            return {
                bodyBg: body.backgroundColor,
                h1Color: h1.color,
                cardBg: card.backgroundColor,
            };
        }"""
    )
    assert perf_styles["bodyBg"] == "rgb(18, 18, 21)"
    assert perf_styles["h1Color"] == "rgb(244, 244, 245)"
    assert perf_styles["cardBg"] == "rgba(26, 26, 31, 0.88)"

    initial_chart_colors = page.evaluate(
        """() => window.__chartInstances.map(c => ({
            legend: c.options?.plugins?.legend?.labels?.color,
            xTick: c.options?.scales?.x?.ticks?.color,
            series0: c.data?.datasets?.[0]?.borderColor,
        }))"""
    )
    assert initial_chart_colors[0]["legend"] == "#f4f4f5"
    assert initial_chart_colors[1]["series0"] == "#38bdf8"

    # Switch theme live without page reload -> Chart.js instances must re-color immediately
    page.select_option("#theme-selector", "night")
    updated_chart_colors = page.evaluate(
        """() => window.__chartInstances.map(c => ({
            legend: c.options?.plugins?.legend?.labels?.color,
            xTick: c.options?.scales?.x?.ticks?.color,
            series0: c.data?.datasets?.[0]?.borderColor,
            updates: c.updateCalls,
        }))"""
    )
    assert updated_chart_colors[0]["legend"] == "#cbd5e1"
    assert updated_chart_colors[1]["series0"] == "#6366f1"
    assert all(c["updates"] >= 1 for c in updated_chart_colors)

    # Switch live to Emerald light theme -> Chart.js instances must switch to light-mode colors
    page.select_option("#theme-selector", "emerald")
    emerald_chart_colors = page.evaluate(
        """() => window.__chartInstances.map(c => ({
            legend: c.options?.plugins?.legend?.labels?.color,
            xGrid: c.options?.scales?.x?.grid?.color,
            series0: c.data?.datasets?.[0]?.borderColor,
            updates: c.updateCalls,
        }))"""
    )
    assert emerald_chart_colors[0]["legend"] == "#0f172a"
    assert emerald_chart_colors[1]["series0"] == "#059669"
    assert all(c["updates"] >= 2 for c in emerald_chart_colors)
