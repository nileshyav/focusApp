"""
Ticket 04 tests: browser-local Task detail modal and checklist sub-items.
"""

from datetime import date
from playwright.sync_api import Page


def test_task_detail_modal_edits_and_checklists_persist_in_browser(
    page: Page, live_server_url: str
) -> None:
    forbidden_paths = (
        "/task/",
        "/update-description/",
        "/checklist/",
    )
    sent_modal_requests: list[str] = []
    page.on(
        "request",
        lambda req: sent_modal_requests.append(req.url)
        if any(path in req.url for path in forbidden_paths)
        else None,
    )

    page.goto(f"{live_server_url}/", wait_until="domcontentloaded")
    page.fill('#add-todo-form input[name="title"]', "Original Task")
    page.click('#add-todo-form button[type="submit"]')
    task_row = page.locator("#todo-list li").filter(has_text="Original Task")
    task_row.wait_for(state="visible")

    # Open modal by clicking task title
    task_row.locator("span.cursor-pointer").first.click()
    modal = page.locator("#task_detail_modal")
    modal.wait_for(state="visible")
    assert page.locator("#task-title-input").input_value() == "Original Task"

    # Edit title, priority, deadline, karma, and notes (including XSS text)
    xss_note = '<script>window.__noteXss=true</script>Important notes'
    today_iso = date.today().isoformat()
    page.fill("#task-title-input", "Updated Task Title")
    page.select_option('#task-detail-form select[name="priority"]', "high")
    page.fill('#task-detail-form input[name="deadline"]', today_iso)
    page.select_option('#task-detail-form select[name="karma"]', "5")
    page.fill("#task-description-input", xss_note)
    page.click('#task-detail-form button[type="submit"]')

    page.locator("#task-detail-content").filter(
        has_text="Task details saved successfully!"
    ).wait_for(state="visible")
    assert page.evaluate("() => window.__noteXss") is None

    # Add two checklist sub-items and toggle one
    page.fill('#checklist-add-form input[name="text"]', "Substep One")
    page.click('#checklist-add-form button[type="submit"]')
    page.locator("#task-detail-content li").filter(has_text="Substep One").wait_for(
        state="visible"
    )

    page.fill('#checklist-add-form input[name="text"]', "Substep Two")
    page.click('#checklist-add-form button[type="submit"]')
    sub_two = page.locator("#task-detail-content li").filter(has_text="Substep Two")
    sub_two.wait_for(state="visible")

    page.locator("#task-detail-content li").filter(has_text="Substep One").locator(
        'input[type="checkbox"]'
    ).click()
    page.locator("#task-detail-content").filter(has_text="(1/2 done)").wait_for(
        state="visible"
    )

    # Delete second checklist item -> 1/1 done
    sub_two.locator('button[title="Delete sub-task"]').click()
    page.locator("#task-detail-content").filter(has_text="(1/1 done)").wait_for(
        state="visible"
    )

    # Close modal via Escape or close button and check main list updates
    page.locator('#task_detail_modal button:has-text("✕")').click()
    updated_row = page.locator("#todo-list li").filter(has_text="Updated Task Title")
    updated_row.wait_for(state="visible")
    assert "Karma: 5/5" in updated_row.inner_text()
    assert "1/1" in updated_row.inner_text()
    assert "Due Today" in updated_row.inner_text()

    # Reload and re-open modal to verify full persistence
    page.reload(wait_until="domcontentloaded")
    updated_row = page.locator("#todo-list li").filter(has_text="Updated Task Title")
    updated_row.wait_for(state="visible")
    updated_row.locator("span.cursor-pointer").first.click()
    assert page.locator("#task-title-input").input_value() == "Updated Task Title"
    assert page.locator("#task-description-input").input_value() == xss_note
    assert page.locator('#task-detail-form select[name="karma"]').input_value() == "5"
    assert "(1/1 done)" in page.locator("#task-detail-content").inner_text()
    assert sent_modal_requests == []
