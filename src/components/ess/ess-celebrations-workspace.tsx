'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import {
  SectionCard
} from '@/components/ui/workspace-primitives';
import type { BirthdayRecord, BirthdaySummary, CelebrationEventRecord } from '@/modules/birthdays';
import { EmployeeAvatar } from '@/components/shared/employee-photo-uploader';

type EssCelebrationsWorkspaceProps = {
  birthdays: BirthdaySummary;
  currentEmployeeId: string;
  currentEmployeeName: string;
};

const DEFAULT_WISHES = [
  'One thing I appreciate about you is the energy you bring to the team. Happy birthday!',
  'A favorite part of working with you is how dependable and thoughtful you are. Have a wonderful birthday!',
  'Wishing you a year filled with good health, calm days, and exciting wins. Happy birthday!'
];

const labelEventType = (value: CelebrationEventRecord['eventType']) =>
  value.replaceAll('_', ' ').replace(/\b\w/g, (character) => character.toUpperCase());

function OfficeEventFeed({ events }: { events: CelebrationEventRecord[] }) {
  if (events.length === 0) {
    return <p className="px-5 py-8 text-center text-sm text-[color:var(--text-muted)]">No office events are scheduled in the upcoming window.</p>;
  }

  return <div className="divide-y divide-[color:var(--border)] overflow-hidden rounded-2xl border border-[color:var(--border)] bg-white">
    {events.map((event) => <div key={event.id} className="px-5 py-4">
      <div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-slate-950">{event.title}</p><span className="status-pill-warning">{labelEventType(event.eventType)}</span></div>
      <p className="mt-1 text-sm text-slate-700">{new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(event.startsAt))}</p>
      {event.description ? <p className="mt-2 whitespace-pre-wrap text-sm text-[color:var(--text-muted)]">{event.description}</p> : null}
    </div>)}
  </div>;
}

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    if (typeof data === 'object' && data !== null && 'message' in data) {
      throw new Error(String((data as { message: unknown }).message));
    }

    throw new Error('Unable to send birthday wish');
  }

  return data as T;
};

export function EssCelebrationsWorkspace({
  birthdays,
  currentEmployeeId
}: EssCelebrationsWorkspaceProps) {
  const [today, setToday] = useState(birthdays.today);
  const [anniversariesToday, setAnniversariesToday] = useState(birthdays.anniversariesToday);
  const [selectedBirthday, setSelectedBirthday] = useState<BirthdayRecord | null>(null);
  const [message, setMessage] = useState(DEFAULT_WISHES[0]);
  const [revealedWishIds, setRevealedWishIds] = useState<Set<string>>(() => new Set());
  const [selectedWishId, setSelectedWishId] = useState<string | null>(
    () => {
      if (birthdays.receivedWishes.length > 0) {
        return birthdays.receivedWishes[0].id;
      }

      if (birthdays.receivedAnniversaryWishes.length > 0) {
        return birthdays.receivedAnniversaryWishes[0].id;
      }

      return null;
    }
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const currentReceivedWishes = [
    ...birthdays.receivedWishes,
    ...birthdays.receivedAnniversaryWishes
  ];
  const matchedSelectedWish = currentReceivedWishes.find((wish) => wish.id === selectedWishId);
  const selectedWish =
    matchedSelectedWish || (currentReceivedWishes.length > 0 ? currentReceivedWishes[0] : null);
  const todayCelebrations = [...today, ...anniversariesToday];
  const upcomingCelebrations = [
    ...birthdays.upcoming.map((celebration) => ({
      ...celebration,
      celebrationType: 'birthday' as const
    })),
    ...birthdays.anniversariesUpcoming
  ];
  const officeEvents = [...birthdays.eventsToday, ...birthdays.eventsUpcoming];
  const celebrationsEnabled =
    birthdays.settings.enabled && birthdays.settings.employeeVisibility !== 'hidden';

  const sendWish = () => {
    if (!selectedBirthday) {
      return;
    }

    startTransition(async () => {
      setError(null);
      setFeedback(null);

      try {
        await requestJson('/api/ess/birthdays/wishes', {
          method: 'POST',
          body: JSON.stringify({
            recipientEmployeeId: selectedBirthday.employeeId,
            celebrationType: selectedBirthday.celebrationType ?? 'birthday',
            message
          })
        });
        if (selectedBirthday.celebrationType === 'work_anniversary') {
          setAnniversariesToday((current) =>
            current.map((anniversary) =>
              anniversary.employeeId === selectedBirthday.employeeId
                ? { ...anniversary, hasWished: true }
                : anniversary
            )
          );
        } else {
          setToday((current) =>
            current.map((birthday) =>
              birthday.employeeId === selectedBirthday.employeeId
                ? { ...birthday, hasWished: true }
                : birthday
            )
          );
        }
        setFeedback(`Wish sent to ${selectedBirthday.displayName}.`);
        setSelectedBirthday(null);
      } catch (sendError) {
        setError(sendError instanceof Error ? sendError.message : 'Unable to send birthday wish');
      }
    });
  };

  if (!celebrationsEnabled) {
    return (
      <div className="space-y-6">
        <SectionCard title="Celebrations" description="Birthday and anniversary sharing is not enabled for employee self-service right now." >
          <Link href="/ess" className="btn-secondary">Back to dashboard</Link>
        </SectionCard>
        <SectionCard title="Office events" description="Celebrations and gatherings shared by your workplace.">
          <OfficeEventFeed events={officeEvents} />
        </SectionCard>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="surface-card overflow-hidden border border-rose-100 bg-[#fffaf6]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rose-100 px-5 py-4">
          <div>
            <p className="section-label text-[color:var(--brand)]">Celebration wall</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-950">
              Celebrate people, not only dates
            </h1>
          </div>
          <Link href="/ess" className="btn-secondary">
            Back to dashboard
          </Link>
        </div>
        <div className="grid gap-3 px-5 py-4 md:grid-cols-3">
          <div className="rounded-2xl border border-white bg-white/80 px-4 py-3 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-muted)]">
              Celebrating today
            </p>
            <p className="mt-2 text-2xl font-semibold text-slate-950">
              {String(todayCelebrations.length)}
            </p>
          </div>
          <div className="rounded-2xl border border-white bg-white/80 px-4 py-3 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-muted)]">
              My wishes
            </p>
            <p className="mt-2 text-2xl font-semibold text-slate-950">
              {String(currentReceivedWishes.length)}
            </p>
          </div>
          <div className="rounded-2xl border border-white bg-white/80 px-4 py-3 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-muted)]">
              Upcoming window
            </p>
            <p className="mt-2 text-2xl font-semibold text-slate-950">
              {String(birthdays.settings.upcomingDays)} days
            </p>
          </div>
        </div>
      </section>

      {officeEvents.length > 0 ? <SectionCard title="Office events" description="Celebrations and gatherings shared by your workplace.">
        <OfficeEventFeed events={officeEvents} />
      </SectionCard> : null}

      <div className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
        <SectionCard
          title="My celebration inbox"
          description=""
        >
          {currentReceivedWishes.length === 0 ? (
            <div className="surface-muted px-5 py-10 text-sm text-[color:var(--text-muted)]">
              No wishes received today.
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-[color:var(--border)] bg-white shadow-sm">
              <div className="grid min-h-[22rem] lg:grid-cols-[17rem_1fr]">
                <div className="border-b border-[color:var(--border)] bg-slate-50 lg:border-b-0 lg:border-r">
                  <div className="border-b border-[color:var(--border)] bg-white px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-muted)]">
                      Inbox
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {String(currentReceivedWishes.length)} message
                      {currentReceivedWishes.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="max-h-[26rem] overflow-y-auto">
                    {currentReceivedWishes.map((wish) => {
                      const selected = selectedWish?.id === wish.id;
                      const revealed = revealedWishIds.has(wish.id);

                      return (
                        <button
                          key={wish.id}
                          type="button"
                          className={[
                            'flex w-full items-start gap-3 border-b border-[color:var(--border)] px-4 py-3 text-left transition',
                            selected
                              ? 'bg-white shadow-[inset_3px_0_0_var(--brand)]'
                              : 'bg-transparent hover:bg-white/80'
                          ].join(' ')}
                          onClick={() => {
                            setSelectedWishId(wish.id);
                          }}
                        >
                          <EmployeeAvatar
                            displayName={wish.sender.displayName}
                            profilePhotoUrl={null}
                            className="h-9 w-9 text-xs"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-slate-950">
                              {wish.sender.displayName}
                            </span>
                            <span className="mt-0.5 block truncate text-xs text-[color:var(--text-muted)]">
                              {revealed ? wish.message : 'Click to reveal this wish'}
                            </span>
                          </span>
                          {!revealed ? (
                            <span className="mt-1 h-2 w-2 rounded-full bg-[color:var(--brand)]" />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {selectedWish ? (
                <div className="flex min-h-[22rem] flex-col bg-white">
                  <div className="border-b border-[color:var(--border)] px-5 py-4">
                    <div className="flex items-center gap-3">
                      <EmployeeAvatar
                        displayName={selectedWish.sender.displayName}
                        profilePhotoUrl={null}
                        className="h-11 w-11 text-sm"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-base font-semibold text-slate-900">
                          {selectedWish.sender.displayName}
                        </p>
                        <p className="text-xs text-[color:var(--text-muted)]">
                          {[selectedWish.sender.departmentName, selectedWish.sender.office]
                            .filter(Boolean)
                            .join(' / ') || 'Team member'}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-5">
                    {revealedWishIds.has(selectedWish.id) ? (
                      <div className="rounded-2xl bg-[color:var(--surface-muted)] p-5">
                        <p className="text-sm leading-7 text-slate-800">
                          {selectedWish.message}
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] p-6 text-center">
                        <p className="text-sm font-semibold text-slate-900">
                          A sealed celebration wish
                        </p>
                        <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
                          Reveal this message when you are ready.
                        </p>
                        <button
                          type="button"
                          className="btn-primary mt-4"
                          onClick={() => {
                            setRevealedWishIds((current) => {
                              const next = new Set(current);
                              next.add(selectedWish.id);
                              return next;
                            });
                          }}
                        >
                          Reveal wish
                        </button>
                      </div>
                    )}
                    <p className="mt-4 text-xs text-[color:var(--text-muted)]">
                      Wishes are private to you on your celebration day.
                    </p>
                  </div>
                </div>
                ) : null}
              </div>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Today's celebrations"
          description="Wish teammates who are celebrating right now."
        >
          {todayCelebrations.length === 0 ? (
            <div className="surface-muted px-5 py-10 text-sm text-[color:var(--text-muted)]">
              No birthdays or work anniversaries today.
            </div>
          ) : (
            <div className="space-y-3">
              {todayCelebrations.map((celebration) => {
                const isSelf = celebration.employeeId === currentEmployeeId;
                const isAnniversary = celebration.celebrationType === 'work_anniversary';
                const celebrationLabel = isAnniversary
                  ? `${String(celebration.yearsCompleted ?? 1)} year${
                      celebration.yearsCompleted === 1 ? '' : 's'
                    } work anniversary`
                  : 'Birthday';
                return (
                  <article
                    key={`${celebration.celebrationType ?? 'birthday'}-${celebration.employeeId}`}
                    className="rounded-2xl border border-[color:var(--border)] bg-white p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <EmployeeAvatar
                          displayName={celebration.displayName}
                          profilePhotoUrl={celebration.profilePhotoUrl}
                          className="h-11 w-11 text-sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-base font-semibold text-slate-900">
                              {celebration.displayName}
                            </h3>
                            <span className={isAnniversary ? 'status-pill-success' : 'status-pill-warning'}>
                              {celebrationLabel}
                            </span>
                            {isSelf ? <span className="status-pill-brand">You</span> : null}
                          </div>
                          <p className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-xs leading-5 text-[color:var(--text-muted)]">
                            <span>
                              <strong className="font-semibold text-slate-700">Job title:</strong>{' '}
                              {celebration.jobTitle ?? 'Not set'}
                            </span>
                            <span>
                              <strong className="font-semibold text-slate-700">Department:</strong>{' '}
                              {celebration.department?.name ?? 'Not set'}
                            </span>
                          </p>
                        </div>
                      </div>
                      {!isSelf && !celebration.hasWished ? (
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => {
                            setMessage(DEFAULT_WISHES[0]);
                            setSelectedBirthday(celebration);
                          }}
                        >
                          Wish
                        </button>
                      ) : null}
                      {!isSelf && celebration.hasWished ? (
                        <span className="status-pill-success">Wished</span>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {feedback ? <p className="mt-4 text-sm text-emerald-700">{feedback}</p> : null}
          {error ? <p className="mt-4 text-sm text-rose-700">{error}</p> : null}
        </SectionCard>
      </div>

      <SectionCard
        title="Upcoming celebrations"
        description=""
      >
        {upcomingCelebrations.length === 0 ? (
          <div className="surface-muted px-5 py-10 text-sm text-[color:var(--text-muted)]">
            No upcoming celebrations in this window.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {upcomingCelebrations.map((celebration) => {
              const isAnniversary = celebration.celebrationType === 'work_anniversary';
              return (
              <article
                key={`${celebration.celebrationType ?? 'birthday'}-${celebration.employeeId}`}
                className="surface-muted border border-[color:var(--border)] p-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <EmployeeAvatar
                      displayName={celebration.displayName}
                      profilePhotoUrl={celebration.profilePhotoUrl}
                      className="h-10 w-10 text-xs"
                    />
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold text-slate-900">
                        {celebration.displayName}
                      </h3>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        {isAnniversary
                          ? celebration.yearsCompleted
                            ? `${String(celebration.yearsCompleted)} year${celebration.yearsCompleted === 1 ? '' : 's'} anniversary`
                            : 'Work anniversary'
                          : 'Birthday'}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-[color:var(--brand)]">
                    {celebration.birthdayLabel}
                  </span>
                </div>
              </article>
              );
            })}
          </div>
        )}
      </SectionCard>

      {selectedBirthday ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-950">
              Wish {selectedBirthday.displayName}
            </h3>
            <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
              Choose a prompt or write something personal. Meaningful wishes feel better than generic greetings.
            </p>
            <div className="mt-4 space-y-2">
              {DEFAULT_WISHES.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={[
                    'w-full rounded-lg border px-3 py-2 text-left text-sm transition',
                    message === preset
                      ? 'border-[color:var(--brand)] bg-[color:var(--brand-soft)] text-slate-950'
                      : 'border-[color:var(--border)] bg-white text-slate-700 hover:bg-slate-50'
                  ].join(' ')}
                  onClick={() => {
                    setMessage(preset);
                  }}
                >
                  {preset}
                </button>
              ))}
            </div>
            <textarea
              value={message}
              onChange={(event) => {
                setMessage(event.target.value);
              }}
              className="input-field mt-4 min-h-28"
              maxLength={300}
            />
            <div className="mt-4 flex justify-end gap-3">
              <button
                type="button"
                className="btn-secondary"
                disabled={isPending}
                onClick={() => {
                  setSelectedBirthday(null);
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={isPending || message.trim().length < 2}
                onClick={sendWish}
              >
                {isPending ? 'Sending...' : 'Send wish'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
