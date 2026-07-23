import {
  Prisma,
  PerformanceReviewColumnDataType,
  PerformanceReviewColumnFilledBy,
  PerformanceReviewColumnType,
  PerformanceReviewComputedScope,
  PerformanceReviewFinalScoreAggregation,
  PerformanceReviewOwner,
  PerformanceReviewRoleCompletionStatus,
  PerformanceReviewTemplateCadence,
  PerformanceReviewTemplateStatus,
  PerformanceReviewWorkflowRole,
  PerformanceReviewWorkflowStageStatus,
  PerformanceReviewWorkflowStatus,
  Weekday
} from '@prisma/client';
import { prisma } from '@/shared/db/prisma';

type PerformanceReviewDefinitionRecord = {
  id: string;
  tenantId: string;
  name: string;
  ownedBy: PerformanceReviewOwner;
  finalScoreEnabled: boolean;
  finalScoreColumnId: string | null;
  finalScoreWeightColumnId: string | null;
  finalScoreAggregation: PerformanceReviewFinalScoreAggregation | null;
  createdAt: Date;
  updatedAt: Date;
  finalScoreColumn?: {
    id: string;
    columnName: string;
    dataType: PerformanceReviewColumnDataType;
    columnType: PerformanceReviewColumnType;
    filledBy: PerformanceReviewColumnFilledBy;
  } | null;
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

type PerformanceReviewTemplateRecord = {
  id: string;
  tenantId: string;
  performanceReviewDefinitionId: string;
  createdByMembershipId?: string | null;
  seriesId?: string | null;
  parentTemplateId?: string | null;
  autoRenew?: boolean | null;
  templateName: string;
  description: string | null;
  cycleName: string;
  cadence: PerformanceReviewTemplateCadence;
  periodStart: Date;
  periodEnd: Date;
  status: PerformanceReviewTemplateStatus;
  createdAt: Date;
  updatedAt: Date;
  performanceReviewDefinition: {
    id: string;
    name: string;
    ownedBy: PerformanceReviewOwner;
  };
  _count?: {
    employeePerformanceReviews: number;
  };
  assignments?: Array<{
    employeeId: string;
  }>;
  assignmentCount?: number;
  performanceReviewCount?: number;
};

type PerformancePeriodSettingsRecord = {
  tenantId: string;
  weekStartsOn: Weekday;
  fiscalYearStartMonth: number;
  defaultTimezone: string;
};

type DuePerformanceReviewTemplateRecord = PerformanceReviewTemplateRecord;

type PerformanceReviewTemplatePreparationRecord = {
  id: string;
  tenantId: string;
  templateName: string;
  description: string | null;
  cycleName: string;
  cadence: PerformanceReviewTemplateCadence;
  periodStart: Date;
  periodEnd: Date;
  status: PerformanceReviewTemplateStatus;
  performanceReviewDefinitionId: string;
  performanceReviewDefinition: {
    id: string;
    name: string;
    ownedBy: PerformanceReviewOwner;
    finalScoreEnabled: boolean;
    finalScoreColumnId: string | null;
    finalScoreWeightColumnId: string | null;
    finalScoreAggregation: PerformanceReviewFinalScoreAggregation | null;
    columns: PerformanceReviewColumnRecord[];
  };
  rows: Array<{
    id: string;
    rowOrder: number;
    cells: Array<{
      id: string;
      performanceReviewDefinitionColumnId: string;
      valueText: string | null;
      valueNumber: Prisma.Decimal | null;
      valueDate: Date | null;
      attachmentId: string | null;
    }>;
  }>;
};

type PerformanceReviewTemplateAssignmentRecord = {
  id: string;
  tenantId: string;
  performanceReviewTemplateId: string;
  employeeId: string;
  createdAt: Date;
  updatedAt: Date;
  employee: {
    id: string;
    displayName: string;
    employeeCode: string | null;
    email: string;
    designation: string | null;
    employmentStatus: string;
  };
};

type EmployeePerformanceReviewRecord = {
  id: string;
  tenantId: string;
  performanceReviewTemplateId: string;
  performanceReviewDefinitionId: string;
  performanceReviewTemplateAssignmentId: string;
  employeeId: string;
  employeeCompletion: PerformanceReviewRoleCompletionStatus;
  managerCompletion: PerformanceReviewRoleCompletionStatus;
  hrCompletion: PerformanceReviewRoleCompletionStatus;
  workflowStatus: PerformanceReviewWorkflowStatus;
  currentStageRole: PerformanceReviewWorkflowRole | null;
  finalScore: Prisma.Decimal | null;
  finalScoreBandId: string | null;
  finalScoreComputedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  employee: {
    id: string;
    displayName: string;
    employeeCode: string | null;
    email: string;
    designation: string | null;
    managerEmployeeId?: string | null;
    lineManagerName?: string | null;
    department?: {
      id: string;
      name: string;
      code: string | null;
    } | null;
  };
  performanceReviewDefinition: {
    id: string;
    columns: Array<{
      id: string;
      filledBy: PerformanceReviewColumnFilledBy;
      columnType: PerformanceReviewColumnType;
    }>;
  };
  cells: Array<{
    id: string;
    valueText: string | null;
    valueNumber: Prisma.Decimal | null;
    valueDate: Date | null;
    attachmentId: string | null;
    performanceReviewDefinitionColumn: {
      id: string;
      filledBy: PerformanceReviewColumnFilledBy;
      columnType: PerformanceReviewColumnType;
    };
  }>;
  finalScoreBand?: {
    id: string;
    label: string;
    color: string | null;
    lowerBound: Prisma.Decimal;
    upperBound: Prisma.Decimal;
    displayOrder: number;
  } | null;
  stages?: Array<{
    id: string;
    role: PerformanceReviewWorkflowRole;
    sequence: number;
    status: PerformanceReviewWorkflowStageStatus;
    submittedByMembershipId: string | null;
    submittedAt: Date | null;
  }>;
};

type EmployeePerformanceReviewDetailRecord = {
  id: string;
  tenantId: string;
  performanceReviewTemplateId: string;
  performanceReviewDefinitionId: string;
  performanceReviewTemplateAssignmentId: string;
  employeeId: string;
  employeeCompletion: PerformanceReviewRoleCompletionStatus;
  managerCompletion: PerformanceReviewRoleCompletionStatus;
  hrCompletion: PerformanceReviewRoleCompletionStatus;
  workflowStatus: PerformanceReviewWorkflowStatus;
  currentStageRole: PerformanceReviewWorkflowRole | null;
  finalScore: Prisma.Decimal | null;
  finalScoreBandId: string | null;
  finalScoreComputedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  employee: {
    id: string;
    displayName: string;
    employeeCode: string | null;
    email: string;
    designation: string | null;
  };
  performanceReviewTemplate: PerformanceReviewTemplatePreparationRecord;
  performanceReviewDefinition: EmployeePerformanceReviewRecord['performanceReviewDefinition'];
  cells: EmployeePerformanceReviewRecord['cells'];
  finalScoreBand?: EmployeePerformanceReviewRecord['finalScoreBand'];
  stages: NonNullable<EmployeePerformanceReviewRecord['stages']>;
  rows: Array<{
    id: string;
    rowOrder: number;
    performanceReviewTemplateRowId: string;
    cells: Array<{
      id: string;
      performanceReviewDefinitionColumnId: string;
      valueText: string | null;
      valueNumber: Prisma.Decimal | null;
      valueDate: Date | null;
      attachmentId: string | null;
    }>;
  }>;
};

type EmployeeSelfPerformanceReviewRecord = {
  id: string;
  tenantId: string;
  performanceReviewTemplateId: string;
  performanceReviewDefinitionId: string;
  performanceReviewTemplateAssignmentId: string;
  employeeId: string;
  employeeCompletion: PerformanceReviewRoleCompletionStatus;
  managerCompletion: PerformanceReviewRoleCompletionStatus;
  hrCompletion: PerformanceReviewRoleCompletionStatus;
  workflowStatus: PerformanceReviewWorkflowStatus;
  currentStageRole: PerformanceReviewWorkflowRole | null;
  finalScore: Prisma.Decimal | null;
  finalScoreBandId: string | null;
  finalScoreComputedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  employee: {
    id: string;
    displayName: string;
    employeeCode: string | null;
    email: string;
    designation: string | null;
    managerEmployeeId?: string | null;
    lineManagerName?: string | null;
    department?: {
      id: string;
      name: string;
      code: string | null;
    } | null;
  };
  performanceReviewTemplate: {
    id: string;
    seriesId: string | null;
    templateName: string;
    cycleName: string;
    periodStart: Date;
    periodEnd: Date;
    status: PerformanceReviewTemplateStatus;
    performanceReviewDefinition: {
      id: string;
      name: string;
      ownedBy: PerformanceReviewOwner;
    };
  };
  performanceReviewDefinition: EmployeePerformanceReviewRecord['performanceReviewDefinition'];
  cells: EmployeePerformanceReviewRecord['cells'];
  finalScoreBand?: EmployeePerformanceReviewRecord['finalScoreBand'];
};

type AssignableEmployeeRecord = {
  id: string;
  tenantId: string;
  displayName: string;
  employeeCode: string | null;
  email: string;
  designation: string | null;
  employmentStatus: string;
  managerEmployeeId?: string | null;
  lineManagerName?: string | null;
  department?: {
    id: string;
    name: string;
    code: string | null;
  } | null;
};

type PerformanceReviewScoreBandRecord = {
  id: string;
  tenantId: string;
  label: string;
  lowerBound: Prisma.Decimal;
  upperBound: Prisma.Decimal;
  displayOrder: number;
  color: string | null;
  createdAt: Date;
  updatedAt: Date;
};

const PERFORMANCE_REVIEW_WORKFLOW_ROLE_SEQUENCE = [
  PerformanceReviewWorkflowRole.employee,
  PerformanceReviewWorkflowRole.manager,
  PerformanceReviewWorkflowRole.hr
] as const;

const deriveParticipatingWorkflowRoles = (
  columns: Array<{
    filledBy: PerformanceReviewColumnFilledBy;
    columnType: PerformanceReviewColumnType;
  }>
) =>
  PERFORMANCE_REVIEW_WORKFLOW_ROLE_SEQUENCE.filter((role) =>
    columns.some(
      (column) =>
        column.columnType === PerformanceReviewColumnType.variable &&
        column.filledBy === role
    )
  );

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

const performanceReviewTemplateInclude = {
  performanceReviewDefinition: {
    select: {
      id: true,
      name: true,
      ownedBy: true,
      finalScoreEnabled: true,
      finalScoreColumnId: true,
      finalScoreWeightColumnId: true,
      finalScoreAggregation: true
    }
  },
  _count: {
    select: {
      employeePerformanceReviews: true
    }
  },
  assignments: {
    select: {
      employeeId: true
    }
  }
};

const performanceReviewTemplatePreparationInclude = {
  performanceReviewDefinition: {
    select: {
      id: true,
      name: true,
      ownedBy: true,
      finalScoreEnabled: true,
      finalScoreColumnId: true,
      finalScoreWeightColumnId: true,
      finalScoreAggregation: true,
      columns: {
        orderBy: [{ displayOrder: 'asc' as const }, { createdAt: 'asc' as const }],
        include: performanceReviewColumnInclude
      }
    }
  },
  rows: {
    orderBy: [{ rowOrder: 'asc' as const }],
    select: {
      id: true,
      rowOrder: true,
      cells: {
        select: {
          id: true,
          performanceReviewDefinitionColumnId: true,
          valueText: true,
          valueNumber: true,
          valueDate: true,
          attachmentId: true
        }
      }
    }
  }
};

const employeePerformanceReviewListInclude = {
  employee: {
    select: {
      id: true,
      displayName: true,
      employeeCode: true,
      email: true,
      designation: true
    }
  },
  performanceReviewDefinition: {
    select: {
      id: true,
      columns: {
        select: {
          id: true,
          filledBy: true,
          columnType: true
        }
      }
    }
  },
  cells: {
    select: {
      id: true,
      valueText: true,
      valueNumber: true,
      valueDate: true,
      attachmentId: true,
      performanceReviewDefinitionColumn: {
        select: {
          id: true,
          filledBy: true,
          columnType: true
        }
      }
    }
  },
  finalScoreBand: {
    select: {
      id: true,
      label: true,
      color: true,
      lowerBound: true,
      upperBound: true,
      displayOrder: true
    }
  }
};

const employeeSelfPerformanceReviewListInclude = {
  employee: {
    select: {
      id: true,
      displayName: true,
      employeeCode: true,
      email: true,
      designation: true,
      managerEmployeeId: true,
      lineManagerName: true,
      department: {
        select: {
          id: true,
          name: true,
          code: true
        }
      }
    }
  },
  performanceReviewTemplate: {
    select: {
      id: true,
      seriesId: true,
      templateName: true,
      cycleName: true,
      periodStart: true,
      periodEnd: true,
      status: true,
      performanceReviewDefinition: {
        select: {
          id: true,
          name: true,
          ownedBy: true
        }
      }
    }
  },
  performanceReviewDefinition: {
    select: {
      id: true,
      columns: {
        select: {
          id: true,
          filledBy: true,
          columnType: true
        }
      }
    }
  },
  cells: {
    select: {
      id: true,
      valueText: true,
      valueNumber: true,
      valueDate: true,
      attachmentId: true,
      performanceReviewDefinitionColumn: {
        select: {
          id: true,
          filledBy: true,
          columnType: true
        }
      }
    }
  },
  finalScoreBand: {
    select: {
      id: true,
      label: true,
      color: true,
      lowerBound: true,
      upperBound: true,
      displayOrder: true
    }
  }
};

const employeePerformanceReviewDetailInclude = {
  employee: {
    select: {
      id: true,
      displayName: true,
      employeeCode: true,
      email: true,
      designation: true,
      managerEmployeeId: true
    }
  },
  performanceReviewTemplate: {
    include: performanceReviewTemplatePreparationInclude
  },
  performanceReviewDefinition: {
    select: {
      id: true,
      columns: {
        select: {
          id: true,
          filledBy: true,
          columnType: true
        }
      }
    }
  },
  finalScoreBand: {
    select: {
      id: true,
      label: true,
      color: true,
      lowerBound: true,
      upperBound: true,
      displayOrder: true
    }
  },
  stages: {
    orderBy: [{ sequence: 'asc' as const }],
    select: {
      id: true,
      role: true,
      sequence: true,
      status: true,
      submittedByMembershipId: true,
      submittedAt: true
    }
  },
  cells: {
    select: {
      id: true,
      valueText: true,
      valueNumber: true,
      valueDate: true,
      attachmentId: true,
      performanceReviewDefinitionColumn: {
        select: {
          id: true,
          filledBy: true,
          columnType: true
        }
      }
    }
  },
  rows: {
    orderBy: [{ rowOrder: 'asc' as const }],
    select: {
      id: true,
      rowOrder: true,
      performanceReviewTemplateRowId: true,
      cells: {
        select: {
          id: true,
          performanceReviewDefinitionColumnId: true,
          valueText: true,
          valueNumber: true,
          valueDate: true,
          attachmentId: true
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
    include: {
      finalScoreColumn: {
        select: {
          id: true,
          columnName: true,
          dataType: true,
          columnType: true,
          filledBy: true
        }
      }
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
    },
    include: {
      finalScoreColumn: {
        select: {
          id: true,
          columnName: true,
          dataType: true,
          columnType: true,
          filledBy: true
        }
      }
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
  finalScoreEnabled?: boolean;
  finalScoreColumnId?: string | null;
  finalScoreWeightColumnId?: string | null;
  finalScoreAggregation?: PerformanceReviewFinalScoreAggregation | null;
}) =>
  prisma.performanceReviewDefinition.create({
    data: {
      tenantId: input.tenantId,
      name: input.name,
      ownedBy: input.ownedBy,
      finalScoreEnabled: input.finalScoreEnabled ?? false,
      finalScoreColumnId: input.finalScoreColumnId ?? null,
      finalScoreWeightColumnId: input.finalScoreWeightColumnId ?? null,
      finalScoreAggregation: input.finalScoreAggregation ?? null
    },
    include: {
      finalScoreColumn: {
        select: {
          id: true,
          columnName: true,
          dataType: true,
          columnType: true,
          filledBy: true
        }
      }
    }
  });

const listPerformanceReviewDefinitionsByOwner = async (
  tenantId: string,
  ownedBy: PerformanceReviewOwner
) =>
  prisma.performanceReviewDefinition.findMany({
    where: {
      tenantId,
      ownedBy
    },
    include: {
      finalScoreColumn: {
        select: {
          id: true,
          columnName: true,
          dataType: true,
          columnType: true,
          filledBy: true
        }
      }
    },
    orderBy: [{ name: 'asc' }]
  });

const listManagerVisiblePerformanceReviewDefinitions = async (input: {
  tenantId: string;
  managerEmployeeId: string;
}) =>
  prisma.performanceReviewDefinition.findMany({
    where: {
      tenantId: input.tenantId,
      OR: [
        {
          ownedBy: PerformanceReviewOwner.manager
        },
        {
          ownedBy: PerformanceReviewOwner.hr,
          templates: {
            some: {
              assignments: {
                some: {
                  employee: {
                    managerEmployeeId: input.managerEmployeeId
                  }
                }
              }
            }
          }
        }
      ]
    },
    include: {
      finalScoreColumn: {
        select: {
          id: true,
          columnName: true,
          dataType: true,
          columnType: true,
          filledBy: true
        }
      }
    },
    orderBy: [{ name: 'asc' }]
  });

const updatePerformanceReviewDefinition = async (
  performanceReviewDefinitionId: string,
  data: {
    name: string;
    ownedBy: PerformanceReviewOwner;
    finalScoreEnabled?: boolean;
    finalScoreColumnId?: string | null;
    finalScoreWeightColumnId?: string | null;
    finalScoreAggregation?: PerformanceReviewFinalScoreAggregation | null;
  }
) =>
  prisma.performanceReviewDefinition.update({
    where: {
      id: performanceReviewDefinitionId
    },
    data,
    include: {
      finalScoreColumn: {
        select: {
          id: true,
          columnName: true,
          dataType: true,
          columnType: true,
          filledBy: true
        }
      }
    }
  });

const listPerformanceReviewScoreBands = async (tenantId: string) =>
  prisma.performanceReviewScoreBand.findMany({
    where: {
      tenantId
    },
    orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }]
  });

const replacePerformanceReviewScoreBands = async (input: {
  tenantId: string;
  bands: Array<{
    label: string;
    lowerBound: Prisma.Decimal | number;
    upperBound: Prisma.Decimal | number;
    displayOrder: number;
    color: string | null;
  }>;
}) =>
  prisma.$transaction(async (transaction) => {
    await transaction.performanceReviewScoreBand.deleteMany({
      where: {
        tenantId: input.tenantId
      }
    });

    if (input.bands.length > 0) {
      await transaction.performanceReviewScoreBand.createMany({
        data: input.bands.map((band) => ({
          tenantId: input.tenantId,
          label: band.label,
          lowerBound: band.lowerBound,
          upperBound: band.upperBound,
          displayOrder: band.displayOrder,
          color: band.color
        }))
      });
    }

    return transaction.performanceReviewScoreBand.findMany({
      where: {
        tenantId: input.tenantId
      },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }]
    });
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
      columnType: true,
      computedScope: true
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

const listPerformanceReviewTemplates = async (input: {
  tenantId: string;
  ownedBy?: PerformanceReviewOwner;
  creatorMembershipId?: string;
  managerEmployeeId?: string;
  performanceReviewDefinitionId?: string;
  templateName?: string;
  cycleName?: string;
  cadence?: PerformanceReviewTemplateCadence;
  periodStartFrom?: Date;
  periodEndTo?: Date;
}) =>
  prisma.performanceReviewTemplate.findMany({
    where: {
      tenantId: input.tenantId,
      ...(input.creatorMembershipId && input.managerEmployeeId
        ? {
            OR: [
              {
                performanceReviewDefinition: {
                  ownedBy: PerformanceReviewOwner.manager
                },
                OR: [
                  {
                    createdByMembershipId: input.creatorMembershipId
                  },
                  {
                    createdByMembershipId: null,
                    assignments: {
                      some: {
                        employee: {
                          managerEmployeeId: input.managerEmployeeId
                        }
                      }
                    }
                  }
                ]
              },
              {
                performanceReviewDefinition: {
                  ownedBy: PerformanceReviewOwner.hr
                },
                assignments: {
                  some: {
                    employee: {
                      managerEmployeeId: input.managerEmployeeId
                    }
                  }
                }
              }
            ]
          }
        : input.ownedBy
          ? {
              performanceReviewDefinition: {
                ownedBy: input.ownedBy
              }
            }
          : {}),
      ...(input.performanceReviewDefinitionId
        ? {
            performanceReviewDefinitionId: input.performanceReviewDefinitionId
          }
        : {}),
      ...(input.templateName
        ? {
            templateName: {
              contains: input.templateName,
              mode: 'insensitive'
            }
          }
        : {}),
      ...(input.cycleName
        ? {
            cycleName: {
              contains: input.cycleName,
              mode: 'insensitive'
            }
          }
        : {}),
      ...(input.cadence ? { cadence: input.cadence } : {}),
      ...(input.periodStartFrom ? { periodEnd: { gte: input.periodStartFrom } } : {}),
      ...(input.periodEndTo ? { periodStart: { lte: input.periodEndTo } } : {})
    },
    orderBy: [{ periodStart: 'desc' }, { createdAt: 'desc' }],
    include: performanceReviewTemplateInclude
  });

const listTenantIdsWithDuePerformanceReviewTemplates = async () => {
  const rows = await prisma.performanceReviewTemplate.findMany({
    where: {
      status: PerformanceReviewTemplateStatus.active
    },
    select: {
      tenantId: true
    },
    distinct: ['tenantId']
  });

  return rows.map((row) => row.tenantId);
};

const listDuePerformanceReviewTemplatesForTenant = async (input: {
  tenantId: string;
  limit?: number;
}) =>
  prisma.performanceReviewTemplate.findMany({
    where: {
      tenantId: input.tenantId,
      status: PerformanceReviewTemplateStatus.active
    },
    orderBy: [{ periodEnd: 'asc' }, { createdAt: 'asc' }],
    ...(input.limit ? { take: input.limit } : {}),
    include: performanceReviewTemplateInclude
  });

const getPerformancePeriodSettings = async (
  tenantId: string
): Promise<PerformancePeriodSettingsRecord> => {
  const settings = await prisma.tenantSettings.findUnique({
    where: {
      tenantId
    },
    select: {
      tenantId: true,
      performanceWeekStartsOn: true,
      performanceFiscalYearStartMonth: true,
      defaultTimezone: true
    }
  });

  return {
    tenantId,
    weekStartsOn: settings?.performanceWeekStartsOn ?? Weekday.monday,
    fiscalYearStartMonth: settings?.performanceFiscalYearStartMonth ?? 4,
    defaultTimezone: settings?.defaultTimezone ?? 'Asia/Calcutta'
  };
};

const upsertPerformancePeriodSettings = async (input: {
  tenantId: string;
  weekStartsOn: Weekday;
  fiscalYearStartMonth: number;
}): Promise<PerformancePeriodSettingsRecord> => {
  const settings = await prisma.tenantSettings.upsert({
    where: {
      tenantId: input.tenantId
    },
    update: {
      performanceWeekStartsOn: input.weekStartsOn,
      performanceFiscalYearStartMonth: input.fiscalYearStartMonth
    },
    create: {
      tenantId: input.tenantId,
      performanceWeekStartsOn: input.weekStartsOn,
      performanceFiscalYearStartMonth: input.fiscalYearStartMonth
    },
    select: {
      tenantId: true,
      performanceWeekStartsOn: true,
      performanceFiscalYearStartMonth: true,
      defaultTimezone: true
    }
  });

  return {
    tenantId: settings.tenantId,
    weekStartsOn: settings.performanceWeekStartsOn,
    fiscalYearStartMonth: settings.performanceFiscalYearStartMonth,
    defaultTimezone: settings.defaultTimezone
  };
};

const createPerformanceReviewTemplate = (input: {
  tenantId: string;
  performanceReviewDefinitionId: string;
  createdByMembershipId: string;
  seriesId: string;
  templateName: string;
  description: string | null;
  cycleName: string;
  cadence: PerformanceReviewTemplateCadence;
  periodStart: Date;
  periodEnd: Date;
  status: PerformanceReviewTemplateStatus;
  autoRenew?: boolean;
}) =>
  prisma.performanceReviewTemplate.create({
    data: {
      tenantId: input.tenantId,
      performanceReviewDefinitionId: input.performanceReviewDefinitionId,
      createdByMembershipId: input.createdByMembershipId,
      seriesId: input.seriesId,
      templateName: input.templateName,
      description: input.description,
      cycleName: input.cycleName,
      cadence: input.cadence,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      status: input.status,
      autoRenew: input.autoRenew ?? true
    },
    include: performanceReviewTemplateInclude
  });

const managerHasTemplateVisibility = async (input: {
  tenantId: string;
  performanceReviewTemplateId: string;
  creatorMembershipId: string;
  managerEmployeeId: string;
}) =>
  prisma.performanceReviewTemplate.findFirst({
    where: {
      tenantId: input.tenantId,
      id: input.performanceReviewTemplateId,
      OR: [
        {
          performanceReviewDefinition: {
            ownedBy: PerformanceReviewOwner.manager
          },
          OR: [
            {
              createdByMembershipId: input.creatorMembershipId
            },
            {
              createdByMembershipId: null,
              assignments: {
                some: {
                  employee: {
                    managerEmployeeId: input.managerEmployeeId
                  }
                }
              }
            }
          ]
        },
        {
          performanceReviewDefinition: {
            ownedBy: PerformanceReviewOwner.hr
          },
          assignments: {
            some: {
              employee: {
                managerEmployeeId: input.managerEmployeeId
              }
            }
          }
        }
      ]
    },
    select: {
      id: true
    }
  });

const findPerformanceReviewTemplateById = async (
  tenantId: string,
  performanceReviewTemplateId: string
) =>
  prisma.performanceReviewTemplate.findFirst({
    where: {
      tenantId,
      id: performanceReviewTemplateId
    },
    include: performanceReviewTemplateInclude
  });

const findPerformanceReviewTemplatePreparationById = async (
  tenantId: string,
  performanceReviewTemplateId: string
) =>
  prisma.performanceReviewTemplate.findFirst({
    where: {
      tenantId,
      id: performanceReviewTemplateId
    },
    include: performanceReviewTemplatePreparationInclude
  });

const listAssignableEmployees = async (input: {
  tenantId: string;
  search?: string;
  excludeEmployeeIds?: string[];
  managerEmployeeId?: string;
}) =>
  prisma.employee.findMany({
    where: {
      tenantId: input.tenantId,
      employmentStatus: 'active',
      ...(input.managerEmployeeId
        ? {
            managerEmployeeId: input.managerEmployeeId
          }
        : {}),
      ...(input.excludeEmployeeIds?.length
        ? {
            id: {
              notIn: input.excludeEmployeeIds
            }
          }
        : {}),
      ...(input.search
        ? {
            OR: [
              { displayName: { contains: input.search, mode: 'insensitive' } },
              { employeeCode: { contains: input.search, mode: 'insensitive' } },
              { email: { contains: input.search, mode: 'insensitive' } }
            ]
          }
        : {})
    },
    select: {
      id: true,
      tenantId: true,
      displayName: true,
      employeeCode: true,
      email: true,
      designation: true,
      employmentStatus: true,
      managerEmployeeId: true,
      lineManagerName: true,
      department: {
        select: {
          id: true,
          name: true,
          code: true
        }
      }
    },
    orderBy: [{ displayName: 'asc' }],
    take: 25
  });

const listEmployeesByIds = async (input: { tenantId: string; employeeIds: string[] }) =>
  prisma.employee.findMany({
    where: {
      tenantId: input.tenantId,
      id: {
        in: input.employeeIds
      }
    },
    select: {
      id: true,
      tenantId: true,
      displayName: true,
      employeeCode: true,
      email: true,
      designation: true,
      employmentStatus: true,
      managerEmployeeId: true,
      lineManagerName: true,
      department: {
        select: {
          id: true,
          name: true,
          code: true
        }
      }
    }
  });

const findEmployeeByMembershipId = async (tenantId: string, membershipId: string) =>
  prisma.employee.findFirst({
    where: {
      tenantId,
      membershipId
    },
    select: {
      id: true,
      tenantId: true,
      displayName: true,
      employeeCode: true,
      email: true,
      designation: true,
      employmentStatus: true,
      managerEmployeeId: true
    }
  });

const listPerformanceReviewTemplateAssignments = async (
  tenantId: string,
  performanceReviewTemplateId: string
) =>
  prisma.performanceReviewTemplateAssignment.findMany({
    where: {
      tenantId,
      performanceReviewTemplateId
    },
    include: {
      employee: {
        select: {
          id: true,
          displayName: true,
          employeeCode: true,
          email: true,
          designation: true,
          employmentStatus: true
        }
      }
    },
    orderBy: [{ createdAt: 'desc' }, { employee: { displayName: 'asc' } }]
  });

const createPerformanceReviewTemplateAssignments = async (input: {
  tenantId: string;
  performanceReviewTemplateId: string;
  employeeIds: string[];
}) =>
  prisma.performanceReviewTemplateAssignment.createMany({
    data: input.employeeIds.map((employeeId) => ({
      tenantId: input.tenantId,
      performanceReviewTemplateId: input.performanceReviewTemplateId,
      employeeId
    }))
  });

const deletePerformanceReviewTemplateAssignment = async (
  tenantId: string,
  performanceReviewTemplateId: string,
  employeeId: string
) =>
  prisma.performanceReviewTemplateAssignment.deleteMany({
    where: {
      tenantId,
      performanceReviewTemplateId,
      employeeId
    }
  });

const listAssignedPerformanceReviewTemplateIdsForEmployee = async (
  tenantId: string,
  employeeId: string
) =>
  prisma.performanceReviewTemplateAssignment.findMany({
    where: {
      tenantId,
      employeeId
    },
    select: {
      performanceReviewTemplateId: true
    }
  });

const ensureEmployeePerformanceReviewsForTemplate = async (
  tenantId: string,
  performanceReviewTemplateId: string
) =>
  prisma.$transaction(async (transaction) => {
    const template = await transaction.performanceReviewTemplate.findFirst({
      where: {
        tenantId,
        id: performanceReviewTemplateId
      },
      select: {
        id: true,
        performanceReviewDefinitionId: true,
        performanceReviewDefinition: {
          select: {
            columns: {
              select: {
                filledBy: true,
                columnType: true
              }
            }
          }
        },
        assignments: {
          select: {
            id: true,
            employeeId: true
          }
        },
        rows: {
          select: {
            id: true,
            rowOrder: true
          },
          orderBy: [{ rowOrder: 'asc' }]
        }
      }
    });

    if (!template) {
      return;
    }

    const existingReviews = await transaction.employeePerformanceReview.findMany({
      where: {
        tenantId,
        performanceReviewTemplateId
      },
      select: {
        id: true,
        performanceReviewTemplateAssignmentId: true
      }
    });

    const existingAssignmentIdSet = new Set(
      existingReviews.map((review) => review.performanceReviewTemplateAssignmentId)
    );
    const missingAssignments = template.assignments.filter(
      (assignment) => !existingAssignmentIdSet.has(assignment.id)
    );

    if (missingAssignments.length > 0) {
      const participatingRoles = deriveParticipatingWorkflowRoles(
        template.performanceReviewDefinition.columns
      );
      const firstStageRole =
        participatingRoles.length > 0 ? participatingRoles[0] : null;
      const initialWorkflowStatus =
        participatingRoles.length > 0
          ? PerformanceReviewWorkflowStatus.in_progress
          : PerformanceReviewWorkflowStatus.finalized;
      const createdReviews: Array<{ id: string }> = [];

      for (const assignment of missingAssignments) {
        const createdReview = await transaction.employeePerformanceReview.create({
          data: {
            tenantId,
            performanceReviewTemplateId,
            performanceReviewDefinitionId: template.performanceReviewDefinitionId,
            performanceReviewTemplateAssignmentId: assignment.id,
            employeeId: assignment.employeeId,
            workflowStatus: initialWorkflowStatus,
            currentStageRole: firstStageRole
          },
          select: {
            id: true
          }
        });

        createdReviews.push(createdReview);

        if (participatingRoles.length > 0) {
          await transaction.employeePerformanceReviewStage.createMany({
            data: participatingRoles.map((role, index) => ({
              tenantId,
              employeePerformanceReviewId: createdReview.id,
              role,
              sequence: index + 1
            }))
          });
        }
      }

      if (template.rows.length > 0 && createdReviews.length > 0) {
        await transaction.employeePerformanceReviewRow.createMany({
          data: createdReviews.flatMap((review) =>
            template.rows.map((row) => ({
              tenantId,
              employeePerformanceReviewId: review.id,
              performanceReviewTemplateRowId: row.id,
              rowOrder: row.rowOrder
            }))
          )
        });
      }
    }
  });

const listEmployeePerformanceReviews = async (input: {
  tenantId: string;
  performanceReviewTemplateId: string;
  managerEmployeeId?: string;
  employeeName?: string;
  createdFrom?: Date;
  createdTo?: Date;
}) =>
  prisma.employeePerformanceReview.findMany({
    where: {
      tenantId: input.tenantId,
      performanceReviewTemplateId: input.performanceReviewTemplateId,
      ...(input.employeeName || input.managerEmployeeId
        ? {
            employee: {
              ...(input.employeeName
                ? {
                    displayName: {
                      contains: input.employeeName,
                      mode: 'insensitive'
                    }
                  }
                : {}),
              ...(input.managerEmployeeId
                ? {
                    managerEmployeeId: input.managerEmployeeId
                  }
                : {})
            }
          }
        : {}),
      ...(input.createdFrom || input.createdTo
        ? {
            createdAt: {
              ...(input.createdFrom ? { gte: input.createdFrom } : {}),
              ...(input.createdTo ? { lte: input.createdTo } : {})
            }
          }
        : {})
    },
    include: employeePerformanceReviewListInclude,
    orderBy: [{ employee: { displayName: 'asc' } }, { createdAt: 'asc' }]
  });

const listEmployeeSelfPerformanceReviews = async (input: {
  tenantId: string;
  employeeId: string;
  seriesId?: string;
  performanceReviewName?: string;
  templateName?: string;
  cycleName?: string;
  periodStartFrom?: Date;
  periodEndTo?: Date;
}) =>
  prisma.employeePerformanceReview.findMany({
    where: {
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      ...(input.seriesId
        ? {
            OR: [
              {
                performanceReviewTemplate: {
                  seriesId: input.seriesId
                }
              },
              {
                performanceReviewTemplate: {
                  id: input.seriesId
                }
              }
            ]
          }
        : {}),
      ...(input.performanceReviewName
        ? {
            performanceReviewTemplate: {
              performanceReviewDefinition: {
                name: {
                  contains: input.performanceReviewName,
                  mode: 'insensitive'
                }
              }
            }
          }
        : {}),
      ...(input.templateName
        ? {
            performanceReviewTemplate: {
              templateName: {
                contains: input.templateName,
                mode: 'insensitive'
              }
            }
          }
        : {}),
      ...(input.cycleName
        ? {
            performanceReviewTemplate: {
              cycleName: {
                contains: input.cycleName,
                mode: 'insensitive'
              }
            }
          }
        : {}),
      ...(input.periodStartFrom
        ? {
            performanceReviewTemplate: {
              periodEnd: {
                gte: input.periodStartFrom
              }
            }
          }
        : {}),
      ...(input.periodEndTo
        ? {
            performanceReviewTemplate: {
              periodStart: {
                lte: input.periodEndTo
              }
            }
          }
        : {})
    },
    include: employeeSelfPerformanceReviewListInclude,
    orderBy: [
      { performanceReviewTemplate: { periodStart: 'desc' } },
      { createdAt: 'desc' }
    ]
  });

const listEmployeePerformanceReviewsForEmployees = async (input: {
  tenantId: string;
  employeeIds: string[];
  seriesId?: string;
  performanceReviewName?: string;
  templateName?: string;
  cycleName?: string;
  periodStartFrom?: Date;
  periodEndTo?: Date;
}) =>
  prisma.employeePerformanceReview.findMany({
    where: {
      tenantId: input.tenantId,
      employeeId: {
        in: input.employeeIds
      },
      ...(input.seriesId
        ? {
            OR: [
              {
                performanceReviewTemplate: {
                  seriesId: input.seriesId
                }
              },
              {
                performanceReviewTemplate: {
                  id: input.seriesId
                }
              }
            ]
          }
        : {}),
      ...(input.performanceReviewName
        ? {
            performanceReviewTemplate: {
              performanceReviewDefinition: {
                name: {
                  contains: input.performanceReviewName,
                  mode: 'insensitive'
                }
              }
            }
          }
        : {}),
      ...(input.templateName
        ? {
            performanceReviewTemplate: {
              templateName: {
                contains: input.templateName,
                mode: 'insensitive'
              }
            }
          }
        : {}),
      ...(input.cycleName
        ? {
            performanceReviewTemplate: {
              cycleName: {
                contains: input.cycleName,
                mode: 'insensitive'
              }
            }
          }
        : {}),
      ...(input.periodStartFrom
        ? {
            performanceReviewTemplate: {
              periodEnd: {
                gte: input.periodStartFrom
              }
            }
          }
        : {}),
      ...(input.periodEndTo
        ? {
            performanceReviewTemplate: {
              periodStart: {
                lte: input.periodEndTo
              }
            }
          }
        : {})
    },
    include: employeeSelfPerformanceReviewListInclude,
    orderBy: [
      { performanceReviewTemplate: { periodStart: 'desc' } },
      { createdAt: 'desc' }
    ]
  });

const listTenantEmployeePerformanceReviews = async (input: {
  tenantId: string;
  seriesId?: string;
  performanceReviewName?: string;
}) =>
  prisma.employeePerformanceReview.findMany({
    where: {
      tenantId: input.tenantId,
      ...(input.seriesId
        ? {
            OR: [
              {
                performanceReviewTemplate: {
                  seriesId: input.seriesId
                }
              },
              {
                performanceReviewTemplate: {
                  id: input.seriesId
                }
              }
            ]
          }
        : {}),
      ...(input.performanceReviewName
        ? {
            performanceReviewTemplate: {
              performanceReviewDefinition: {
                name: {
                  contains: input.performanceReviewName,
                  mode: 'insensitive'
                }
              }
            }
          }
        : {})
    },
    include: employeeSelfPerformanceReviewListInclude,
    orderBy: [
      { performanceReviewTemplate: { periodStart: 'desc' } },
      { createdAt: 'desc' }
    ]
  });

const findEmployeePerformanceReviewById = async (
  tenantId: string,
  employeePerformanceReviewId: string
) =>
  prisma.employeePerformanceReview.findFirst({
    where: {
      tenantId,
      id: employeePerformanceReviewId
    },
    include: employeePerformanceReviewDetailInclude
  });

const findEmployeePerformanceReviewByIdForEmployee = async (
  tenantId: string,
  employeeId: string,
  employeePerformanceReviewId: string
) =>
  prisma.employeePerformanceReview.findFirst({
    where: {
      tenantId,
      employeeId,
      id: employeePerformanceReviewId
    },
    include: employeePerformanceReviewDetailInclude
  });

const saveEmployeePerformanceReviewCells = async (input: {
  tenantId: string;
  employeePerformanceReviewId: string;
  expectedUpdatedAt: Date;
  employeeCompletion: PerformanceReviewRoleCompletionStatus;
  managerCompletion: PerformanceReviewRoleCompletionStatus;
  hrCompletion: PerformanceReviewRoleCompletionStatus;
  finalScore: Prisma.Decimal | null;
  finalScoreBandId: string | null;
  finalScoreComputedAt: Date | null;
  cells: Array<{
    employeePerformanceReviewRowId: string;
    performanceReviewDefinitionColumnId: string;
    valueText: string | null;
    valueNumber: Prisma.Decimal | null;
    valueDate: Date | null;
    attachmentId: string | null;
  }>;
}) =>
  prisma.$transaction(async (transaction) => {
    const updateResult = await transaction.employeePerformanceReview.updateMany({
      where: {
        tenantId: input.tenantId,
        id: input.employeePerformanceReviewId,
        updatedAt: input.expectedUpdatedAt
      },
      data: {
        employeeCompletion: input.employeeCompletion,
        managerCompletion: input.managerCompletion,
        hrCompletion: input.hrCompletion,
        finalScore: input.finalScore,
        finalScoreBandId: input.finalScoreBandId,
        finalScoreComputedAt: input.finalScoreComputedAt
      }
    });

    if (updateResult.count !== 1) {
      throw new Error('EMPLOYEE_PERFORMANCE_REVIEW_CONFLICT');
    }

    if (input.cells.length > 0) {
      for (const cell of input.cells) {
        await transaction.employeePerformanceReviewCell.upsert({
          where: {
            tenantId_employeePerformanceReviewRowId_performanceReviewDefinitionColumnId: {
              tenantId: input.tenantId,
              employeePerformanceReviewRowId: cell.employeePerformanceReviewRowId,
              performanceReviewDefinitionColumnId: cell.performanceReviewDefinitionColumnId
            }
          },
          update: {
            valueText: cell.valueText,
            valueNumber: cell.valueNumber,
            valueDate: cell.valueDate,
            attachmentId: cell.attachmentId
          },
          create: {
            tenantId: input.tenantId,
            employeePerformanceReviewId: input.employeePerformanceReviewId,
            employeePerformanceReviewRowId: cell.employeePerformanceReviewRowId,
            performanceReviewDefinitionColumnId: cell.performanceReviewDefinitionColumnId,
            valueText: cell.valueText,
            valueNumber: cell.valueNumber,
            valueDate: cell.valueDate,
            attachmentId: cell.attachmentId
          }
        });
      }
    }

    return transaction.employeePerformanceReview.findUniqueOrThrow({
      where: {
        id: input.employeePerformanceReviewId
      },
      include: employeePerformanceReviewDetailInclude
    });
  });

const submitEmployeePerformanceReviewStage = async (input: {
  tenantId: string;
  employeePerformanceReviewId: string;
  expectedUpdatedAt: Date;
  submittedStageRole: PerformanceReviewWorkflowRole;
  submittedByMembershipId: string | null;
  nextWorkflowStatus: PerformanceReviewWorkflowStatus;
  nextStageRole: PerformanceReviewWorkflowRole | null;
  finalScore?: Prisma.Decimal | null;
  finalScoreBandId?: string | null;
  finalScoreComputedAt?: Date | null;
}) =>
  prisma.$transaction(async (transaction) => {
    const updateResult = await transaction.employeePerformanceReview.updateMany({
      where: {
        tenantId: input.tenantId,
        id: input.employeePerformanceReviewId,
        updatedAt: input.expectedUpdatedAt
      },
      data: {
        workflowStatus: input.nextWorkflowStatus,
        currentStageRole: input.nextStageRole,
        ...(input.finalScore !== undefined ? { finalScore: input.finalScore } : {}),
        ...(input.finalScoreBandId !== undefined
          ? { finalScoreBandId: input.finalScoreBandId }
          : {}),
        ...(input.finalScoreComputedAt !== undefined
          ? { finalScoreComputedAt: input.finalScoreComputedAt }
          : {})
      }
    });

    if (updateResult.count !== 1) {
      throw new Error('EMPLOYEE_PERFORMANCE_REVIEW_CONFLICT');
    }

    await transaction.employeePerformanceReviewStage.updateMany({
      where: {
        tenantId: input.tenantId,
        employeePerformanceReviewId: input.employeePerformanceReviewId,
        role: input.submittedStageRole
      },
      data: {
        status: PerformanceReviewWorkflowStageStatus.submitted,
        submittedByMembershipId: input.submittedByMembershipId,
        submittedAt: new Date()
      }
    });

    return transaction.employeePerformanceReview.findUniqueOrThrow({
      where: {
        id: input.employeePerformanceReviewId
      },
      include: employeePerformanceReviewDetailInclude
    });
  });

const sendBackEmployeePerformanceReviewStage = async (input: {
  tenantId: string;
  employeePerformanceReviewId: string;
  expectedUpdatedAt: Date;
  targetRole: PerformanceReviewWorkflowRole;
  resetFromSequence: number;
}) =>
  prisma.$transaction(async (transaction) => {
    const updateResult = await transaction.employeePerformanceReview.updateMany({
      where: {
        tenantId: input.tenantId,
        id: input.employeePerformanceReviewId,
        updatedAt: input.expectedUpdatedAt
      },
      data: {
        workflowStatus: PerformanceReviewWorkflowStatus.in_progress,
        currentStageRole: input.targetRole
      }
    });

    if (updateResult.count !== 1) {
      throw new Error('EMPLOYEE_PERFORMANCE_REVIEW_CONFLICT');
    }

    await transaction.employeePerformanceReviewStage.updateMany({
      where: {
        tenantId: input.tenantId,
        employeePerformanceReviewId: input.employeePerformanceReviewId,
        sequence: {
          gte: input.resetFromSequence
        }
      },
      data: {
        status: PerformanceReviewWorkflowStageStatus.pending,
        submittedByMembershipId: null,
        submittedAt: null
      }
    });

    return transaction.employeePerformanceReview.findUniqueOrThrow({
      where: {
        id: input.employeePerformanceReviewId
      },
      include: employeePerformanceReviewDetailInclude
    });
  });

const updatePerformanceReviewTemplate = async (
  performanceReviewTemplateId: string,
  input: {
    performanceReviewDefinitionId: string;
    templateName: string;
    description: string | null;
    cycleName: string;
    cadence: PerformanceReviewTemplateCadence;
    periodStart: Date;
    periodEnd: Date;
  }
) =>
  prisma.performanceReviewTemplate.update({
    where: {
      id: performanceReviewTemplateId
    },
    data: {
      performanceReviewDefinitionId: input.performanceReviewDefinitionId,
      templateName: input.templateName,
      description: input.description,
      cycleName: input.cycleName,
      cadence: input.cadence,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd
    },
    include: performanceReviewTemplateInclude
  });

const updatePerformanceReviewTemplateStatus = async (
  performanceReviewTemplateId: string,
  status: PerformanceReviewTemplateStatus
) =>
  prisma.performanceReviewTemplate.update({
    where: {
      id: performanceReviewTemplateId
    },
    data: {
      status
    },
    include: performanceReviewTemplateInclude
  });

const clonePerformanceReviewTemplateForward = async (input: {
  tenantId: string;
  sourceTemplateId: string;
  createdByMembershipId: string;
  performanceReviewDefinitionId: string;
  seriesId: string;
  parentTemplateId: string;
  templateName: string;
  description: string | null;
  cycleName: string;
  cadence: PerformanceReviewTemplateCadence;
  periodStart: Date;
  periodEnd: Date;
  status: PerformanceReviewTemplateStatus;
  autoRenew: boolean;
}) =>
  prisma.$transaction(async (transaction) => {
    const existingSuccessor = await transaction.performanceReviewTemplate.findFirst({
      where: {
        tenantId: input.tenantId,
        id: {
          not: input.sourceTemplateId
        },
        seriesId: input.seriesId,
        periodStart: input.periodStart
      },
      include: performanceReviewTemplateInclude
    });

    if (existingSuccessor) {
      await transaction.performanceReviewTemplate.updateMany({
        where: {
          tenantId: input.tenantId,
          id: input.sourceTemplateId,
          status: {
            not: PerformanceReviewTemplateStatus.closed
          }
        },
        data: {
          status: PerformanceReviewTemplateStatus.closed
        }
      });

      return existingSuccessor;
    }

    const sourceTemplate = await transaction.performanceReviewTemplate.findFirst({
      where: {
        tenantId: input.tenantId,
        id: input.sourceTemplateId
      },
      select: {
        id: true,
        rows: {
          select: {
            id: true,
            rowOrder: true,
            cells: {
              select: {
                performanceReviewDefinitionColumnId: true,
                valueText: true,
                valueNumber: true,
                valueDate: true
              }
            }
          },
          orderBy: [{ rowOrder: 'asc' }]
        },
        assignments: {
          select: {
            employeeId: true
          }
        }
      }
    });

    if (!sourceTemplate) {
      return null;
    }

    const successor = await transaction.performanceReviewTemplate.create({
      data: {
        tenantId: input.tenantId,
        performanceReviewDefinitionId: input.performanceReviewDefinitionId,
        createdByMembershipId: input.createdByMembershipId,
        seriesId: input.seriesId,
        parentTemplateId: input.parentTemplateId,
        templateName: input.templateName,
        description: input.description,
        cycleName: input.cycleName,
        cadence: input.cadence,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        status: input.status,
        autoRenew: input.autoRenew
      },
      select: {
        id: true
      }
    });

    if (sourceTemplate.rows.length > 0) {
      await transaction.performanceReviewTemplateRow.createMany({
        data: sourceTemplate.rows.map((row) => ({
          tenantId: input.tenantId,
          performanceReviewTemplateId: successor.id,
          rowOrder: row.rowOrder
        }))
      });

      const successorRows = await transaction.performanceReviewTemplateRow.findMany({
        where: {
          tenantId: input.tenantId,
          performanceReviewTemplateId: successor.id
        },
        select: {
          id: true,
          rowOrder: true
        }
      });
      const successorRowIdByOrder = new Map(
        successorRows.map((row) => [row.rowOrder, row.id] as const)
      );
      const cellsToCreate = sourceTemplate.rows.flatMap((row) => {
        const successorRowId = successorRowIdByOrder.get(row.rowOrder);

        if (!successorRowId) {
          return [];
        }

        return row.cells.map((cell) => ({
          tenantId: input.tenantId,
          performanceReviewTemplateRowId: successorRowId,
          performanceReviewTemplateId: successor.id,
          performanceReviewDefinitionColumnId: cell.performanceReviewDefinitionColumnId,
          valueText: cell.valueText,
          valueNumber: cell.valueNumber,
          valueDate: cell.valueDate
        }));
      });

      if (cellsToCreate.length > 0) {
        await transaction.performanceReviewTemplateCell.createMany({
          data: cellsToCreate
        });
      }
    }

    if (sourceTemplate.assignments.length > 0) {
      await transaction.performanceReviewTemplateAssignment.createMany({
        data: sourceTemplate.assignments.map((assignment) => ({
          tenantId: input.tenantId,
          performanceReviewTemplateId: successor.id,
          employeeId: assignment.employeeId
        }))
      });
    }

    await transaction.performanceReviewTemplate.update({
      where: {
        id: input.sourceTemplateId
      },
      data: {
        status: PerformanceReviewTemplateStatus.closed
      }
    });

    return transaction.performanceReviewTemplate.findUniqueOrThrow({
      where: {
        id: successor.id
      },
      include: performanceReviewTemplateInclude
    });
  });

const deletePerformanceReviewTemplate = async (performanceReviewTemplateId: string) =>
  prisma.performanceReviewTemplate.delete({
    where: {
      id: performanceReviewTemplateId
    }
  });

const savePerformanceReviewTemplatePreparation = async (input: {
  tenantId: string;
  performanceReviewTemplateId: string;
  status: PerformanceReviewTemplateStatus;
  rows: Array<{
    rowOrder: number;
    cells: Array<{
      performanceReviewDefinitionColumnId: string;
      valueText: string | null;
      valueNumber: Prisma.Decimal | null;
      valueDate: Date | null;
      attachmentId: string | null;
    }>;
  }>;
}) =>
  prisma.$transaction(async (transaction) => {
    const existingRows = await transaction.performanceReviewTemplateRow.findMany({
      where: {
        tenantId: input.tenantId,
        performanceReviewTemplateId: input.performanceReviewTemplateId
      },
      select: {
        id: true,
        rowOrder: true
      }
    });

    const existingRowOrderSet = new Set(existingRows.map((row) => row.rowOrder));
    const missingRows = input.rows.filter((row) => !existingRowOrderSet.has(row.rowOrder));

    if (missingRows.length > 0) {
      await transaction.performanceReviewTemplateRow.createMany({
        data: missingRows.map((row) => ({
          tenantId: input.tenantId,
          performanceReviewTemplateId: input.performanceReviewTemplateId,
          rowOrder: row.rowOrder
        }))
      });
    }

    const persistedRows = await transaction.performanceReviewTemplateRow.findMany({
      where: {
        tenantId: input.tenantId,
        performanceReviewTemplateId: input.performanceReviewTemplateId
      },
      select: {
        id: true,
        rowOrder: true
      }
    });

    const rowIdByOrder = new Map(
      persistedRows.map((row) => [row.rowOrder, row.id] as const)
    );

    await transaction.performanceReviewTemplateCell.deleteMany({
      where: {
        tenantId: input.tenantId,
        performanceReviewTemplateId: input.performanceReviewTemplateId
      }
    });

    const cellsToCreate = input.rows.flatMap((row) => {
      const rowId = rowIdByOrder.get(row.rowOrder);

      if (!rowId) {
        return [];
      }

      return row.cells.map((cell) => ({
        tenantId: input.tenantId,
        performanceReviewTemplateRowId: rowId,
        performanceReviewTemplateId: input.performanceReviewTemplateId,
        performanceReviewDefinitionColumnId: cell.performanceReviewDefinitionColumnId,
        valueText: cell.valueText,
        valueNumber: cell.valueNumber,
        valueDate: cell.valueDate,
        attachmentId: cell.attachmentId
      }));
    });

    if (cellsToCreate.length > 0) {
      await transaction.performanceReviewTemplateCell.createMany({
        data: cellsToCreate
      });
    }

    await transaction.performanceReviewTemplate.update({
      where: {
        id: input.performanceReviewTemplateId
      },
      data: {
        status: input.status
      }
    });

    return transaction.performanceReviewTemplate.findUniqueOrThrow({
      where: {
        id: input.performanceReviewTemplateId
      },
      include: performanceReviewTemplatePreparationInclude
    });
  });

export const performanceSettingsRepository = {
  clonePerformanceReviewTemplateForward,
  createPerformanceReviewDefinition,
  createPerformanceReviewColumn,
  createPerformanceReviewTemplate,
  createPerformanceReviewTemplateAssignments,
  deletePerformanceReviewTemplateAssignment,
  findPerformanceReviewColumnByDisplayOrder,
  findPerformanceReviewColumnById,
  findPerformanceReviewColumnByName,
  findPerformanceReviewDefinitionById,
  findPerformanceReviewDefinitionByName,
  findEmployeePerformanceReviewByIdForEmployee,
  findEmployeePerformanceReviewById,
  findEmployeeByMembershipId,
  findPerformanceReviewTemplateById,
  findPerformanceReviewTemplatePreparationById,
  ensureEmployeePerformanceReviewsForTemplate,
  getPerformancePeriodSettings,
  listAssignedPerformanceReviewTemplateIdsForEmployee,
  listAssignableEmployees,
  listDuePerformanceReviewTemplatesForTenant,
  listEmployeePerformanceReviews,
  listEmployeePerformanceReviewsForEmployees,
  listTenantEmployeePerformanceReviews,
  listEmployeeSelfPerformanceReviews,
  listEmployeesByIds,
  listPerformanceReviewDefinitionsByOwner,
  listManagerVisiblePerformanceReviewDefinitions,
  managerHasTemplateVisibility,
  listPerformanceReviewColumns,
  listPerformanceReviewColumnsByIds,
  listPerformanceReviewDefinitions,
  listPerformanceReviewScoreBands,
  listTenantIdsWithDuePerformanceReviewTemplates,
  listPerformanceReviewTemplateAssignments,
  listPerformanceReviewTemplates,
  replacePerformanceReviewScoreBands,
  saveEmployeePerformanceReviewCells,
  sendBackEmployeePerformanceReviewStage,
  savePerformanceReviewTemplatePreparation,
  submitEmployeePerformanceReviewStage,
  upsertPerformancePeriodSettings,
  updatePerformanceReviewColumn,
  updatePerformanceReviewDefinition,
  updatePerformanceReviewTemplate,
  updatePerformanceReviewTemplateStatus,
  deletePerformanceReviewTemplate
};

export type {
  AssignableEmployeeRecord,
  EmployeePerformanceReviewDetailRecord,
  EmployeePerformanceReviewRecord,
  EmployeeSelfPerformanceReviewRecord,
  DuePerformanceReviewTemplateRecord,
  PerformanceReviewColumnRecord,
  PerformanceReviewDefinitionRecord,
  PerformanceReviewScoreBandRecord,
  PerformancePeriodSettingsRecord,
  PerformanceReviewTemplateAssignmentRecord,
  PerformanceReviewTemplatePreparationRecord,
  PerformanceReviewTemplateRecord
};
