# Side Drawer Closing Confirmation Migration Plan

This document outlines the technical design and steps to migrate the application's side drawers from direct closing on backdrop clicks to a dual-confirmation flow.

## 1. Context & Problem Statement
Currently, there are approximately **56 instances** of standard side drawers (styled with `.app-drawer-backdrop` and `.app-drawer-panel`) implemented across the codebase. Clicking outside the drawer (on the backdrop overlay) instantly closes the drawer. This leads to accidental loss of user progress/unsaved form data when users click outside the panel by mistake.

To resolve this with minimal code modifications, we will implement a global interceptor rather than modifying all 56 individual component files.

---

## 2. Proposed Solution: Event Capture Interceptor
Instead of modifying all 56 drawer components individually, we will register a single event listener at the root of the user workspace layout using JavaScript's **Event Capture Phase**.

When a user clicks anywhere on the page:
1. The event listener intercepts the click during the capture phase (before it propagates to the drawer component's local React `onClick` handler).
2. It checks if the clicked element has the class name `app-drawer-backdrop`.
3. If true, it prompts the user with a confirmation dialog: *"Are you sure you want to close this drawer? Unsaved changes may be lost."*
4. If the user cancels:
   * It calls `event.stopPropagation()` and `event.preventDefault()`.
   * This halts the event, preventing the drawer component's React `onClick` handler from ever executing (drawer remains open).
5. If the user confirms:
   * The event continues to propagate naturally, and the drawer closes.

---

## 3. Implementation Steps

### Step 1: Update the Shared Shell
Modify the shared layout wrapper [unified-shell.tsx](file:///c:/KhizarShaikh/Project/saashrms/src/components/shared/unified-shell.tsx) to register the event listener inside a `useEffect` hook.

```tsx
// Inside src/components/shared/unified-shell.tsx

useEffect(() => {
  const handleBackdropClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement;
    
    // Check if the click occurred on a side drawer backdrop
    if (target && target.classList.contains('app-drawer-backdrop')) {
      const confirmClose = window.confirm(
        "Are you sure you want to close this drawer? Unsaved changes may be lost."
      );
      
      if (!confirmClose) {
        event.stopPropagation();
        event.preventDefault();
      }
    }
  };

  // Register on document in the capture phase (third argument = true)
  document.addEventListener('click', handleBackdropClick, true);
  
  return () => {
    document.removeEventListener('click', handleBackdropClick, true);
  };
}, []);
```

---

## 4. Verification Checklist
- [ ] **Open Any Side Drawer:** Navigate to any page containing a drawer (e.g., Announcements, Create Ticket, Scrum Task Details).
- [ ] **Verify Panel Clicks:** Click inside the drawer panel. Ensure no prompt is shown and the panel responds normally.
- [ ] **Verify Backdrop Click (Cancel):** Click outside the drawer on the backdrop. When the confirmation prompt appears, click **Cancel**. Ensure the drawer remains open.
- [ ] **Verify Backdrop Click (OK):** Click obedience on the backdrop. When the confirmation prompt appears, click **OK**. Ensure the drawer closes.
- [ ] **Verify Internal Close Button:** Click the explicit close/cancel button inside the drawer. It should close immediately without prompting, as it does not target the backdrop.
