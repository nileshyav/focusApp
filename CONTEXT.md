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

**Night Glass**:
The default dark UI visual aesthetic utilizing glassmorphism gradients and frosted background panels alongside selectable themes.
_Avoid_: Fixed-only theme
