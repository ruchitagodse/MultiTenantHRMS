import { describe, expect, it } from 'vitest';
import { getMyTodoRemainingCount, isMyTodoTask } from './use-work-management-derived-state';

describe('My To-Do pagination helpers', () => {
  it('treats completed and cancelled tasks as terminal', () => {
    expect(isMyTodoTask({ status: 'pending' })).toBe(true);
    expect(isMyTodoTask({ status: 'in_progress' })).toBe(true);
    expect(isMyTodoTask({ status: 'awaiting_review' })).toBe(true);
    expect(isMyTodoTask({ status: 'on_hold' })).toBe(true);
    expect(isMyTodoTask({ status: 'completed' })).toBe(false);
    expect(isMyTodoTask({ status: 'cancelled' })).toBe(false);
  });

  it('does not count terminal rows already loaded toward remaining To-Dos', () => {
    const loadedTasks = [
      { status: 'pending' },
      { status: 'pending' },
      { status: 'pending' },
      { status: 'pending' },
      { status: 'completed' },
      { status: 'completed' },
      { status: 'cancelled' }
    ];

    expect(getMyTodoRemainingCount(loadedTasks, 5)).toBe(1);
  });

  it('never returns a negative remaining count', () => {
    expect(getMyTodoRemainingCount([{ status: 'pending' }, { status: 'awaiting_review' }], 1)).toBe(0);
  });
});
