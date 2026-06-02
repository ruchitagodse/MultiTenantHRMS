'use client';

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { getTodayAttendance } from '@/modules/attendance';

export type EssAttendanceEntry = Awaited<ReturnType<typeof getTodayAttendance>>;

type EssAttendanceStatusContextValue = {
  attendance: EssAttendanceEntry;
  setAttendance: (attendance: EssAttendanceEntry) => void;
};

const EssAttendanceStatusContext = createContext<EssAttendanceStatusContextValue | null>(null);

type EssAttendanceStatusProviderProps = {
  initialAttendance: EssAttendanceEntry;
  children: ReactNode;
};

export function EssAttendanceStatusProvider({
  initialAttendance,
  children
}: EssAttendanceStatusProviderProps) {
  const [attendance, setAttendance] = useState(initialAttendance);

  useEffect(() => {
    setAttendance(initialAttendance);
  }, [initialAttendance]);

  const value = useMemo(
    () => ({
      attendance,
      setAttendance
    }),
    [attendance]
  );

  return (
    <EssAttendanceStatusContext.Provider value={value}>
      {children}
    </EssAttendanceStatusContext.Provider>
  );
}

export function useEssAttendanceStatus() {
  const context = useContext(EssAttendanceStatusContext);

  if (!context) {
    throw new Error('useEssAttendanceStatus must be used inside EssAttendanceStatusProvider');
  }

  return context;
}
