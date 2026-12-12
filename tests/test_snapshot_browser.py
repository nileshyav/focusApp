"""
Ticket 07 tests: Workspace Snapshot JSON export, schema validation, Replace, and Merge import.
"""

import json
from pathlib import Path
from playwright.sync_api import Browser, Page


def test_workspace_snapshot_export_and_replace_import(
    browser: Browser, live_server_url: str, tmp_path: Path
) -> None:
    ctx_src = browser.new_context(accept_downloads=True)
    ctx_dst = browser.new_context()
    try:
        src = ctx_src.new_page()
        src.on("dialog", lambda d: d.accept())
        src.goto(f"{live_server_url}/", wait_until="domcontentloaded")

        # Create task + checklist + focus session + theme preference
        src.select_option("#theme-selector", "dracula")
        src.fill('#add-todo-form input[name="title"]', "Backup Task")
        src.select_option('#add-todo-form select[name="priority"]', "high")
        src.click('#add-todo-form button[type="submit"]')

        row = src.locator("#todo-list li").filter(has_text="Backup Task")
        row.wait_for(state="visible")
        row.locator("span.cursor-pointer").first.click()
        src.fill('#checklist-add-form input[name="text"]', "Verify backup")
        src.click('#checklist-add-form button[type="submit"]')
        src.locator("#task-detail-content li").filter(has_text="Verify backup").wait_for(
            state="visible"
        )
        src.locator('#task_detail_modal button:has-text("✕")').click()

        # Record a quick 1s focus session
        src.click("#digit-mm")
        src.fill("#input-mm", "0")
        src.fill("#input-ss", "1")
        src.click('#timer-edit-box button:has-text("Set")')
        src.locator("#todo-list li").filter(has_text="Backup Task").locator(".btn-task-play").click()
        src.wait_for_function(
            "() => document.getElementById('completed-count')?.innerText === '1'",
            timeout=8000,
        )

        # Export snapshot
        with src.expect_download() as download_info:
            src.click("#export-workspace-btn")
        download = download_info.value
        snapshot_file = tmp_path / "workspace-backup.json"
        download.save_as(snapshot_file)

        snapshot_data = json.loads(snapshot_file.read_text(encoding="utf-8"))
        assert snapshot_data["version"] == 1
        assert len(snapshot_data["tasks"]) == 1
        assert snapshot_data["tasks"][0]["title"] == "Backup Task"
        assert len(snapshot_data["checklistItems"]) == 1
        assert snapshot_data["checklistItems"][0]["text"] == "Verify backup"
        assert len(snapshot_data["focusSessions"]) == 1
        assert snapshot_data["preferences"]["theme"] == "dracula"

        # Destination browser: add an existing task & active timer, then test invalid JSON & Replace import
        dst = ctx_dst.new_page()
        dst.goto(f"{live_server_url}/", wait_until="domcontentloaded")
        dst.fill('#add-todo-form input[name="title"]', "Existing Destination Task")
        dst.click('#add-todo-form button[type="submit"]')
        dst_row = dst.locator("#todo-list li").filter(has_text="Existing Destination Task")
        dst_row.wait_for(state="visible")
        dst_row.locator(".btn-task-play").click()
        assert dst.locator("#active-task-title").inner_text() == "Existing Destination Task"
        dst.click("#start-btn")  # pause

        for bad_name, bad_content in [
            ("bad.json", "{not valid json"),
            (
                "bad-duration.json",
                json.dumps(
                    {
                        "version": 1,
                        "tasks": [],
                        "checklistItems": [],
                        "focusSessions": [{"durationMinutes": None, "completedAt": "2026-12-12T10:00:00Z"}],
                    }
                ),
            ),
        ]:
            bad_file = tmp_path / bad_name
            bad_file.write_text(bad_content, encoding="utf-8")
            dst.set_input_files("#import-snapshot-input", str(bad_file))
            dst.locator("#import-error-alert").wait_for(state="visible")
            dst.locator('#import_snapshot_modal button:has-text("Cancel")').click()

        # Existing data untouched
        dst.locator("#todo-list li").filter(has_text="Existing Destination Task").wait_for(
            state="visible"
        )

        # Valid file -> Replace updates tasks, count, theme, timer duration, and clears stale active task immediately
        dst.set_input_files("#import-snapshot-input", str(snapshot_file))
        dst.locator("#import-replace-btn").wait_for(state="visible")
        dst.click("#import-replace-btn")

        dst.locator("#todo-list li").filter(has_text="Backup Task").wait_for(state="visible")
        assert (
            dst.locator("#todo-list li").filter(has_text="Existing Destination Task").count() == 0
        )
        assert dst.locator("#completed-count").inner_text() == "1"
        assert dst.locator("html").get_attribute("data-theme") == "dracula"
        assert dst.locator("#digit-mm").inner_text() == "00"
        assert dst.locator("#digit-ss").inner_text() == "01"
        assert "None" in dst.locator("#active-task-title").inner_text()

        # Verify checklist & performance report survived reload
        dst.reload(wait_until="domcontentloaded")
        restored_row = dst.locator("#todo-list li").filter(has_text="Backup Task")
        restored_row.wait_for(state="visible")
        assert "1/1" in restored_row.inner_text() or "0/1" in restored_row.inner_text()
        dst.goto(f"{live_server_url}/performance", wait_until="domcontentloaded")
        dst.wait_for_function("() => window.__performanceReport !== undefined")
        assert dst.locator("#priority-count-high").inner_text().strip() == "1"
    finally:
        ctx_src.close()
        ctx_dst.close()


def test_workspace_snapshot_merge_preserves_existing_and_remaps_ids(
    page: Page, live_server_url: str, tmp_path: Path
) -> None:
    page.goto(f"{live_server_url}/", wait_until="domcontentloaded")

    # Create Task 1 with checklist in destination
    page.fill('#add-todo-form input[name="title"]', "Local Task 1")
    page.click('#add-todo-form button[type="submit"]')
    page.locator("#todo-list li").filter(has_text="Local Task 1").wait_for(state="visible")

    # Build a snapshot with colliding ID=1 for a different task + linked checklist + focus session
    snapshot_payload = {
        "version": 1,
        "exportedAt": "2026-12-12T10:00:00.000Z",
        "tasks": [
            {
                "id": 1,
                "title": "Imported Task 2",
                "completed": False,
                "timeSpent": 30,
                "description": "Merged notes",
                "priority": "high",
                "deadline": "",
                "karma": 3,
                "createdAt": "2026-12-12T09:00:00.000Z",
            }
        ],
        "checklistItems": [
            {
                "id": 1,
                "todoId": 1,
                "text": "Linked checklist on imported task",
                "completed": True,
                "createdAt": "2026-12-12T09:05:00.000Z",
            }
        ],
        "focusSessions": [
            {
                "id": 1,
                "taskId": 1,
                "durationMinutes": 25,
                "completedAt": "2026-12-12T09:30:00.000Z",
            }
        ],
        "preferences": {},
    }
    snap_file = tmp_path / "merge-snapshot.json"
    snap_file.write_text(json.dumps(snapshot_payload), encoding="utf-8")

    page.set_input_files("#import-snapshot-input", str(snap_file))
    page.locator("#import-merge-btn").wait_for(state="visible")
    page.click("#import-merge-btn")

    local_row = page.locator("#todo-list li").filter(has_text="Local Task 1")
    imported_row = page.locator("#todo-list li").filter(has_text="Imported Task 2")
    local_row.wait_for(state="visible")
    imported_row.wait_for(state="visible")

    # Checklist must belong to Imported Task 2 (1/1), NOT Local Task 1
    assert "1/1" in imported_row.inner_text()
    assert "1/1" not in local_row.inner_text()
    assert page.locator("#completed-count").inner_text() == "1"


def test_workspace_snapshot_exports_charcoal_default_and_handles_invalid_theme(
    browser: Browser, live_server_url: str, tmp_path: Path
) -> None:
    ctx = browser.new_context(accept_downloads=True)
    try:
        page = ctx.new_page()
        page.goto(f"{live_server_url}/", wait_until="domcontentloaded")

        with page.expect_download() as download_info:
            page.click("#export-workspace-btn")
        snap_file = tmp_path / "default-theme-snapshot.json"
        download_info.value.save_as(snap_file)

        data = json.loads(snap_file.read_text(encoding="utf-8"))
        assert data["preferences"]["theme"] == "charcoal"

        # Import snapshot with invalid theme -> falls back safely to charcoal
        data["preferences"]["theme"] = "invalid-theme-xyz"
        bad_theme_file = tmp_path / "invalid-theme-snapshot.json"
        bad_theme_file.write_text(json.dumps(data), encoding="utf-8")

        page.select_option("#theme-selector", "night")
        page.set_input_files("#import-snapshot-input", str(bad_theme_file))
        page.locator("#import-replace-btn").wait_for(state="visible")
        page.click("#import-replace-btn")
        page.locator("#import_snapshot_modal").wait_for(state="hidden")

        assert page.locator("html").get_attribute("data-theme") == "charcoal"
        assert page.locator("#theme-selector").input_value() == "charcoal"
    finally:
        ctx.close()
