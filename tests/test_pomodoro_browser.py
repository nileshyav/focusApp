"""
Ticket 05 tests: browser-local stopwatch persistence and Focus Session recording.
"""

from playwright.sync_api import Page


def test_stopwatch_persists_task_time_and_focus_completion_records_session(
    page: Page, live_server_url: str
) -> None:
    forbidden_paths = ("/log-time/", "/pomodoro/complete")
    sent_timer_requests: list[str] = []
    page.on(
        "request",
        lambda req: sent_timer_requests.append(req.url)
        if any(path in req.url for path in forbidden_paths)
        else None,
    )
    page.on("dialog", lambda dialog: dialog.accept())

    page.goto(f"{live_server_url}/", wait_until="domcontentloaded")
    page.fill('#add-todo-form input[name="title"]', "Deep Work")
    page.click('#add-todo-form button[type="submit"]')
    task_row = page.locator("#todo-list li").filter(has_text="Deep Work")
    task_row.wait_for(state="visible")

    # Edit Focus timer to 00:02 and verify persistence across reload
    page.click("#digit-mm")
    page.fill("#input-mm", "0")
    page.fill("#input-ss", "2")
    page.click('#timer-edit-box button:has-text("Set")')
    assert page.locator("#digit-mm").inner_text() == "00"
    assert page.locator("#digit-ss").inner_text() == "02"

    page.reload(wait_until="domcontentloaded")
    assert page.locator("#digit-mm").inner_text() == "00"
    assert page.locator("#digit-ss").inner_text() == "02"

    # Start task stopwatch & wait for Focus completion
    task_row = page.locator("#todo-list li").filter(has_text="Deep Work")
    task_row.locator(".btn-task-play").click()
    page.wait_for_function(
        "() => document.getElementById('completed-count')?.innerText === '1'",
        timeout=8000,
    )

    # Reload and verify both task timeSpent and IndexedDB focusSessions persisted
    page.reload(wait_until="domcontentloaded")
    assert page.locator("#completed-count").inner_text() == "1"

    task_row = page.locator("#todo-list li").filter(has_text="Deep Work")
    task_row.wait_for(state="visible")
    seconds_attr = int(task_row.locator('[id^="task-time-text-"]').get_attribute("data-seconds") or "0")
    assert seconds_attr >= 2

    sessions = page.evaluate(
        """() => new Promise((resolve, reject) => {
            const req = indexedDB.open('focus_workspace_db', 1);
            req.onsuccess = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('focusSessions')) return resolve([]);
                const tx = db.transaction('focusSessions', 'readonly');
                const getAll = tx.objectStore('focusSessions').getAll();
                getAll.onsuccess = () => resolve(getAll.result);
                getAll.onerror = () => reject(getAll.error);
            };
            req.onerror = () => reject(req.error);
        })"""
    )
    assert len(sessions) == 1
    assert sessions[0]["taskId"] is not None
    assert sessions[0]["durationMinutes"] > 0
    assert sessions[0]["completedAt"]
    assert sent_timer_requests == []


def test_break_completion_does_not_record_focus_session(
    page: Page, live_server_url: str
) -> None:
    page.on("dialog", lambda dialog: dialog.accept())
    page.goto(f"{live_server_url}/", wait_until="domcontentloaded")

    page.click("#btn-short")
    page.click("#digit-mm")
    page.fill("#input-mm", "0")
    page.fill("#input-ss", "1")
    page.click('#timer-edit-box button:has-text("Set")')

    page.click("#start-btn")
    page.wait_for_timeout(1600)

    assert page.locator("#completed-count").inner_text() == "0"
    session_count = page.evaluate(
        """() => new Promise((resolve, reject) => {
            const req = indexedDB.open('focus_workspace_db', 1);
            req.onsuccess = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains('focusSessions')) return resolve(0);
                const tx = db.transaction('focusSessions', 'readonly');
                const countReq = tx.objectStore('focusSessions').count();
                countReq.onsuccess = () => resolve(countReq.result);
                countReq.onerror = () => reject(countReq.error);
            };
            req.onerror = () => reject(req.error);
        })"""
    )
    assert session_count == 0
