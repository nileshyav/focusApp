# Productivity Dashboard Context

A personal productivity workspace integrating a Pomodoro focus timer, task management, and analytics dashboard.

## Language

**Workspace**:
The single-user personal dashboard persisting locally within a user's browser.
_Avoid_: Account, tenant, organization, browser session

**Workspace Snapshot**:
A portable backup of a user's Workspace tasks, checklist items, and Focus Sessions used to preserve or transfer local data.
_Avoid_: Cloud sync, server backup

**Task**:
An actionable todo item with optional checklist sub-items, priority, deadline, and stopwatch tracking.
_Avoid_: Ticket, issue, story

**Focus Session**:
A timed Pomodoro duration interval recorded to measure productivity.
_Avoid_: Interval, work block, log

**Charcoal Black**:
The default high-contrast dark UI visual aesthetic utilizing deep charcoal surfaces and accessible content colors across the Workspace and analytics views.
_Avoid_: Pure black, OLED black, Fixed-only theme

**Night Glass**:
A selectable dark UI visual aesthetic utilizing glassmorphism gradients and frosted background panels.
_Avoid_: Default theme, Fixed-only theme
