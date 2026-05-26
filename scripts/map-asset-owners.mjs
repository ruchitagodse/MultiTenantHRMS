import fs from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';

const DEFAULT_OUTPUT_DIR = 'data';

const usage = `
Usage:
  node --env-file=.env scripts/map-asset-owners.mjs --tenant-id TENANT_ID [--output PATH]

Options:
  --tenant-id    Tenant id to analyze (required)
  --output       Output report path (default: data/asset-owner-mapping.<tenant>.json)
  --help         Show help
`;

const parseArgs = (argv) => {
  const parsed = {
    tenantId: null,
    outputPath: null
  };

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
    if (current === '--output') {
      parsed.outputPath = argv[index + 1] ?? '';
      index += 1;
      continue;
    }
  }

  return parsed;
};

const normalizeWhitespace = (value) =>
  String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const normalizeNullable = (value) => {
  const normalized = normalizeWhitespace(value);
  if (!normalized) {
    return null;
  }
  if (/^(na|n\/a|null|undefined|nil|inventory|-)$/i.test(normalized)) {
    return null;
  }
  return normalized;
};

const normalizeNameKey = (value) => {
  const normalized = normalizeNullable(value);
  if (!normalized) {
    return null;
  }
  return normalized.toLowerCase();
};

const buildEmployeeLookup = (employees) => {
  const exactMap = new Map();
  const tokenMap = new Map();

  for (const employee of employees) {
    const exactKey = normalizeNameKey(employee.displayName);
    if (exactKey) {
      const list = exactMap.get(exactKey) ?? [];
      list.push(employee);
      exactMap.set(exactKey, list);
    }

    const normalized = normalizeNameKey(employee.displayName);
    if (!normalized) {
      continue;
    }
    const tokens = new Set(normalized.split(' ').filter(Boolean));
    for (const token of tokens) {
      const list = tokenMap.get(token) ?? [];
      list.push(employee);
      tokenMap.set(token, list);
    }
  }

  return { exactMap, tokenMap };
};

const mapOwnerName = (name, lookup) => {
  const key = normalizeNameKey(name);
  if (!key) {
    return {
      status: 'empty',
      normalizedName: null,
      candidates: []
    };
  }

  const exactMatches = lookup.exactMap.get(key) ?? [];
  if (exactMatches.length === 1) {
    return {
      status: 'matched',
      normalizedName: key,
      candidates: exactMatches
    };
  }
  if (exactMatches.length > 1) {
    return {
      status: 'ambiguous',
      normalizedName: key,
      candidates: exactMatches
    };
  }

  const tokens = key.split(' ').filter(Boolean);
  const bucket = new Map();
  for (const token of tokens) {
    const byToken = lookup.tokenMap.get(token) ?? [];
    for (const candidate of byToken) {
      const current = bucket.get(candidate.id) ?? { employee: candidate, score: 0 };
      current.score += 1;
      bucket.set(candidate.id, current);
    }
  }

  const ranked = [...bucket.values()]
    .sort((a, b) => b.score - a.score)
    .filter((item) => item.score >= Math.max(1, Math.ceil(tokens.length / 2)));

  if (ranked.length === 1) {
    return {
      status: 'matched',
      normalizedName: key,
      candidates: [ranked[0].employee]
    };
  }

  if (ranked.length > 1) {
    return {
      status: 'ambiguous',
      normalizedName: key,
      candidates: ranked.map((item) => item.employee)
    };
  }

  return {
    status: 'not_found',
    normalizedName: key,
    candidates: []
  };
};

const args = parseArgs(process.argv.slice(2));
if (!args.tenantId) {
  console.error('Missing --tenant-id');
  console.error(usage.trim());
  process.exit(1);
}

const prisma = new PrismaClient();

try {
  const tenant = await prisma.tenant.findUnique({
    where: { id: args.tenantId },
    select: { id: true, name: true, slug: true, status: true }
  });

  if (!tenant) {
    throw new Error(`Tenant not found: ${args.tenantId}`);
  }

  const [employees, assets] = await Promise.all([
    prisma.employee.findMany({
      where: { tenantId: args.tenantId },
      select: {
        id: true,
        displayName: true,
        employeeCode: true,
        email: true,
        employmentStatus: true
      },
      orderBy: { displayName: 'asc' }
    }),
    prisma.asset.findMany({
      where: {
        tenantId: args.tenantId,
        archivedAt: null
      },
      select: {
        id: true,
        assetTag: true,
        assetCode: true,
        assetName: true,
        currentUserDisplayName: true,
        previousUserDisplayName: true,
        status: true
      },
      orderBy: { assetCode: 'asc' }
    })
  ]);

  const lookup = buildEmployeeLookup(employees);
  const rows = [];
  const summary = {
    assetsScanned: assets.length,
    employeesScanned: employees.length,
    currentUser: {
      matched: 0,
      ambiguous: 0,
      not_found: 0,
      empty: 0
    },
    previousUser: {
      matched: 0,
      ambiguous: 0,
      not_found: 0,
      empty: 0
    }
  };

  for (const asset of assets) {
    const current = mapOwnerName(asset.currentUserDisplayName, lookup);
    const previous = mapOwnerName(asset.previousUserDisplayName, lookup);
    summary.currentUser[current.status] += 1;
    summary.previousUser[previous.status] += 1;

    rows.push({
      asset: {
        id: asset.id,
        assetTag: asset.assetTag,
        assetCode: asset.assetCode,
        assetName: asset.assetName,
        status: asset.status
      },
      currentUser: {
        sourceName: normalizeNullable(asset.currentUserDisplayName),
        mappingStatus: current.status,
        candidates: current.candidates.map((candidate) => ({
          employeeId: candidate.id,
          displayName: candidate.displayName,
          employeeCode: candidate.employeeCode,
          email: candidate.email,
          employmentStatus: candidate.employmentStatus
        }))
      },
      previousUser: {
        sourceName: normalizeNullable(asset.previousUserDisplayName),
        mappingStatus: previous.status,
        candidates: previous.candidates.map((candidate) => ({
          employeeId: candidate.id,
          displayName: candidate.displayName,
          employeeCode: candidate.employeeCode,
          email: candidate.email,
          employmentStatus: candidate.employmentStatus
        }))
      }
    });
  }

  const outputPath =
    args.outputPath && args.outputPath.trim().length > 0
      ? path.resolve(args.outputPath)
      : path.resolve(
          DEFAULT_OUTPUT_DIR,
          `asset-owner-mapping.${tenant.slug || tenant.id}.json`
        );

  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(
    outputPath,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        tenant,
        summary,
        rows
      },
      null,
      2
    )
  );

  console.log(
    JSON.stringify(
      {
        outputPath,
        summary
      },
      null,
      2
    )
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Unknown mapping error');
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
