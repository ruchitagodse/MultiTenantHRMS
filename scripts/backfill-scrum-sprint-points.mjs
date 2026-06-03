import { PrismaClient } from '@prisma/client';

const usage = `
Recompute committed/completed story points for completed Scrum sprints.

Context:
  A prior bug in completeScrumSprint let refreshSprintPoints run AFTER incomplete stories were
  moved out of the sprint, collapsing committedPoints down to completedPoints. That makes
  velocity/predictability read ~100% for affected sprints. The code is now fixed going forward;
  this script repairs historical rows as far as the surviving data allows.

What it does:
  - Recomputes completedPoints from the sprint's current 'done' stories (always safe).
  - Ensures committedPoints >= completedPoints.
  - Flags sprints whose original committed total is NOT recoverable: those completed with
    incomplete stories that were moved out (sprintId cleared), since per-story points were never
    snapshotted. These are reported for manual correction.

Usage:
  node --env-file=.env scripts/backfill-scrum-sprint-points.mjs [--tenant-id TENANT_ID] [--apply]

Options:
  --tenant-id   Restrict to one tenant (default: all tenants)
  --apply       Persist changes. Without it the script runs as a dry-run report.
  --help        Show this help
`;

const parseArgs = (argv) => {
  const parsed = { tenantId: null, apply: false };
  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    if (current === '--help' || current === '-h') {
      console.log(usage.trim());
      process.exit(0);
    }
    if (current === '--tenant-id') {
      parsed.tenantId = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--apply') {
      parsed.apply = true;
    }
  }
  return parsed;
};

const sumPoints = (stories) => stories.reduce((total, story) => total + (story.storyPoints ?? 0), 0);

const main = async () => {
  const { tenantId, apply } = parseArgs(process.argv.slice(2));
  const prisma = new PrismaClient();

  try {
    const sprints = await prisma.scrumSprint.findMany({
      where: {
        status: 'completed',
        ...(tenantId ? { tenantId } : {})
      },
      orderBy: [{ completedAt: 'asc' }]
    });

    let recomputed = 0;
    let unchanged = 0;
    const needsReview = [];

    for (const sprint of sprints) {
      const stories = await prisma.scrumStory.findMany({
        where: { tenantId: sprint.tenantId, sprintId: sprint.id },
        select: { storyPoints: true, status: true }
      });
      const completedPoints = sumPoints(stories.filter((story) => story.status === 'done'));

      // How many stories were carried out of this sprint at completion (if recorded)?
      const completionEvent = await prisma.scrumActivityEvent.findFirst({
        where: {
          tenantId: sprint.tenantId,
          projectId: sprint.projectId,
          entityType: 'sprint',
          entityId: sprint.id,
          eventType: 'scrum_sprint_completed'
        },
        orderBy: [{ createdAt: 'desc' }],
        select: { metadata: true }
      });
      const incompleteStories = Number(completionEvent?.metadata?.incompleteStories ?? 0) || 0;

      const nextCommitted = Math.max(sprint.committedPoints, completedPoints);
      const completedChanged = completedPoints !== sprint.completedPoints;
      const committedChanged = nextCommitted !== sprint.committedPoints;

      // Unrecoverable: the old bug already collapsed committed==completed AND we know stories were
      // carried out, so the true committed total is higher than anything we can reconstruct.
      const unrecoverable =
        incompleteStories > 0 && sprint.committedPoints <= completedPoints;

      if (unrecoverable) {
        needsReview.push({
          sprintId: sprint.id,
          tenantId: sprint.tenantId,
          projectId: sprint.projectId,
          name: sprint.name,
          storedCommitted: sprint.committedPoints,
          completedPoints,
          carriedOutStories: incompleteStories
        });
      }

      if (completedChanged || committedChanged) {
        recomputed += 1;
        console.log(
          `[${apply ? 'apply' : 'dry-run'}] ${sprint.name} (${sprint.id}) ` +
            `committed ${sprint.committedPoints}->${nextCommitted} ` +
            `completed ${sprint.completedPoints}->${completedPoints}` +
            (unrecoverable ? '  ⚠ committed not fully recoverable' : '')
        );
        if (apply) {
          await prisma.scrumSprint.update({
            where: { id: sprint.id },
            data: { committedPoints: nextCommitted, completedPoints }
          });
        }
      } else {
        unchanged += 1;
      }
    }

    console.log('\nSummary');
    console.log(`  completed sprints scanned : ${sprints.length}`);
    console.log(`  rows ${apply ? 'updated' : 'to update'}        : ${recomputed}`);
    console.log(`  rows unchanged            : ${unchanged}`);
    console.log(`  need manual review        : ${needsReview.length}`);
    if (needsReview.length) {
      console.log('\nManual review (original committed total not recoverable from surviving data):');
      for (const row of needsReview) {
        console.log(
          `  - ${row.name} (${row.sprintId}) tenant=${row.tenantId} ` +
            `stored committed=${row.storedCommitted} completed=${row.completedPoints} ` +
            `carriedOut=${row.carriedOutStories}`
        );
      }
    }
    if (!apply) {
      console.log('\nDry-run only. Re-run with --apply to persist changes.');
    }
  } finally {
    await prisma.$disconnect();
  }
};

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
