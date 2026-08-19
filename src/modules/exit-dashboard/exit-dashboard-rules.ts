import { ExitCaseStatus } from '@prisma/client';

export const isOpenExitCaseStatus = (status: ExitCaseStatus) =>
  status !== ExitCaseStatus.completed && status !== ExitCaseStatus.cancelled;
