import type {
  PerformanceReviewColumnDataType,
  PerformanceReviewColumnFilledBy,
  PerformanceReviewColumnType,
  PerformanceReviewComputedScope,
  PerformanceReviewOwner
} from '@prisma/client';
import { prisma } from '@/shared/db/prisma';

type PerformanceReviewDefinitionRecord = {
  id: string;
  tenantId: string;
  name: string;
  ownedBy: PerformanceReviewOwner;
  createdAt: Date;
  updatedAt: Date;
};

type PerformanceReviewColumnRecord = {
  id: string;
  tenantId: string;
  performanceReviewDefinitionId: string;
  columnName: string;
  dataType: PerformanceReviewColumnDataType;
  filledBy: PerformanceReviewColumnFilledBy;
  columnType: PerformanceReviewColumnType;
  displayOrder: number;
  ratingMin: number | null;
  ratingMax: number | null;
  computedOperation: string | null;
  computedScope: PerformanceReviewComputedScope | null;
  createdAt: Date;
  updatedAt: Date;
  computedSources: Array<{
    id: string;
    sourceColumnId: string;
    sortOrder: number;
    sourceColumn: {
      id: string;
      columnName: string;
    };
  }>;
};

const performanceReviewColumnInclude = {
  computedSources: {
    orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }],
    select: {
      id: true,
      sourceColumnId: true,
      sortOrder: true,
      sourceColumn: {
        select: {
          id: true,
          columnName: true
        }
      }
    }
  }
};

const listPerformanceReviewDefinitions = async (tenantId: string) =>
  prisma.performanceReviewDefinition.findMany({
    where: {
      tenantId
    },
    orderBy: [{ name: 'asc' }]
  });

const findPerformanceReviewDefinitionById = async (
  tenantId: string,
  performanceReviewDefinitionId: string
) =>
  prisma.performanceReviewDefinition.findFirst({
    where: {
      tenantId,
      id: performanceReviewDefinitionId
    }
  });

const findPerformanceReviewDefinitionByName = async (
  tenantId: string,
  name: string,
  excludePerformanceReviewDefinitionId?: string
) =>
  prisma.performanceReviewDefinition.findFirst({
    where: {
      tenantId,
      ...(excludePerformanceReviewDefinitionId
        ? { id: { not: excludePerformanceReviewDefinitionId } }
        : {}),
      name: {
        equals: name,
        mode: 'insensitive'
      }
    }
  });

const createPerformanceReviewDefinition = async (input: {
  tenantId: string;
  name: string;
  ownedBy: PerformanceReviewOwner;
}) =>
  prisma.performanceReviewDefinition.create({
    data: {
      tenantId: input.tenantId,
      name: input.name,
      ownedBy: input.ownedBy
    }
  });

const updatePerformanceReviewDefinition = async (
  performanceReviewDefinitionId: string,
  data: {
    name: string;
    ownedBy: PerformanceReviewOwner;
  }
) =>
  prisma.performanceReviewDefinition.update({
    where: {
      id: performanceReviewDefinitionId
    },
    data
  });

const listPerformanceReviewColumns = async (
  tenantId: string,
  performanceReviewDefinitionId: string
) =>
  prisma.performanceReviewDefinitionColumn.findMany({
    where: {
      tenantId,
      performanceReviewDefinitionId
    },
    orderBy: [{ displayOrder: 'asc' }, { columnName: 'asc' }],
    include: performanceReviewColumnInclude
  });

const findPerformanceReviewColumnById = async (
  tenantId: string,
  columnId: string
) =>
  prisma.performanceReviewDefinitionColumn.findFirst({
    where: {
      tenantId,
      id: columnId
    },
    include: performanceReviewColumnInclude
  });

const findPerformanceReviewColumnByName = async (input: {
  tenantId: string;
  performanceReviewDefinitionId: string;
  columnName: string;
  excludeColumnId?: string;
}) =>
  prisma.performanceReviewDefinitionColumn.findFirst({
    where: {
      tenantId: input.tenantId,
      performanceReviewDefinitionId: input.performanceReviewDefinitionId,
      ...(input.excludeColumnId ? { id: { not: input.excludeColumnId } } : {}),
      columnName: {
        equals: input.columnName,
        mode: 'insensitive'
      }
    }
  });

const findPerformanceReviewColumnByDisplayOrder = async (input: {
  tenantId: string;
  performanceReviewDefinitionId: string;
  displayOrder: number;
  excludeColumnId?: string;
}) =>
  prisma.performanceReviewDefinitionColumn.findFirst({
    where: {
      tenantId: input.tenantId,
      performanceReviewDefinitionId: input.performanceReviewDefinitionId,
      displayOrder: input.displayOrder,
      ...(input.excludeColumnId ? { id: { not: input.excludeColumnId } } : {})
    }
  });

const listPerformanceReviewColumnsByIds = async (input: {
  tenantId: string;
  performanceReviewDefinitionId: string;
  columnIds: string[];
}) =>
  prisma.performanceReviewDefinitionColumn.findMany({
    where: {
      tenantId: input.tenantId,
      performanceReviewDefinitionId: input.performanceReviewDefinitionId,
      id: {
        in: input.columnIds
      }
    },
    select: {
      id: true,
      dataType: true,
      columnType: true
    }
  });

const createPerformanceReviewColumn = async (input: {
  tenantId: string;
  performanceReviewDefinitionId: string;
  columnName: string;
  dataType: PerformanceReviewColumnDataType;
  filledBy: PerformanceReviewColumnFilledBy;
  columnType: PerformanceReviewColumnType;
  displayOrder: number;
  ratingMin: number | null;
  ratingMax: number | null;
  computedOperation: string | null;
  computedScope: PerformanceReviewComputedScope | null;
  computedSourceColumnIds: string[];
}) =>
  prisma.$transaction(async (transaction) => {
    const column = await transaction.performanceReviewDefinitionColumn.create({
      data: {
        tenantId: input.tenantId,
        performanceReviewDefinitionId: input.performanceReviewDefinitionId,
        columnName: input.columnName,
        dataType: input.dataType,
        filledBy: input.filledBy,
        columnType: input.columnType,
        displayOrder: input.displayOrder,
        ratingMin: input.ratingMin,
        ratingMax: input.ratingMax,
        computedOperation: input.computedOperation,
        computedScope: input.computedScope
      }
    });

    if (input.computedSourceColumnIds.length > 0) {
      await transaction.performanceReviewColumnSource.createMany({
        data: input.computedSourceColumnIds.map((sourceColumnId, index) => ({
          tenantId: input.tenantId,
          computedColumnId: column.id,
          sourceColumnId,
          sortOrder: index + 1
        }))
      });
    }

    return transaction.performanceReviewDefinitionColumn.findUniqueOrThrow({
      where: {
        id: column.id
      },
      include: performanceReviewColumnInclude
    });
  });

const updatePerformanceReviewColumn = async (
  columnId: string,
  input: {
    tenantId: string;
    performanceReviewDefinitionId: string;
    columnName: string;
    dataType: PerformanceReviewColumnDataType;
    filledBy: PerformanceReviewColumnFilledBy;
    columnType: PerformanceReviewColumnType;
    displayOrder: number;
    ratingMin: number | null;
    ratingMax: number | null;
    computedOperation: string | null;
    computedScope: PerformanceReviewComputedScope | null;
    computedSourceColumnIds: string[];
  }
) =>
  prisma.$transaction(async (transaction) => {
    await transaction.performanceReviewDefinitionColumn.update({
      where: {
        id: columnId
      },
      data: {
        performanceReviewDefinitionId: input.performanceReviewDefinitionId,
        columnName: input.columnName,
        dataType: input.dataType,
        filledBy: input.filledBy,
        columnType: input.columnType,
        displayOrder: input.displayOrder,
        ratingMin: input.ratingMin,
        ratingMax: input.ratingMax,
        computedOperation: input.computedOperation,
        computedScope: input.computedScope
      }
    });

    await transaction.performanceReviewColumnSource.deleteMany({
      where: {
        tenantId: input.tenantId,
        computedColumnId: columnId
      }
    });

    if (input.computedSourceColumnIds.length > 0) {
      await transaction.performanceReviewColumnSource.createMany({
        data: input.computedSourceColumnIds.map((sourceColumnId, index) => ({
          tenantId: input.tenantId,
          computedColumnId: columnId,
          sourceColumnId,
          sortOrder: index + 1
        }))
      });
    }

    return transaction.performanceReviewDefinitionColumn.findUniqueOrThrow({
      where: {
        id: columnId
      },
      include: performanceReviewColumnInclude
    });
  });

export const performanceSettingsRepository = {
  createPerformanceReviewColumn,
  createPerformanceReviewDefinition,
  findPerformanceReviewColumnByDisplayOrder,
  findPerformanceReviewColumnById,
  findPerformanceReviewColumnByName,
  findPerformanceReviewDefinitionById,
  findPerformanceReviewDefinitionByName,
  listPerformanceReviewColumns,
  listPerformanceReviewColumnsByIds,
  listPerformanceReviewDefinitions,
  updatePerformanceReviewColumn,
  updatePerformanceReviewDefinition
};

export type {
  PerformanceReviewColumnRecord,
  PerformanceReviewDefinitionRecord
};
