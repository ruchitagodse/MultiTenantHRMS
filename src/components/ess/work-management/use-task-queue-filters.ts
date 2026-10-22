'use client';

import { useState } from 'react';

export type PriorityFilterPill = 'today' | 'all' | 'overdue' | 'priority' | 'active' | 'hold' | 'review_pending' | 'today_overdue';

export function useTaskQueueFilters(today: string) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [projectFilter, setProjectFilter] = useState<string[]>([]);
  const [timeLogProjectDraft, setTimeLogProjectDraft] = useState<string[]>([]);
  const [timeLogCategoryDraft, setTimeLogCategoryDraft] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [workDate, setWorkDate] = useState('');
  const [workDateInput, setWorkDateInput] = useState('');
  const [timeLogDate, setTimeLogDate] = useState(today);
  const [timeLogRangeEnabled, setTimeLogRangeEnabled] = useState(false);
  const [timeLogFrom, setTimeLogFrom] = useState('');
  const [timeLogTo, setTimeLogTo] = useState('');
  const [timeLogFromInput, setTimeLogFromInput] = useState('');
  const [timeLogToInput, setTimeLogToInput] = useState('');
  const [timeLogRangeDraftEnabled, setTimeLogRangeDraftEnabled] = useState(false);
  const [timeLogFromDraft, setTimeLogFromDraft] = useState('');
  const [timeLogToDraft, setTimeLogToDraft] = useState('');
  const [timeLogFromDraftInput, setTimeLogFromDraftInput] = useState('');
  const [timeLogToDraftInput, setTimeLogToDraftInput] = useState('');
  const [dueFrom, setDueFrom] = useState('');
  const [dueTo, setDueTo] = useState('');
  const [dueFromInput, setDueFromInput] = useState('');
  const [dueToInput, setDueToInput] = useState('');
  const [startFrom, setStartFrom] = useState('');
  const [startTo, setStartTo] = useState('');
  const [startFromInput, setStartFromInput] = useState('');
  const [startToInput, setStartToInput] = useState('');
  const [priorityFilterPill, setPriorityFilterPill] = useState<PriorityFilterPill>('today');

  const clearFilters = () => {
    setDueFrom(''); setDueTo(''); setDueFromInput(''); setDueToInput('');
    setStartFrom(''); setStartTo(''); setStartFromInput(''); setStartToInput('');
    setProjectFilter([]); setCategoryFilter([]); setStatusFilter([]); setSearch('');
    setPriorityFilterPill('all'); setTimeLogRangeEnabled(false); setTimeLogFrom(''); setTimeLogTo('');
    setTimeLogFromInput(''); setTimeLogToInput('');
  };

  return { search, setSearch, categoryFilter, setCategoryFilter, projectFilter, setProjectFilter, timeLogProjectDraft, setTimeLogProjectDraft, timeLogCategoryDraft, setTimeLogCategoryDraft, statusFilter, setStatusFilter, workDate, setWorkDate, workDateInput, setWorkDateInput, timeLogDate, setTimeLogDate, timeLogRangeEnabled, setTimeLogRangeEnabled, timeLogFrom, setTimeLogFrom, timeLogTo, setTimeLogTo, timeLogFromInput, setTimeLogFromInput, timeLogToInput, setTimeLogToInput, timeLogRangeDraftEnabled, setTimeLogRangeDraftEnabled, timeLogFromDraft, setTimeLogFromDraft, timeLogToDraft, setTimeLogToDraft, timeLogFromDraftInput, setTimeLogFromDraftInput, timeLogToDraftInput, setTimeLogToDraftInput, dueFrom, setDueFrom, dueTo, setDueTo, dueFromInput, setDueFromInput, dueToInput, setDueToInput, startFrom, setStartFrom, startTo, setStartTo, startFromInput, setStartFromInput, startToInput, setStartToInput, priorityFilterPill, setPriorityFilterPill, clearFilters };
}
