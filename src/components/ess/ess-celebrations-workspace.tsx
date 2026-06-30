'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import {
  SectionCard,
  StatCard
} from '@/components/ui/workspace-primitives';
import type { BirthdayRecord, BirthdaySummary } from '@/modules/birthdays';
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
  currentEmployeeId,
  currentEmployeeName
}: EssCelebrationsWorkspaceProps) {
  const [today, setToday] = useState(birthdays.today);
  const [anniversariesToday, setAnniversariesToday] = useState(birthdays.anniversariesToday);
  const [selectedBirthday, setSelectedBirthday] = useState<BirthdayRecord | null>(null);
  const [message, setMessage] = useState(DEFAULT_WISHES[0]);
  const [revealedWishIds, setRevealedWishIds] = useState<Set<string>>(() => new Set());
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const currentEmployeeBirthday = birthdays.currentEmployeeBirthday;
  const currentEmployeeAnniversary = birthdays.currentEmployeeAnniversary;
  const currentReceivedWishes = [
    ...birthdays.receivedWishes,
    ...birthdays.receivedAnniversaryWishes
  ];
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
      <SectionCard
        title="Celebrations"
        description="Birthday celebrations are not enabled for employee self-service right now."
      >
        <Link href="/ess" className="btn-secondary">
          Back to dashboard
        </Link>
      </SectionCard>
    );
  }

  return (
    <div className="space-y-6">
      <section className="surface-card overflow-hidden">
        <div className="grid gap-0 xl:grid-cols-[1.15fr_0.85fr]">
          <div className="p-6 md:p-8">
            <p className="section-label">Celebration wall</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 md:text-[2.35rem]">
              Celebrate people, not just dates
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-[color:var(--text-muted)] md:text-base md:leading-8">
              Send wishes to teammates celebrating birthdays and work anniversaries, and keep track of upcoming moments across the workplace.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/ess" className="btn-secondary">
                Back to dashboard
              </Link>
            </div>
          </div>
          <div className="surface-muted p-6 md:p-8">
            <p className="section-label">Your context</p>
            <div className="mt-4 space-y-3 text-sm leading-7 text-[color:var(--text-muted)]">
              <p>
                <strong className="text-slate-900">Employee:</strong> {currentEmployeeName}
              </p>
              <p>
                <strong className="text-slate-900">Upcoming window:</strong>{' '}
                {String(birthdays.settings.upcomingDays)} days
              </p>
              <p>
                <strong className="text-slate-900">Timezone:</strong>{' '}
                {birthdays.settings.timezone}
              </p>
            </div>
          </div>
        </div>
      </section>

      {currentEmployeeBirthday ? (
        <section className="surface-card overflow-hidden border border-amber-200 bg-amber-50">
          <div className="grid gap-0 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="p-6 md:p-8">
              <p className="section-label text-amber-700">Your birthday</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 md:text-4xl">
                This day belongs to you, {currentEmployeeBirthday.displayName}
              </h2>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-700 md:text-base md:leading-8">
                Your teammates can send wishes through the wall today. Reveal each note at your pace and keep the day feeling personal.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <span className="status-pill-warning">Birthday mode active</span>
                <span className="status-pill-success">
                  {String(birthdays.receivedWishes.length)} wish{birthdays.receivedWishes.length === 1 ? '' : 'es'}
                </span>
              </div>
            </div>
            <div className="border-t border-amber-200 bg-white/75 p-6 md:p-8 lg:border-l lg:border-t-0">
              <p className="text-sm font-semibold text-slate-900">A small note from the workplace</p>
              <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                May this year bring meaningful work, steady growth, and plenty of days that feel lighter than expected.
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {currentEmployeeAnniversary ? (
        <section className="surface-card overflow-hidden border border-teal-200 bg-teal-50">
          <div className="grid gap-0 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="p-6 md:p-8">
              <p className="section-label text-teal-700">Your work anniversary</p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 md:text-4xl">
                {String(currentEmployeeAnniversary.yearsCompleted ?? 1)} year{currentEmployeeAnniversary.yearsCompleted === 1 ? '' : 's'} with the team
              </h2>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-700 md:text-base md:leading-8">
                Today marks your journey with the company. Teammates can send anniversary wishes through this wall.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <span className="status-pill-success">Anniversary mode active</span>
                <span className="status-pill-brand">
                  {String(birthdays.receivedAnniversaryWishes.length)} wish{birthdays.receivedAnniversaryWishes.length === 1 ? '' : 'es'}
                </span>
              </div>
            </div>
            <div className="border-t border-teal-200 bg-white/75 p-6 md:p-8 lg:border-l lg:border-t-0">
              <p className="text-sm font-semibold text-slate-900">A note for the milestone</p>
              <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                Thank you for the time, care, and contribution you have brought into the workplace.
              </p>
            </div>
          </div>
        </section>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-4">
        <StatCard
          label="Celebrating today"
          value={String(today.length + anniversariesToday.length)}
          hint="Birthdays and work anniversaries today."
          tone="brand"
        />
        <StatCard
          label="Upcoming"
          value={String(birthdays.upcoming.length + birthdays.anniversariesUpcoming.length)}
          hint="Celebrations inside the configured look-ahead window."
          tone="neutral"
        />
        <StatCard
          label="My wishes"
          value={String(currentReceivedWishes.length)}
          hint="Celebration wishes received by you today."
          tone="success"
        />
        <StatCard
          label="Window"
          value={`${String(birthdays.settings.upcomingDays)} days`}
          hint="Configured by HR."
          tone="warning"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_0.8fr]">
        <SectionCard
          title="Today's celebration wall"
          description="Wish teammates who are celebrating today."
        >
          {today.length === 0 ? (
            <div className="surface-muted px-5 py-10 text-sm text-[color:var(--text-muted)]">
              No birthdays today.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {today.map((birthday) => {
                const isSelf = birthday.employeeId === currentEmployeeId;
                return (
                  <article key={birthday.employeeId} className="surface-muted border border-[color:var(--border)] p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <EmployeeAvatar
                          displayName={birthday.displayName}
                          profilePhotoUrl={birthday.profilePhotoUrl}
                          className="h-12 w-12 text-sm"
                        />
                        <div className="min-w-0">
                          <h3 className="truncate text-xl font-semibold text-slate-900">
                            {birthday.displayName}
                          </h3>
                          <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                            {[birthday.department?.name, birthday.office].filter(Boolean).join(' / ') || 'Team member'}
                          </p>
                        </div>
                      </div>
                      {isSelf ? <span className="status-pill-warning">You</span> : null}
                    </div>
                    <div className="mt-5 flex flex-wrap gap-2">
                      {!isSelf && !birthday.hasWished ? (
                        <button
                          type="button"
                          className="btn-primary"
                          onClick={() => {
                            setMessage(DEFAULT_WISHES[0]);
                            setSelectedBirthday(birthday);
                          }}
                        >
                          Send wish
                        </button>
                      ) : null}
                      {!isSelf && birthday.hasWished ? (
                        <span className="status-pill-success">Wished</span>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          {anniversariesToday.length > 0 ? (
            <div className="mt-5">
              <p className="mb-3 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                Work anniversaries
              </p>
              <div className="grid gap-4 md:grid-cols-2">
                {anniversariesToday.map((anniversary) => {
                  const isSelf = anniversary.employeeId === currentEmployeeId;
                  return (
                    <article key={anniversary.employeeId} className="surface-muted border border-[color:var(--border)] p-5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <EmployeeAvatar
                            displayName={anniversary.displayName}
                            profilePhotoUrl={anniversary.profilePhotoUrl}
                            className="h-12 w-12 text-sm"
                          />
                          <div className="min-w-0">
                            <h3 className="truncate text-xl font-semibold text-slate-900">
                              {anniversary.displayName}
                            </h3>
                            <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                              {anniversary.yearsCompleted
                                ? `${String(anniversary.yearsCompleted)} year${anniversary.yearsCompleted === 1 ? '' : 's'} completed`
                                : 'Work anniversary'}
                            </p>
                          </div>
                        </div>
                        {isSelf ? <span className="status-pill-warning">You</span> : null}
                      </div>
                      <div className="mt-5 flex flex-wrap gap-2">
                        {!isSelf && !anniversary.hasWished ? (
                          <button
                            type="button"
                            className="btn-primary"
                            onClick={() => {
                              setMessage(DEFAULT_WISHES[0]);
                              setSelectedBirthday(anniversary);
                            }}
                          >
                            Send wish
                          </button>
                        ) : null}
                        {!isSelf && anniversary.hasWished ? (
                          <span className="status-pill-success">Wished</span>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : null}
          {feedback ? <p className="mt-4 text-sm text-emerald-700">{feedback}</p> : null}
          {error ? <p className="mt-4 text-sm text-rose-700">{error}</p> : null}
        </SectionCard>

        <SectionCard
          title="My celebration inbox"
          description="Private wishes you have received today. Reveal each card when you are ready."
        >
          {currentReceivedWishes.length === 0 ? (
            <div className="surface-muted px-5 py-10 text-sm text-[color:var(--text-muted)]">
              No wishes received today.
            </div>
          ) : (
            <div className="grid gap-3">
              {currentReceivedWishes.map((wish) => (
                <article key={wish.id} className="surface-muted overflow-hidden border border-[color:var(--border)]">
                  {revealedWishIds.has(wish.id) ? (
                    <div className="p-4">
                      <p className="text-sm leading-6 text-slate-800">{wish.message}</p>
                      <p className="mt-3 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                        {wish.sender.displayName}
                      </p>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-4 p-4 text-left"
                      onClick={() => {
                        setRevealedWishIds((current) => {
                          const next = new Set(current);
                          next.add(wish.id);
                          return next;
                        });
                      }}
                    >
                      <span>
                        <span className="block text-sm font-semibold text-slate-900">
                          A wish from {wish.sender.displayName}
                        </span>
                        <span className="mt-1 block text-xs text-[color:var(--text-muted)]">
                          Click to reveal
                        </span>
                      </span>
                      <span className="status-pill-brand">Sealed</span>
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <SectionCard
        title="Upcoming celebrations"
        description="Plan wishes ahead of time. Wish actions open only on the celebration date."
      >
        {birthdays.upcoming.length === 0 && birthdays.anniversariesUpcoming.length === 0 ? (
          <div className="surface-muted px-5 py-10 text-sm text-[color:var(--text-muted)]">
            No upcoming birthdays in this window.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {birthdays.upcoming.map((birthday) => (
              <article key={birthday.employeeId} className="surface-muted border border-[color:var(--border)] p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <EmployeeAvatar
                      displayName={birthday.displayName}
                      profilePhotoUrl={birthday.profilePhotoUrl}
                      className="h-10 w-10 text-xs"
                    />
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold text-slate-900">
                        {birthday.displayName}
                      </h3>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        Birthday
                        {[birthday.department?.name, birthday.office].filter(Boolean).length > 0
                          ? ` - ${[birthday.department?.name, birthday.office].filter(Boolean).join(' / ')}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-[color:var(--brand)]">
                    {birthday.birthdayLabel}
                  </span>
                </div>
              </article>
            ))}
            {birthdays.anniversariesUpcoming.map((anniversary) => (
              <article key={`anniversary-${anniversary.employeeId}`} className="surface-muted border border-[color:var(--border)] p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <EmployeeAvatar
                      displayName={anniversary.displayName}
                      profilePhotoUrl={anniversary.profilePhotoUrl}
                      className="h-10 w-10 text-xs"
                    />
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold text-slate-900">
                        {anniversary.displayName}
                      </h3>
                      <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                        {anniversary.yearsCompleted
                          ? `${String(anniversary.yearsCompleted)} year${anniversary.yearsCompleted === 1 ? '' : 's'} anniversary`
                          : 'Work anniversary'}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-[color:var(--brand)]">
                    {anniversary.birthdayLabel}
                  </span>
                </div>
              </article>
            ))}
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
