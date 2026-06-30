'use client';

import Link from 'next/link';
import { useEffect, useState, useTransition, type CSSProperties } from 'react';
import type { BirthdayRecord, BirthdaySummary } from '@/modules/birthdays';
import { EmployeeAvatar } from '@/components/shared/employee-photo-uploader';

type EssBirthdayCelebrationsProps = {
  birthdays: BirthdaySummary;
  currentEmployeeId: string;
};

const DEFAULT_WISHES = [
  'One thing I appreciate about you is the energy you bring to the team. Happy birthday!',
  'A favorite part of working with you is how dependable and thoughtful you are. Have a wonderful birthday!',
  'Wishing you a year filled with good health, calm days, and exciting wins. Happy birthday!'
];

const PETAL_COUNT = 34;
const CONFETTI_COUNT = 46;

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

export function EssBirthdayCelebrations({
  birthdays,
  currentEmployeeId
}: EssBirthdayCelebrationsProps) {
  const [today, setToday] = useState(birthdays.today);
  const [anniversariesToday, setAnniversariesToday] = useState(birthdays.anniversariesToday);
  const [selectedBirthday, setSelectedBirthday] = useState<BirthdayRecord | null>(null);
  const [message, setMessage] = useState(DEFAULT_WISHES[0]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingEmployeeId, setPendingEmployeeId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const currentEmployeeCelebration =
    birthdays.currentEmployeeBirthday ?? birthdays.currentEmployeeAnniversary;
  const currentCelebrationType = birthdays.currentEmployeeBirthday ? 'birthday' : 'work_anniversary';
  const currentReceivedWishes = [
    ...birthdays.receivedWishes,
    ...birthdays.receivedAnniversaryWishes
  ];
  const todayCelebrations = [...today, ...anniversariesToday];
  const takeoverStorageKey = currentEmployeeCelebration
    ? `celebration-takeover:${currentCelebrationType}:${currentEmployeeCelebration.employeeId}:${currentEmployeeCelebration.nextBirthdayDate}`
    : null;
  const [showTakeover, setShowTakeover] = useState(false);
  const visibleBirthdays =
    birthdays.settings.enabled && birthdays.settings.employeeVisibility !== 'hidden';

  useEffect(() => {
    if (!takeoverStorageKey) {
      setShowTakeover(false);
      return;
    }

    setShowTakeover(window.localStorage.getItem(takeoverStorageKey) !== 'dismissed');
  }, [takeoverStorageKey]);

  if (!visibleBirthdays) {
    return null;
  }

  if (todayCelebrations.length === 0 && !showTakeover) {
    return null;
  }

  const sendWish = () => {
    if (!selectedBirthday) {
      return;
    }

    startTransition(async () => {
      setPendingEmployeeId(selectedBirthday.employeeId);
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
        setSelectedBirthday(null);
        setFeedback(`Wish sent to ${selectedBirthday.displayName}.`);
      } catch (sendError) {
        setError(sendError instanceof Error ? sendError.message : 'Unable to send birthday wish');
      } finally {
        setPendingEmployeeId(null);
      }
    });
  };

  const dismissTakeover = () => {
    if (takeoverStorageKey) {
      window.localStorage.setItem(takeoverStorageKey, 'dismissed');
    }

    setShowTakeover(false);
  };

  return (
    <>
      {showTakeover && currentEmployeeCelebration ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="birthday-animation-layer" aria-hidden="true">
            {currentCelebrationType === 'birthday'
              ? Array.from({ length: PETAL_COUNT }).map((_, index) => (
                  <span
                    key={`petal-${String(index)}`}
                    className="birthday-petal"
                    style={{
                      '--petal-left': `${String((index * 17) % 100)}%`,
                      '--petal-delay': `${String((index % 12) * 0.32)}s`,
                      '--petal-duration': `${String(6 + (index % 7) * 0.45)}s`,
                      '--petal-drift': `${String((index % 2 === 0 ? 1 : -1) * (24 + (index % 5) * 9))}px`,
                      '--petal-size': `${String(10 + (index % 4) * 3)}px`,
                      '--petal-rotate': `${String((index * 29) % 180)}deg`
                    } as CSSProperties}
                  />
                ))
              : Array.from({ length: CONFETTI_COUNT }).map((_, index) => (
                  <span
                    key={`confetti-${String(index)}`}
                    className="anniversary-confetti"
                    style={{
                      '--confetti-left': `${String((index * 13) % 100)}%`,
                      '--confetti-delay': `${String((index % 16) * 0.18)}s`,
                      '--confetti-duration': `${String(4.8 + (index % 6) * 0.35)}s`,
                      '--confetti-drift': `${String((index % 2 === 0 ? 1 : -1) * (18 + (index % 6) * 7))}px`,
                      '--confetti-rotate': `${String((index * 41) % 240)}deg`,
                      '--confetti-color': ['#14b8a6', '#38bdf8', '#facc15', '#fb7185', '#8b5cf6'][index % 5]
                    } as CSSProperties}
                  />
                ))}
          </div>
          <div className={[
            'relative w-full max-w-3xl overflow-hidden rounded-[2rem] border shadow-2xl',
            currentCelebrationType === 'birthday'
              ? 'border-rose-100 bg-[#fffaf6]'
              : 'border-teal-100 bg-[#f6fffb]'
          ].join(' ')}>
            <div className={[
              'absolute -left-16 -top-16 h-44 w-44 rounded-full blur-3xl',
              currentCelebrationType === 'birthday' ? 'bg-rose-100/70' : 'bg-teal-100/80'
            ].join(' ')} />
            <div className={[
              'absolute -bottom-20 right-0 h-56 w-56 rounded-full blur-3xl',
              currentCelebrationType === 'birthday' ? 'bg-amber-100/80' : 'bg-sky-100/80'
            ].join(' ')} />
            <div className="relative p-5 md:p-7">
              <div className="rounded-[1.6rem] border border-white/80 bg-white/86 p-6 shadow-[0_24px_70px_rgba(148,63,50,0.18)] md:p-8">
                <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
                  {currentEmployeeCelebration.profilePhotoUrl ? (
                    <EmployeeAvatar
                      displayName={currentEmployeeCelebration.displayName}
                      profilePhotoUrl={currentEmployeeCelebration.profilePhotoUrl}
                      className={[
                        'h-24 w-24 border-4 border-white text-2xl shadow-xl',
                        currentCelebrationType === 'birthday'
                          ? 'ring-4 ring-rose-100'
                          : 'ring-4 ring-teal-100'
                      ].join(' ')}
                    />
                  ) : (
                    <span className={[
                      'rounded-full border px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.18em]',
                      currentCelebrationType === 'birthday'
                        ? 'border-rose-200 bg-rose-50 text-rose-700'
                        : 'border-teal-200 bg-teal-50 text-teal-700'
                    ].join(' ')}>
                      {currentCelebrationType === 'birthday' ? 'Birthday mode' : 'Milestone mode'}
                    </span>
                  )}
                  <h2 className="mt-5 text-4xl font-semibold tracking-tight text-slate-950 md:text-5xl">
                    {currentCelebrationType === 'birthday'
                      ? `Happy birthday, ${currentEmployeeCelebration.displayName}`
                      : `Congratulations on ${String(currentEmployeeCelebration.yearsCompleted ?? 1)} year${
                          currentEmployeeCelebration.yearsCompleted === 1 ? '' : 's'
                        }, ${currentEmployeeCelebration.displayName}`}
                  </h2>
                  <p className="mt-5 max-w-xl text-base leading-8 text-slate-700">
                    {currentCelebrationType === 'birthday'
                      ? 'The workspace is celebrating you today. Your teammates can leave wishes, and your private inbox will collect every note in one place.'
                      : 'Thank you for being part of the journey. Your teammates can share anniversary wishes, and every note will be saved in your celebration wall.'}
                  </p>
                  <div className="mt-7 grid w-full gap-3 sm:grid-cols-3">
                    <div className={[
                      'rounded-2xl border px-4 py-4',
                      currentCelebrationType === 'birthday'
                        ? 'border-rose-100 bg-rose-50/70'
                        : 'border-teal-100 bg-teal-50/80'
                    ].join(' ')}>
                      <p className={[
                        'text-3xl font-semibold',
                        currentCelebrationType === 'birthday' ? 'text-rose-700' : 'text-teal-700'
                      ].join(' ')}>
                        {String(currentReceivedWishes.length)}
                      </p>
                      <p className="mt-1 text-xs font-semibold uppercase tracking-[0.14em] text-slate-600">
                        wishes
                      </p>
                    </div>
                    <div className="rounded-2xl border border-amber-100 bg-amber-50/75 px-4 py-4">
                      <p className="text-sm font-semibold text-slate-900">
                        {currentCelebrationType === 'birthday' ? 'For your year' : 'Milestone'}
                      </p>
                      <p className="mt-2 text-xs leading-5 text-slate-600">
                        {currentCelebrationType === 'birthday'
                          ? 'calm days, good wins, and steady growth'
                          : `${String(currentEmployeeCelebration.yearsCompleted ?? 1)} year${
                              currentEmployeeCelebration.yearsCompleted === 1 ? '' : 's'
                            } completed`}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-teal-100 bg-teal-50/70 px-4 py-4">
                      <p className="text-sm font-semibold text-slate-900">From the team</p>
                      <p className="mt-2 text-xs leading-5 text-slate-600">
                        messages will appear in your wall
                      </p>
                    </div>
                  </div>
                  <div className="mt-7 flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
                    <Link href="/ess/celebrations" className="btn-primary justify-center no-underline">
                      See my celebration wall
                    </Link>
                    <button type="button" className="btn-secondary justify-center" onClick={dismissTakeover}>
                      Start my day
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <button
              type="button"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full border border-[color:var(--border)] bg-white text-slate-600"
              aria-label="Close birthday message"
              onClick={dismissTakeover}
            >
              x
            </button>
          </div>
        </div>
      ) : null}

      {todayCelebrations.length > 0 ? (
        <section className="surface-card overflow-hidden border border-rose-100 bg-[#fffaf6]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rose-100 px-4 py-3 md:px-5">
            <div>
              <p className="section-label text-[color:var(--brand)]">Celebrations</p>
            </div>
            <Link href="/ess/celebrations" className="btn-secondary px-4 py-2 text-xs no-underline">
              Open wall
            </Link>
          </div>

          <div className="space-y-2 px-4 py-3 md:px-5">
            {todayCelebrations.map((celebration) => {
              const isAnniversary = celebration.celebrationType === 'work_anniversary';
              const isCurrentEmployee = celebration.employeeId === currentEmployeeId;
              const celebrationLabel = isAnniversary ? 'work anniversary' : 'birthday';
              const messageText = isCurrentEmployee
                ? `Today is your ${celebrationLabel}.`
                : `Today is ${celebration.displayName}'s ${celebrationLabel}. Send your best wishes.`;
              const jobTitle = celebration.jobTitle ?? 'Not set';
              const departmentName = celebration.department?.name ?? 'Not set';

              return (
                <div
                  key={`${celebration.celebrationType ?? 'birthday'}-${celebration.employeeId}`}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-white bg-white/85 px-3 py-2 shadow-sm"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <EmployeeAvatar
                      displayName={celebration.displayName}
                      profilePhotoUrl={celebration.profilePhotoUrl}
                      className="h-11 w-11 text-sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium leading-6 text-slate-900">
                        {messageText}
                      </p>
                      <p className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-xs leading-5 text-[color:var(--text-muted)]">
                        <span>
                          <strong className="font-semibold text-slate-700">Job title:</strong>{' '}
                          {jobTitle}
                        </span>
                        <span>
                          <strong className="font-semibold text-slate-700">Department:</strong>{' '}
                          {departmentName}
                        </span>
                      </p>
                    </div>
                  </div>
                  {isCurrentEmployee ? null : !celebration.hasWished ? (
                    <button
                      type="button"
                      className="shrink-0 rounded-full border border-[color:var(--brand)] bg-[color:var(--brand)] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
                      disabled={pendingEmployeeId === celebration.employeeId}
                      onClick={() => {
                        setMessage(DEFAULT_WISHES[0]);
                        setSelectedBirthday(celebration);
                      }}
                    >
                      Wish
                    </button>
                  ) : (
                    <span className="status-pill-success shrink-0">Wished</span>
                  )}
                </div>
              );
            })}
          </div>
          {(feedback || error) ? (
            <div className="border-t border-rose-100 px-4 py-2 md:px-5">
              {feedback ? <p className="text-sm text-emerald-700">{feedback}</p> : null}
              {error ? <p className="text-sm text-rose-700">{error}</p> : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {selectedBirthday ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
          <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-950">
              Wish {selectedBirthday.displayName}
            </h3>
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
    </>
  );
}
