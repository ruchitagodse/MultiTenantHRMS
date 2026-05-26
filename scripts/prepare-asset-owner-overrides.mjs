import fs from 'node:fs/promises';
import path from 'node:path';

const usage = `
Usage:
  node scripts/prepare-asset-owner-overrides.mjs --mapping PATH [--template PATH] [--unresolved PATH]

Options:
  --mapping      Mapping report path (required)
  --template     Override template output path
  --unresolved   Unresolved review output path
  --help         Show help
`;

const parseArgs = (argv) => {
  const parsed = {
    mappingPath: '',
    templatePath: '',
    unresolvedPath: ''
  };

  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    if (current === '--help' || current === '-h') {
      console.log(usage.trim());
      process.exit(0);
    }
    if (current === '--mapping') {
      parsed.mappingPath = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--template') {
      parsed.templatePath = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
    if (current === '--unresolved') {
      parsed.unresolvedPath = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
  }

  return parsed;
};

const args = parseArgs(process.argv.slice(2));
if (!args.mappingPath) {
  console.error('Missing --mapping argument');
  console.error(usage.trim());
  process.exit(1);
}

const normalizeNameKey = (value) => (value || '').trim().toLowerCase();

try {
  const mappingPath = path.resolve(args.mappingPath);
  const mapping = JSON.parse(await fs.readFile(mappingPath, 'utf8'));
  const tenantKey = mapping?.tenant?.slug || mapping?.tenant?.id || 'tenant';

  const templatePath = args.templatePath
    ? path.resolve(args.templatePath)
    : path.resolve('data', `asset-owner-overrides.${tenantKey}.json`);
  const unresolvedPath = args.unresolvedPath
    ? path.resolve(args.unresolvedPath)
    : path.resolve('data', `asset-owner-unresolved.${tenantKey}.json`);

  const unresolvedRows = [];
  const unresolvedNamesMap = new Map();

  for (const row of mapping.rows ?? []) {
    const current = row.currentUser;
    if (!current || current.mappingStatus === 'matched' || current.mappingStatus === 'empty') {
      continue;
    }

    const sourceName = current.sourceName ?? '';
    const sourceKey = normalizeNameKey(sourceName);
    if (!sourceKey) {
      continue;
    }

    unresolvedRows.push({
      assetId: row.asset.id,
      assetTag: row.asset.assetTag,
      assetCode: row.asset.assetCode,
      assetName: row.asset.assetName,
      assetStatus: row.asset.status,
      sourceName,
      mappingStatus: current.mappingStatus,
      candidates: current.candidates
    });

    if (!unresolvedNamesMap.has(sourceKey)) {
      unresolvedNamesMap.set(sourceKey, {
        sourceName,
        reason: current.mappingStatus,
        suggestedCandidates: current.candidates
      });
    }
  }

  const overrideTemplate = {
    generatedAt: new Date().toISOString(),
    tenant: mapping.tenant ?? null,
    instructions:
      'Fill employeeId for each sourceName where allocation should be created. Keep empty to skip.',
    entries: [...unresolvedNamesMap.values()].map((entry) => ({
      sourceName: entry.sourceName,
      reason: entry.reason,
      suggestedCandidates: entry.suggestedCandidates,
      employeeId: '',
      notes: ''
    }))
  };

  const unresolvedReport = {
    generatedAt: new Date().toISOString(),
    tenant: mapping.tenant ?? null,
    summary: {
      unresolvedAssets: unresolvedRows.length,
      unresolvedDistinctNames: unresolvedNamesMap.size
    },
    rows: unresolvedRows
  };

  await fs.mkdir(path.dirname(templatePath), { recursive: true });
  await fs.mkdir(path.dirname(unresolvedPath), { recursive: true });

  await fs.writeFile(templatePath, JSON.stringify(overrideTemplate, null, 2));
  await fs.writeFile(unresolvedPath, JSON.stringify(unresolvedReport, null, 2));

  console.log(
    JSON.stringify(
      {
        templatePath,
        unresolvedPath,
        unresolvedAssets: unresolvedRows.length,
        unresolvedDistinctNames: unresolvedNamesMap.size
      },
      null,
      2
    )
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Unknown prepare-overrides error');
  process.exitCode = 1;
}
