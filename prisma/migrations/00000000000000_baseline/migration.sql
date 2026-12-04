-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "TenantStatus" AS ENUM ('draft', 'active', 'suspended');

-- CreateEnum
CREATE TYPE "MembershipRole" AS ENUM ('platform_admin', 'tenant_admin', 'employee');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('active', 'invited', 'disabled', 'archived');

-- CreateEnum
CREATE TYPE "AttendanceDeviceAction" AS ENUM ('check_in', 'check_out', 'break_start', 'break_end');

-- CreateEnum
CREATE TYPE "ModuleRoleAssignmentStatus" AS ENUM ('active', 'revoked');

-- CreateEnum
CREATE TYPE "HireMasterStatus" AS ENUM ('active', 'inactive');

-- CreateEnum
CREATE TYPE "HireClientStatus" AS ENUM ('active', 'inactive', 'archived');

-- CreateEnum
CREATE TYPE "HireRoundConductor" AS ENUM ('internal', 'client');

-- CreateEnum
CREATE TYPE "HireHiringStream" AS ENUM ('internal', 'external');

-- CreateEnum
CREATE TYPE "HirePayrollRelationship" AS ENUM ('internal', 'agency_payroll_at_client', 'client_payroll');

-- CreateEnum
CREATE TYPE "HireCommercialModel" AS ENUM ('none', 'commission_placement', 'contract_margin', 'contract_plus_conversion', 'management_fee');

-- CreateEnum
CREATE TYPE "HireEmployeeCategory" AS ENUM ('internal_on_roll', 'contractor', 'commission_placement', 'managed_on_roll');

-- CreateEnum
CREATE TYPE "HireRequisitionStatus" AS ENUM ('draft', 'pending_approval', 'open', 'on_hold', 'closed', 'cancelled');

-- CreateEnum
CREATE TYPE "HireRequirementKind" AS ENUM ('internal_department_need', 'external_client_requirement');

-- CreateEnum
CREATE TYPE "HireRequirementStatus" AS ENUM ('draft', 'submitted', 'approved', 'accepted', 'rejected', 'converted');

-- CreateEnum
CREATE TYPE "HireRequirementApprovalStatus" AS ENUM ('pending', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "HireCandidateRequisitionStatus" AS ENUM ('sourced', 'screening', 'in_interview', 'submitted_to_client', 'selected', 'offer', 'joined', 'rejected', 'withdrawn', 'on_hold');

-- CreateEnum
CREATE TYPE "HireScreeningOutcome" AS ENUM ('pending', 'shortlisted', 'rejected', 'not_reachable', 'not_interested', 'on_hold_requirement');

-- CreateEnum
CREATE TYPE "HireInterviewRoundStatus" AS ENUM ('awaiting_schedule', 'scheduled', 'in_progress', 'cleared', 'rejected', 'hold', 'no_show', 'rescheduled');

-- CreateEnum
CREATE TYPE "HireSelectionDecision" AS ENUM ('recommended', 'approved', 'not_approved');

-- CreateEnum
CREATE TYPE "HireSelectionClientConfirmationStatus" AS ENUM ('not_required', 'pending', 'confirmed', 'rejected');

-- CreateEnum
CREATE TYPE "HireOfferStatus" AS ENUM ('draft', 'pending_approval', 'approved', 'released', 'accepted', 'declined', 'expired', 'superseded');

-- CreateEnum
CREATE TYPE "HireOnboardingTrack" AS ENUM ('full', 'light');

-- CreateEnum
CREATE TYPE "HireOnboardingCaseStatus" AS ENUM ('initiated', 'pre_joining', 'ready_to_join', 'joined', 'completed', 'deferred', 'withdrawn');

-- CreateEnum
CREATE TYPE "HirePrejoiningStatus" AS ENUM ('initiated', 'bgv_in_progress', 'ready_to_join', 'deferred', 'withdrawn');

-- CreateEnum
CREATE TYPE "HireBgvStatus" AS ENUM ('not_required', 'pending', 'in_progress', 'cleared', 'failed');

-- CreateEnum
CREATE TYPE "HireDocumentRequirementLevel" AS ENUM ('mandatory', 'optional', 'per_client', 'n_a');

-- CreateEnum
CREATE TYPE "HireOnboardingDocumentVerificationStatus" AS ENUM ('pending_upload', 'submitted', 'under_verification', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "HireJoiningStatus" AS ENUM ('pending', 'joined', 'no_show', 'deferred', 'cancelled');

-- CreateEnum
CREATE TYPE "HirePlacementStatus" AS ENUM ('active', 'converted', 'offboarded', 'cancelled');

-- CreateEnum
CREATE TYPE "HireContractStatus" AS ENUM ('active', 'extended', 'on_hold', 'conversion_in_progress', 'completed', 'terminated');

-- CreateEnum
CREATE TYPE "HireConversionStatus" AS ENUM ('notified', 'fee_assessed_within_window', 'fee_assessed_outside_window', 'invoice_raised', 'transitioned', 'closed');

-- CreateEnum
CREATE TYPE "HireFeeEventStatus" AS ENUM ('pending', 'invoiced', 'credited', 'void');

-- CreateEnum
CREATE TYPE "HireFeeSourceTrigger" AS ENUM ('joining', 'billing_cycle', 'conversion', 'exit');

-- CreateEnum
CREATE TYPE "HireFeeBasis" AS ENUM ('flat', 'percent_annual_ctc', 'margin', 'fixed_per_resource');

-- CreateEnum
CREATE TYPE "HireInvoiceStatus" AS ENUM ('draft', 'approved', 'dispatched', 'partially_paid', 'paid', 'overdue', 'disputed', 'credit_note_issued');

-- CreateEnum
CREATE TYPE "HireGstSplitKind" AS ENUM ('cgst_sgst', 'igst');

-- CreateEnum
CREATE TYPE "HireOffboardingStatus" AS ENUM ('initiated', 'in_progress', 'pending_clearance', 'completed');

-- CreateEnum
CREATE TYPE "ExitCaseStatus" AS ENUM ('initiated', 'in_progress', 'pending_clearance', 'pending_settlement', 'pending_documents', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "AssetOwnership" AS ENUM ('company', 'agency', 'client');

-- CreateEnum
CREATE TYPE "ExitClearanceStatus" AS ENUM ('not_started', 'in_progress', 'blocked', 'completed');

-- CreateEnum
CREATE TYPE "ExitSettlementStatus" AS ENUM ('not_started', 'draft', 'under_review', 'approved', 'paid');

-- CreateEnum
CREATE TYPE "ExitDocumentStatus" AS ENUM ('missing', 'ready', 'issued', 'archived');

-- CreateEnum
CREATE TYPE "HireInductionType" AS ENUM ('hr', 'functional', 'compliance');

-- CreateEnum
CREATE TYPE "HireInductionAttendanceStatus" AS ENUM ('pending', 'attended', 'missed');

-- CreateEnum
CREATE TYPE "HireInductionStatus" AS ENUM ('pending', 'scheduled', 'in_progress', 'completed');

-- CreateEnum
CREATE TYPE "HireAssetProvidedBy" AS ENUM ('agency', 'client');

-- CreateEnum
CREATE TYPE "HireAssetAllocationStatus" AS ENUM ('requested', 'approved', 'provisioned', 'allocated', 'acknowledged');

-- CreateEnum
CREATE TYPE "HireOnboardingCompletionStatus" AS ENUM ('in_progress', 'pending_activities', 'completed', 'closed');

-- CreateEnum
CREATE TYPE "HireReasonKind" AS ENUM ('rejection', 'hold', 'offer_decline', 'offboarding');

-- CreateEnum
CREATE TYPE "PlatformAdminStatus" AS ENUM ('active', 'disabled');

-- CreateEnum
CREATE TYPE "OnboardingInviteDeliveryStatus" AS ENUM ('pending', 'sent', 'failed');

-- CreateEnum
CREATE TYPE "DepartmentStatus" AS ENUM ('active', 'archived');

-- CreateEnum
CREATE TYPE "OfficeStatus" AS ENUM ('active', 'archived');

-- CreateEnum
CREATE TYPE "JobTitleStatus" AS ENUM ('active', 'archived');

-- CreateEnum
CREATE TYPE "EmployeeBandStatus" AS ENUM ('active', 'archived');

-- CreateEnum
CREATE TYPE "WorkScheduleStatus" AS ENUM ('active', 'archived');

-- CreateEnum
CREATE TYPE "HolidayScope" AS ENUM ('tenant', 'department');

-- CreateEnum
CREATE TYPE "HolidayType" AS ENUM ('compulsory');

-- CreateEnum
CREATE TYPE "WorkScheduleType" AS ENUM ('duration_based', 'clock_based');

-- CreateEnum
CREATE TYPE "WorkScheduleLateMarkPenaltyMode" AS ENUM ('lop', 'lop_half_day');

-- CreateEnum
CREATE TYPE "WorkScheduleAssigneeType" AS ENUM ('employee', 'department', 'office', 'tenant');

-- CreateEnum
CREATE TYPE "AttendanceBreakSource" AS ENUM ('manual', 'auto_logout', 'manager', 'correction');

-- CreateEnum
CREATE TYPE "Weekday" AS ENUM ('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday');

-- CreateEnum
CREATE TYPE "AttendanceCorrectionStatus" AS ENUM ('pending', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "EmploymentStatus" AS ENUM ('active', 'inactive', 'resigned', 'terminated', 'absconding');

-- CreateEnum
CREATE TYPE "EmploymentType" AS ENUM ('full_time', 'part_time', 'temporary', 'contractual', 'inter');

-- CreateEnum
CREATE TYPE "EmployeeProfileStatus" AS ENUM ('active', 'onboarding', 'probation', 'inactive', 'resigned', 'terminated', 'absconding');

-- CreateEnum
CREATE TYPE "EmployeeGender" AS ENUM ('male', 'female', 'transgender', 'prefer_not_to_say');

-- CreateEnum
CREATE TYPE "EmployeeNamePrefix" AS ENUM ('mr', 'ms', 'mrs', 'mx', 'dr', 'prof', 'master', 'miss');

-- CreateEnum
CREATE TYPE "EmployeeWorkMode" AS ENUM ('wfo', 'wfh', 'hybrid');

-- CreateEnum
CREATE TYPE "AttendanceWorkMode" AS ENUM ('wfo', 'wfh');

-- CreateEnum
CREATE TYPE "LeaveRequestStatus" AS ENUM ('pending', 'approved', 'declined', 'cancelled');

-- CreateEnum
CREATE TYPE "LeaveCancellationSource" AS ENUM ('employee', 'manager', 'hr_admin');

-- CreateEnum
CREATE TYPE "EmailTemplateCategory" AS ENUM ('tenant_onboarding', 'employee', 'leave_management', 'helpdesk', 'asset_management', 'attendance');

-- CreateEnum
CREATE TYPE "EmailTemplateVariant" AS ENUM ('manager', 'hr', 'employee', 'cancelled', 'ticket_created', 'ticket_reply_added', 'ticket_status_changed', 'ticket_priority_changed', 'ticket_closed', 'allocated', 'replaced', 'returned');

-- CreateEnum
CREATE TYPE "LeaveApprovalStageStatus" AS ENUM ('not_required', 'waiting', 'pending', 'approved', 'declined');

-- CreateEnum
CREATE TYPE "LeaveApprovalMode" AS ENUM ('manager_only', 'hr_only', 'manager_then_hr', 'manager_and_hr_parallel');

-- CreateEnum
CREATE TYPE "LeaveSandwichMode" AS ENUM ('warning_only', 'count_as_leave');

-- CreateEnum
CREATE TYPE "LeaveTypeStatus" AS ENUM ('active', 'archived');

-- CreateEnum
CREATE TYPE "LeaveBucketStatus" AS ENUM ('active', 'archived');

-- CreateEnum
CREATE TYPE "LeaveBucketCreditFrequency" AS ENUM ('none', 'monthly', 'quarterly', 'yearly');

-- CreateEnum
CREATE TYPE "LeaveBucketCreditTiming" AS ENUM ('period_start', 'period_end');

-- CreateEnum
CREATE TYPE "LeaveDayFractionPlacement" AS ENUM ('none', 'start', 'end');

-- CreateEnum
CREATE TYPE "LeaveAccountingEntryType" AS ENUM ('opening_balance', 'carry_forward', 'accrual', 'reserve', 'consume', 'release', 'correction');

-- CreateEnum
CREATE TYPE "LeaveRequestAllocationStatus" AS ENUM ('reserved', 'consumed', 'released', 'reversed');

-- CreateEnum
CREATE TYPE "EmployeeDocumentCategoryStatus" AS ENUM ('active', 'archived');

-- CreateEnum
CREATE TYPE "EmployeeDocumentEventType" AS ENUM ('created', 'updated', 'archived', 'replaced', 'attachment_added', 'attachment_removed', 'acknowledgement_required', 'acknowledgement_requirement_removed', 'version_shared', 'version_acknowledged', 'acknowledgement_superseded');

-- CreateEnum
CREATE TYPE "PayrollPeriodStatus" AS ENUM ('open', 'attendance_frozen', 'input_frozen', 'draft_calculated', 'approved', 'finalized');

-- CreateEnum
CREATE TYPE "PayrollRunStatus" AS ENUM ('draft', 'reviewed', 'finalized');

-- CreateEnum
CREATE TYPE "SalaryComponentType" AS ENUM ('earning', 'deduction');

-- CreateEnum
CREATE TYPE "SalaryCalculationMode" AS ENUM ('fixed', 'formula', 'input_based');

-- CreateEnum
CREATE TYPE "SalaryProrationMethod" AS ENUM ('calendar_days', 'working_days', 'fixed_30_days');

-- CreateEnum
CREATE TYPE "SalaryInputBehavior" AS ENUM ('per_payroll', 'employee_recurring');

-- CreateEnum
CREATE TYPE "SalaryStructureValueMode" AS ENUM ('amount', 'percent');

-- CreateEnum
CREATE TYPE "PayrollRunEmployeeStatus" AS ENUM ('calculated', 'missing_assignment', 'finalized');

-- CreateEnum
CREATE TYPE "AssetStatus" AS ENUM ('available', 'allocated', 'under_maintenance', 'retired', 'disposed', 'archived');

-- CreateEnum
CREATE TYPE "InventoryTransactionType" AS ENUM ('opening_balance', 'stock_in', 'stock_out', 'adjustment_in', 'adjustment_out', 'damaged', 'returned');

-- CreateEnum
CREATE TYPE "EmployeeAssetAllocationStatus" AS ENUM ('active', 'returned', 'replaced', 'cancelled');

-- CreateEnum
CREATE TYPE "EmployeeAssetEventType" AS ENUM ('created', 'updated', 'archived', 'allocated', 'space_allocated', 'replaced', 'returned', 'acknowledged', 'space_released', 'status_changed', 'image_added', 'image_removed', 'image_reordered');

-- CreateEnum
CREATE TYPE "AssetSpaceAllocationStatus" AS ENUM ('active', 'released', 'cancelled');

-- CreateEnum
CREATE TYPE "AssetConditionStatus" AS ENUM ('working', 'repaired', 'not_working', 'unknown');

-- CreateEnum
CREATE TYPE "AssetBillingCycle" AS ENUM ('monthly', 'yearly');

-- CreateEnum
CREATE TYPE "AssetMaintenanceEventType" AS ENUM ('repair', 'inspection', 'issue_logged', 'audit', 'sent_to_repair', 'received_from_repair', 'issue_resolved');

-- CreateEnum
CREATE TYPE "HelpdeskPriority" AS ENUM ('low', 'medium', 'high', 'critical');

-- CreateEnum
CREATE TYPE "HelpdeskStatus" AS ENUM ('new', 'open', 'in_progress', 'resolved', 'closed');

-- CreateEnum
CREATE TYPE "HelpdeskTicketActivityEventType" AS ENUM ('created', 'reply_added', 'status_changed', 'priority_changed', 'attachment_uploaded', 'closed', 'reopened');

-- CreateEnum
CREATE TYPE "AnnouncementStatus" AS ENUM ('draft', 'scheduled', 'published', 'expired', 'archived');

-- CreateEnum
CREATE TYPE "AnnouncementType" AS ENUM ('general', 'hr_update', 'event', 'holiday', 'policy_update', 'emergency', 'custom');

-- CreateEnum
CREATE TYPE "AnnouncementAudienceType" AS ENUM ('all_employees', 'department', 'designation', 'team', 'location', 'selected_employee');

-- CreateEnum
CREATE TYPE "AnnouncementActivityEventType" AS ENUM ('created', 'updated', 'published', 'scheduled', 'deleted', 'expired', 'audience_modified', 'activated', 'deactivated', 'archived');

-- CreateEnum
CREATE TYPE "ScrumProjectCreatorPolicy" AS ENUM ('managers_and_tenant_admins', 'tenant_admin_only', 'selected_employees');

-- CreateEnum
CREATE TYPE "ScrumProjectStatus" AS ENUM ('active', 'on_hold', 'completed', 'archived');

-- CreateEnum
CREATE TYPE "ScrumStoryPointScale" AS ENUM ('fibonacci', 'linear');

-- CreateEnum
CREATE TYPE "ScrumProjectRole" AS ENUM ('product_owner', 'scrum_master', 'developer', 'qa', 'designer');

-- CreateEnum
CREATE TYPE "ScrumProjectMemberStatus" AS ENUM ('active', 'inactive', 'removed');

-- CreateEnum
CREATE TYPE "ScrumEpicStatus" AS ENUM ('planning', 'in_progress', 'completed', 'archived');

-- CreateEnum
CREATE TYPE "ScrumSprintStatus" AS ENUM ('planned', 'active', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "ScrumStoryType" AS ENUM ('user_story', 'technical_story', 'bug', 'spike');

-- CreateEnum
CREATE TYPE "ScrumPriority" AS ENUM ('critical', 'high', 'medium', 'low');

-- CreateEnum
CREATE TYPE "WorkCategoryStatus" AS ENUM ('active', 'archived');

-- CreateEnum
CREATE TYPE "WorkCategoryType" AS ENUM ('presales', 'work');

-- CreateEnum
CREATE TYPE "WorkTaskStatus" AS ENUM ('pending', 'in_progress', 'awaiting_review', 'completed', 'on_hold', 'cancelled');

-- CreateEnum
CREATE TYPE "WorkTaskType" AS ENUM ('normal', 'bucket');

-- CreateEnum
CREATE TYPE "WorkTaskBucketStatus" AS ENUM ('finalised');

-- CreateEnum
CREATE TYPE "WorkTaskReviewStatus" AS ENUM ('open', 'approved', 'changes_requested', 'cancelled');

-- CreateEnum
CREATE TYPE "WorkTaskPriority" AS ENUM ('low', 'medium', 'high', 'urgent');

-- CreateEnum
CREATE TYPE "ScrumStoryStatus" AS ENUM ('backlog', 'sprint_ready', 'in_sprint', 'done', 'archived');

-- CreateEnum
CREATE TYPE "ScrumTaskType" AS ENUM ('development', 'testing', 'design', 'documentation', 'devops');

-- CreateEnum
CREATE TYPE "ScrumTaskStatus" AS ENUM ('to_do', 'in_progress', 'in_review', 'done', 'blocked');

-- CreateEnum
CREATE TYPE "ScrumTaskLinkType" AS ENUM ('blocks', 'blocked_by', 'related_to');

-- CreateEnum
CREATE TYPE "PerformanceReviewOwner" AS ENUM ('hr', 'manager');

-- CreateEnum
CREATE TYPE "PerformanceReviewColumnDataType" AS ENUM ('text', 'rating', 'number', 'date', 'attachment', 'computed');

-- CreateEnum
CREATE TYPE "PerformanceReviewColumnFilledBy" AS ENUM ('owner', 'employee', 'manager', 'hr', 'system');

-- CreateEnum
CREATE TYPE "PerformanceReviewColumnType" AS ENUM ('fixed', 'variable', 'computed');

-- CreateEnum
CREATE TYPE "PerformanceReviewComputedScope" AS ENUM ('per_row', 'down_rows', 'across_sheets');

-- CreateEnum
CREATE TYPE "PerformanceReviewTemplateCadence" AS ENUM ('weekly', 'monthly', 'quarterly', 'half_yearly', 'yearly');

-- CreateEnum
CREATE TYPE "PerformanceReviewTemplateStatus" AS ENUM ('draft', 'ready', 'active', 'closed');

-- CreateEnum
CREATE TYPE "PerformanceReviewFinalScoreAggregation" AS ENUM ('sum', 'average', 'weighted_average');

-- CreateEnum
CREATE TYPE "PerformanceReviewRoleCompletionStatus" AS ENUM ('na', 'pending', 'complete');

-- CreateEnum
CREATE TYPE "PerformanceReviewWorkflowStatus" AS ENUM ('in_progress', 'finalized');

-- CreateEnum
CREATE TYPE "PerformanceReviewWorkflowRole" AS ENUM ('employee', 'manager', 'hr');

-- CreateEnum
CREATE TYPE "PerformanceReviewWorkflowStageStatus" AS ENUM ('pending', 'submitted');

-- CreateEnum
CREATE TYPE "BirthdayVisibilityMode" AS ENUM ('hidden', 'name_day_month', 'name_day_month_department_office');

-- CreateEnum
CREATE TYPE "CelebrationType" AS ENUM ('birthday', 'work_anniversary');

-- CreateEnum
CREATE TYPE "CelebrationEventType" AS ENUM ('town_hall', 'festival', 'team_celebration', 'awards', 'offsite', 'other');

-- CreateEnum
CREATE TYPE "CelebrationEventAudienceScope" AS ENUM ('company', 'office', 'department');

-- CreateEnum
CREATE TYPE "CelebrationAssetType" AS ENUM ('birthday_card', 'work_anniversary_card');

-- CreateEnum
CREATE TYPE "WorkspaceClientStatus" AS ENUM ('prospect', 'active', 'inactive', 'archived');

-- CreateEnum
CREATE TYPE "WorkspaceClientType" AS ENUM ('prospect', 'customer');

-- CreateEnum
CREATE TYPE "WorkspaceProjectStatus" AS ENUM ('draft', 'planned', 'active', 'on_hold', 'completed', 'cancelled', 'archived');

-- CreateEnum
CREATE TYPE "WorkspaceProjectPriority" AS ENUM ('low', 'medium', 'high', 'critical');

-- CreateEnum
CREATE TYPE "AttendanceReportPeriodStatus" AS ENUM ('open', 'finalized');

-- CreateTable
CREATE TABLE "tenants" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "subdomain" TEXT NOT NULL,
    "status" "TenantStatus" NOT NULL DEFAULT 'draft',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_settings" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "legal_company_name" TEXT,
    "industry_type" TEXT,
    "company_size" TEXT,
    "registered_address" TEXT,
    "office_address_street_name" TEXT,
    "office_address_landmark" TEXT,
    "office_address_city" TEXT,
    "office_address_state" TEXT,
    "office_address_postal_code" TEXT,
    "office_address_country" TEXT,
    "commute_address_street_name" TEXT,
    "commute_address_landmark" TEXT,
    "commute_address_city" TEXT,
    "commute_address_state" TEXT,
    "commute_address_postal_code" TEXT,
    "commute_address_country" TEXT,
    "commute_address_same_as_office" BOOLEAN NOT NULL DEFAULT true,
    "admin_mobile_number" TEXT,
    "branding_name" TEXT,
    "logo_url" TEXT,
    "primary_color" TEXT,
    "secondary_color" TEXT,
    "pan_number" TEXT,
    "gst_number" TEXT,
    "default_timezone" TEXT NOT NULL DEFAULT 'Asia/Calcutta',
    "date_format" TEXT NOT NULL DEFAULT 'dd-mm-yyyy',
    "time_format" TEXT NOT NULL DEFAULT '12h',
    "time_log_edit_restriction_enabled" BOOLEAN NOT NULL DEFAULT true,
    "time_log_edit_window_days" INTEGER NOT NULL DEFAULT 1,
    "performance_week_starts_on" "Weekday" NOT NULL DEFAULT 'monday',
    "performance_fiscal_year_start_month" INTEGER NOT NULL DEFAULT 4,
    "birthday_feature_enabled" BOOLEAN NOT NULL DEFAULT true,
    "birthday_employee_visibility" "BirthdayVisibilityMode" NOT NULL DEFAULT 'name_day_month_department_office',
    "birthday_hr_visibility_enabled" BOOLEAN NOT NULL DEFAULT true,
    "birthday_upcoming_days" INTEGER NOT NULL DEFAULT 30,
    "birthday_in_app_notifications_enabled" BOOLEAN NOT NULL DEFAULT false,
    "birthday_email_greetings_enabled" BOOLEAN NOT NULL DEFAULT false,
    "hire_notification_settings" JSONB,
    "exit_document_policy" JSONB,
    "onboarding_completed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenant_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "performance_review_definitions" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "owned_by" "PerformanceReviewOwner" NOT NULL,
    "final_score_enabled" BOOLEAN NOT NULL DEFAULT false,
    "final_score_column_id" TEXT,
    "final_score_weight_column_id" TEXT,
    "final_score_aggregation" "PerformanceReviewFinalScoreAggregation",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "performance_review_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "performance_review_templates" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "performance_review_definition_id" TEXT NOT NULL,
    "created_by_membership_id" TEXT,
    "series_id" TEXT,
    "parent_template_id" TEXT,
    "auto_renew" BOOLEAN NOT NULL DEFAULT true,
    "template_name" TEXT NOT NULL,
    "description" TEXT,
    "cycle_name" TEXT NOT NULL,
    "cadence" "PerformanceReviewTemplateCadence" NOT NULL,
    "period_start" TIMESTAMP(3) NOT NULL,
    "period_end" TIMESTAMP(3) NOT NULL,
    "status" "PerformanceReviewTemplateStatus" NOT NULL DEFAULT 'draft',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "performance_review_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "performance_review_template_rows" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "performance_review_template_id" TEXT NOT NULL,
    "row_order" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "performance_review_template_rows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "performance_review_template_assignments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "performance_review_template_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "performance_review_template_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "performance_review_template_cells" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "performance_review_template_row_id" TEXT NOT NULL,
    "performance_review_template_id" TEXT NOT NULL,
    "performance_review_definition_column_id" TEXT NOT NULL,
    "value_text" TEXT,
    "value_number" DECIMAL(12,2),
    "value_date" TIMESTAMP(3),
    "attachment_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "performance_review_template_cells_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "performance_review_definition_columns" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "performance_review_definition_id" TEXT NOT NULL,
    "column_name" TEXT NOT NULL,
    "data_type" "PerformanceReviewColumnDataType" NOT NULL,
    "filled_by" "PerformanceReviewColumnFilledBy" NOT NULL,
    "column_type" "PerformanceReviewColumnType" NOT NULL,
    "display_order" INTEGER NOT NULL,
    "rating_min" INTEGER,
    "rating_max" INTEGER,
    "computed_operation" TEXT,
    "computed_scope" "PerformanceReviewComputedScope",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "performance_review_definition_columns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_performance_reviews" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "performance_review_template_id" TEXT NOT NULL,
    "performance_review_definition_id" TEXT NOT NULL,
    "performance_review_template_assignment_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "employee_completion" "PerformanceReviewRoleCompletionStatus" NOT NULL DEFAULT 'na',
    "manager_completion" "PerformanceReviewRoleCompletionStatus" NOT NULL DEFAULT 'na',
    "hr_completion" "PerformanceReviewRoleCompletionStatus" NOT NULL DEFAULT 'na',
    "workflow_status" "PerformanceReviewWorkflowStatus" NOT NULL DEFAULT 'in_progress',
    "current_stage_role" "PerformanceReviewWorkflowRole",
    "final_score" DECIMAL(12,2),
    "final_score_band_id" TEXT,
    "final_score_computed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_performance_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "performance_review_score_bands" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "lower_bound" DECIMAL(12,2) NOT NULL,
    "upper_bound" DECIMAL(12,2) NOT NULL,
    "display_order" INTEGER NOT NULL,
    "color" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "performance_review_score_bands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_performance_review_stages" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_performance_review_id" TEXT NOT NULL,
    "role" "PerformanceReviewWorkflowRole" NOT NULL,
    "sequence" INTEGER NOT NULL,
    "status" "PerformanceReviewWorkflowStageStatus" NOT NULL DEFAULT 'pending',
    "submitted_by_membership_id" TEXT,
    "submitted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_performance_review_stages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_performance_review_rows" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_performance_review_id" TEXT NOT NULL,
    "performance_review_template_row_id" TEXT NOT NULL,
    "row_order" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_performance_review_rows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_performance_review_cells" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_performance_review_row_id" TEXT NOT NULL,
    "employee_performance_review_id" TEXT NOT NULL,
    "performance_review_definition_column_id" TEXT NOT NULL,
    "value_text" TEXT,
    "value_number" DECIMAL(12,2),
    "value_date" TIMESTAMP(3),
    "attachment_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_performance_review_cells_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "performance_review_column_sources" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "computed_column_id" TEXT NOT NULL,
    "source_column_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "performance_review_column_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "performance_review_template_columns" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "performance_review_template_id" TEXT NOT NULL,
    "definition_column_id" TEXT NOT NULL,
    "column_name" TEXT NOT NULL,
    "data_type" "PerformanceReviewColumnDataType" NOT NULL,
    "filled_by" "PerformanceReviewColumnFilledBy" NOT NULL,
    "column_type" "PerformanceReviewColumnType" NOT NULL,
    "display_order" INTEGER NOT NULL,
    "rating_min" INTEGER,
    "rating_max" INTEGER,
    "computed_operation" TEXT,
    "computed_scope" "PerformanceReviewComputedScope",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "performance_review_template_columns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "performance_review_template_column_sources" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "computed_column_id" TEXT NOT NULL,
    "source_column_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "performance_review_template_column_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "firebase_uid" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_onboarding_invites" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "initial_admin_name" TEXT,
    "initial_admin_email" TEXT NOT NULL,
    "delivery_status" "OnboardingInviteDeliveryStatus" NOT NULL DEFAULT 'pending',
    "email_sent_at" TIMESTAMP(3),
    "last_delivery_error" TEXT,
    "claimed_at" TIMESTAMP(3),
    "claimed_by_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenant_onboarding_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "memberships" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" "MembershipRole" NOT NULL,
    "status" "MembershipStatus" NOT NULL DEFAULT 'invited',
    "desktop_only_attendance_actions" "AttendanceDeviceAction"[] DEFAULT ARRAY[]::"AttendanceDeviceAction"[],
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "module_role_assignments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "membership_id" TEXT NOT NULL,
    "module_key" TEXT NOT NULL,
    "role_key" TEXT NOT NULL,
    "status" "ModuleRoleAssignmentStatus" NOT NULL DEFAULT 'active',
    "assigned_by_membership_id" TEXT,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "module_role_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_activity_events" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "actor_membership_id" TEXT,
    "event_type" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hire_activity_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_clients" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "status" "HireClientStatus" NOT NULL DEFAULT 'active',
    "gstin" TEXT,
    "account_owner_membership_id" TEXT,
    "is_internal_org" BOOLEAN NOT NULL DEFAULT false,
    "internal_org_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_client_locations" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "system_key" TEXT,
    "label" TEXT NOT NULL,
    "address" TEXT,
    "city_id" TEXT,
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_client_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_client_contacts" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role_title" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_client_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_client_billing_configs" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "default_commercial_model" TEXT NOT NULL,
    "default_rate_basis" TEXT,
    "default_rate_value" DECIMAL(12,2),
    "payment_terms_days" INTEGER NOT NULL DEFAULT 30,
    "conversion_default_eligible" BOOLEAN NOT NULL DEFAULT false,
    "conversion_default_window_basis" TEXT,
    "conversion_default_window_days" INTEGER,
    "conversion_default_fee_basis" TEXT,
    "conversion_default_fee_value" DECIMAL(12,2),
    "replacement_guarantee_days" INTEGER NOT NULL DEFAULT 90,
    "overhead_percent" DECIMAL(5,2),
    "gstin" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_client_billing_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_client_round_configs" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "role_family_id" TEXT,
    "ordered_rounds" JSONB NOT NULL DEFAULT '[]',
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_client_round_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_requirements" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "kind" "HireRequirementKind" NOT NULL,
    "status" "HireRequirementStatus" NOT NULL DEFAULT 'draft',
    "title" TEXT NOT NULL,
    "client_id" TEXT,
    "department_id" TEXT,
    "request_payload" JSONB NOT NULL DEFAULT '{}',
    "rejection_reason" TEXT,
    "created_by_membership_id" TEXT,
    "reviewed_by_membership_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "client_reference" TEXT,
    "requisition_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_requirements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_requirement_approvals" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "requirement_id" TEXT NOT NULL,
    "step_order" INTEGER NOT NULL,
    "approver_role" TEXT NOT NULL,
    "status" "HireRequirementApprovalStatus" NOT NULL DEFAULT 'pending',
    "acted_by_membership_id" TEXT,
    "acted_at" TIMESTAMP(3),
    "remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_requirement_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_requisitions" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "requisition_code" TEXT NOT NULL,
    "hiring_stream" "HireHiringStream" NOT NULL,
    "client_id" TEXT NOT NULL,
    "position_title" TEXT NOT NULL,
    "role_family_id" TEXT,
    "role_id" TEXT,
    "experience_min_years" DECIMAL(4,1),
    "experience_max_years" DECIMAL(4,1),
    "number_of_positions" INTEGER NOT NULL DEFAULT 1,
    "target_joining_date" TIMESTAMP(3),
    "budget_or_rate_monthly_inr" DECIMAL(12,2),
    "work_model" TEXT,
    "shift" TEXT,
    "payroll_relationship" "HirePayrollRelationship" NOT NULL,
    "commercial_model" "HireCommercialModel" NOT NULL,
    "derived_employee_category" "HireEmployeeCategory" NOT NULL,
    "rate_basis" TEXT,
    "rate_value" DECIMAL(12,2),
    "payment_terms_days" INTEGER,
    "replacement_guarantee_days" INTEGER,
    "overhead_percent" DECIMAL(5,2),
    "conversion_fee_eligible" BOOLEAN NOT NULL DEFAULT false,
    "conversion_window_basis" TEXT,
    "conversion_window_days" INTEGER,
    "conversion_fee_basis" TEXT,
    "conversion_fee_value" DECIMAL(12,2),
    "billing_gstin" TEXT,
    "commercial_notes" TEXT,
    "department_id" TEXT,
    "reporting_manager_employee_id" TEXT,
    "client_location_id" TEXT,
    "spoc_contact_ids" JSONB NOT NULL DEFAULT '[]',
    "contract_term" TEXT,
    "conversion_clause" JSONB NOT NULL DEFAULT '{}',
    "account_owner_membership_id" TEXT,
    "status" "HireRequisitionStatus" NOT NULL DEFAULT 'draft',
    "positions_filled" INTEGER NOT NULL DEFAULT 0,
    "created_by_membership_id" TEXT,
    "hold_reason" TEXT,
    "closed_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "client_reference" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_requisitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_requisition_skills" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "requisition_id" TEXT NOT NULL,
    "skill_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hire_requisition_skills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_requisition_rounds" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "requisition_id" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "round_type_id" TEXT NOT NULL,
    "conductor" "HireRoundConductor" NOT NULL,
    "is_custom" BOOLEAN NOT NULL DEFAULT false,
    "custom_label" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_requisition_rounds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_candidates" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "current_city_id" TEXT,
    "current_ctc_monthly_inr" DECIMAL(12,2),
    "expected_ctc_monthly_inr" DECIMAL(12,2),
    "total_experience_years" DECIMAL(4,1),
    "relevant_experience_years" DECIMAL(4,1),
    "notice_period_id" TEXT,
    "owner_membership_id" TEXT,
    "position_title" TEXT,
    "candidate_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "default_source_channel_id" TEXT,
    "remarks" TEXT,
    "resume_file_ref" TEXT,
    "is_flagged" BOOLEAN NOT NULL DEFAULT false,
    "duplicate_override_justification" TEXT,
    "created_by_membership_id" TEXT,
    "updated_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_candidates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_candidate_skills" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "candidate_id" TEXT NOT NULL,
    "skill_id" TEXT NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hire_candidate_skills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_candidate_requisitions" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "candidate_id" TEXT NOT NULL,
    "requisition_id" TEXT NOT NULL,
    "source_channel_id" TEXT,
    "source_sub_value" TEXT,
    "status" "HireCandidateRequisitionStatus" NOT NULL DEFAULT 'sourced',
    "application_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resume_shared_to_client_date" TIMESTAMP(3),
    "owner_membership_id" TEXT,
    "on_hold_due_to_requirement" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_candidate_requisitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_selections" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "candidate_requisition_id" TEXT NOT NULL,
    "decision" "HireSelectionDecision" NOT NULL DEFAULT 'recommended',
    "client_confirmation_status" "HireSelectionClientConfirmationStatus" NOT NULL DEFAULT 'not_required',
    "recommended_comp_monthly_inr" DECIMAL(12,2),
    "recommendation_remarks" TEXT,
    "recommended_by_membership_id" TEXT,
    "recommended_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approved_by_membership_id" TEXT,
    "approved_at" TIMESTAMP(3),
    "not_approved_at" TIMESTAMP(3),
    "decision_remarks" TEXT,
    "client_confirmed_at" TIMESTAMP(3),
    "client_confirmation_remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_selections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_offers" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "candidate_requisition_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "HireOfferStatus" NOT NULL DEFAULT 'draft',
    "candidate_comp_monthly_inr" DECIMAL(12,2),
    "candidate_annual_ctc_inr" DECIMAL(14,2),
    "client_billing_rate_monthly_inr" DECIMAL(12,2),
    "joining_date" TIMESTAMP(3),
    "expiry_at" TIMESTAMP(3),
    "release_remarks" TEXT,
    "approval_remarks" TEXT,
    "response_remarks" TEXT,
    "revision_reason" TEXT,
    "decline_reason_id" TEXT,
    "created_by_membership_id" TEXT,
    "approved_by_membership_id" TEXT,
    "released_by_membership_id" TEXT,
    "responded_by_membership_id" TEXT,
    "approved_at" TIMESTAMP(3),
    "released_at" TIMESTAMP(3),
    "responded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_onboarding_cases" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "candidate_requisition_id" TEXT NOT NULL,
    "offer_id" TEXT NOT NULL,
    "employee_category" TEXT NOT NULL,
    "track" "HireOnboardingTrack" NOT NULL,
    "overall_status" "HireOnboardingCaseStatus" NOT NULL DEFAULT 'initiated',
    "employee_id" TEXT,
    "placement_id" TEXT,
    "started_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_onboarding_cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_prejoining" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "onboarding_case_id" TEXT NOT NULL,
    "confirmed_joining_date" TIMESTAMP(3),
    "checklist_ref" TEXT,
    "bgv_required" BOOLEAN NOT NULL DEFAULT false,
    "bgv_vendor" TEXT,
    "bgv_status" "HireBgvStatus" NOT NULL DEFAULT 'not_required',
    "bgv_tat_days" INTEGER,
    "reminder_schedule" JSONB NOT NULL DEFAULT '[]',
    "deferral_history" JSONB NOT NULL DEFAULT '[]',
    "withdrawn_reason_id" TEXT,
    "status" "HirePrejoiningStatus" NOT NULL DEFAULT 'initiated',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_prejoining_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_onboarding_documents" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "onboarding_case_id" TEXT NOT NULL,
    "document_type_id" TEXT NOT NULL,
    "requirement_level" "HireDocumentRequirementLevel" NOT NULL,
    "document_ref" TEXT,
    "original_file_name" TEXT,
    "mime_type" TEXT,
    "file_size_bytes" INTEGER,
    "document_number" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "verification_status" "HireOnboardingDocumentVerificationStatus" NOT NULL DEFAULT 'pending_upload',
    "verified_by_membership_id" TEXT,
    "rejection_remark" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_onboarding_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_joinings" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "onboarding_case_id" TEXT NOT NULL,
    "employee_id" TEXT,
    "joining_date" TIMESTAMP(3) NOT NULL,
    "generated_letter_refs" JSONB NOT NULL DEFAULT '[]',
    "nda_acknowledged_at" TIMESTAMP(3),
    "policy_acknowledgements" JSONB NOT NULL DEFAULT '[]',
    "payroll_enrollment_triggered" BOOLEAN NOT NULL DEFAULT false,
    "client_issued_employee_id" TEXT,
    "client_issued_email" TEXT,
    "placement_fee_event_id" TEXT,
    "replacement_guarantee_start_date" TIMESTAMP(3),
    "no_show_grace_days" INTEGER NOT NULL DEFAULT 3,
    "status" "HireJoiningStatus" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_joinings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_placements" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "candidate_requisition_id" TEXT NOT NULL,
    "offer_id" TEXT NOT NULL,
    "employee_id" TEXT,
    "client_id" TEXT NOT NULL,
    "placement_type" "HireCommercialModel" NOT NULL,
    "payroll_relationship" "HirePayrollRelationship" NOT NULL,
    "placement_date" TIMESTAMP(3) NOT NULL,
    "replacement_guarantee_start_date" TIMESTAMP(3),
    "replacement_guarantee_days" INTEGER,
    "recruiter_partner_commission_split" JSONB,
    "status" "HirePlacementStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_placements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_contracts" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "placement_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "current_term_id" TEXT,
    "client_billing_rate_monthly_inr" DECIMAL(12,2),
    "candidate_cost_monthly_inr" DECIMAL(12,2),
    "overhead_percent" DECIMAL(5,2),
    "conversion_eligible" BOOLEAN NOT NULL DEFAULT false,
    "window_basis" TEXT,
    "window_days" INTEGER,
    "fee_basis" TEXT,
    "fee_value" DECIMAL(12,2),
    "billing_cycle_day" INTEGER,
    "last_working_day" TIMESTAMP(3),
    "status" "HireContractStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_contract_terms" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "contract_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3),
    "client_billing_rate_monthly_inr" DECIMAL(12,2),
    "candidate_cost_monthly_inr" DECIMAL(12,2),
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_contract_terms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_conversion_events" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "contract_id" TEXT NOT NULL,
    "notified_date" TIMESTAMP(3) NOT NULL,
    "window_end_date" TIMESTAMP(3),
    "within_window" BOOLEAN NOT NULL DEFAULT false,
    "fee_event_id" TEXT,
    "fee_basis" TEXT,
    "fee_value_computed_inr" DECIMAL(12,2),
    "transition_date" TIMESTAMP(3),
    "new_payroll_relationship" "HirePayrollRelationship" NOT NULL,
    "conversion_letter_ref" TEXT,
    "status" "HireConversionStatus" NOT NULL DEFAULT 'notified',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_conversion_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_fee_events" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "fee_type_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "placement_id" TEXT NOT NULL,
    "contract_id" TEXT,
    "conversion_event_id" TEXT,
    "source_trigger" "HireFeeSourceTrigger" NOT NULL,
    "period_start" TIMESTAMP(3),
    "period_end" TIMESTAMP(3),
    "basis" "HireFeeBasis" NOT NULL,
    "computed_amount_inr" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" "HireFeeEventStatus" NOT NULL DEFAULT 'pending',
    "idempotency_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_fee_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_invoices" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "invoice_number" TEXT NOT NULL,
    "invoice_date" TIMESTAMP(3) NOT NULL,
    "due_date" TIMESTAMP(3) NOT NULL,
    "subtotal_inr" DECIMAL(12,2) NOT NULL,
    "gst_split_kind" "HireGstSplitKind" NOT NULL,
    "cgst_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "sgst_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "igst_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "tds_section" TEXT,
    "tds_amount_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_inr" DECIMAL(12,2) NOT NULL,
    "balance_inr" DECIMAL(12,2) NOT NULL,
    "status" "HireInvoiceStatus" NOT NULL DEFAULT 'draft',
    "created_by_membership_id" TEXT,
    "approved_by_membership_id" TEXT,
    "dispatched_at" TIMESTAMP(3),
    "pdf_ref" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_invoice_lines" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "fee_event_id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount_inr" DECIMAL(12,2) NOT NULL,
    "work_start_date" TIMESTAMP(3),
    "work_end_date" TIMESTAMP(3),
    "working_days" DECIMAL(6,2),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_invoice_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_payments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "invoice_id" TEXT NOT NULL,
    "payment_mode_id" TEXT NOT NULL,
    "amount_inr" DECIMAL(12,2) NOT NULL,
    "payment_date" TIMESTAMP(3) NOT NULL,
    "reference" TEXT,
    "tds_withheld_inr" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "recorded_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_credit_notes" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "original_invoice_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "amount_inr" DECIMAL(12,2) NOT NULL,
    "status" "HireInvoiceStatus" NOT NULL DEFAULT 'credit_note_issued',
    "created_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_credit_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_offboardings" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "placement_id" TEXT NOT NULL,
    "contract_id" TEXT,
    "employee_id" TEXT NOT NULL,
    "offboarding_reason_id" TEXT NOT NULL,
    "last_working_day" TIMESTAMP(3),
    "initiation_remarks" TEXT,
    "asset_return_checklist_ref" TEXT,
    "asset_return_complete" BOOLEAN NOT NULL DEFAULT false,
    "access_deprovision_complete" BOOLEAN NOT NULL DEFAULT false,
    "final_invoice_id" TEXT,
    "final_settlement_status" TEXT NOT NULL DEFAULT 'pending',
    "final_settlement_recorded_at" TIMESTAMP(3),
    "final_settlement_remarks" TEXT,
    "exit_interview_done" BOOLEAN NOT NULL DEFAULT false,
    "exit_interview_remarks" TEXT,
    "absconding_flag_set" BOOLEAN NOT NULL DEFAULT false,
    "replacement_guarantee_outcome" TEXT,
    "status" "HireOffboardingStatus" NOT NULL DEFAULT 'initiated',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_offboardings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exit_cases" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "exit_reason" TEXT NOT NULL,
    "resignation_date" TIMESTAMP(3),
    "notice_period_days" INTEGER,
    "notice_treatment" TEXT NOT NULL DEFAULT 'normal',
    "early_release_reason" TEXT,
    "proposed_last_working_day" TIMESTAMP(3),
    "confirmed_last_working_day" TIMESTAMP(3),
    "case_owner_membership_id" TEXT,
    "retention_outcome" TEXT,
    "retention_notes" TEXT,
    "retention_acknowledged_at" TIMESTAMP(3),
    "resignation_acceptance_sent_at" TIMESTAMP(3),
    "client_notified_at" TIMESTAMP(3),
    "client_involved" BOOLEAN NOT NULL DEFAULT false,
    "client_contact_name" TEXT,
    "client_contact_email" TEXT,
    "asset_handover_at" TIMESTAMP(3),
    "exit_interview_at" TIMESTAMP(3),
    "exit_interview_completed_at" TIMESTAMP(3),
    "exit_interview_notes" TEXT,
    "exit_process_location" TEXT,
    "status" "ExitCaseStatus" NOT NULL DEFAULT 'initiated',
    "remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exit_cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exit_documents" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "exit_case_id" TEXT NOT NULL,
    "document_type" TEXT NOT NULL,
    "file_name" TEXT,
    "file_url" TEXT,
    "storage_path" TEXT,
    "mime_type" TEXT,
    "file_size_bytes" INTEGER,
    "status" "ExitDocumentStatus" NOT NULL DEFAULT 'missing',
    "is_generated" BOOLEAN NOT NULL DEFAULT false,
    "issued_at" TIMESTAMP(3),
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exit_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exit_settlements" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "exit_case_id" TEXT NOT NULL,
    "confirmed_last_working_day" TIMESTAMP(3) NOT NULL,
    "gross_earnings_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "gross_recovery_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "net_settlement_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" "ExitSettlementStatus" NOT NULL DEFAULT 'not_started',
    "payment_date" TIMESTAMP(3),
    "payment_reference" TEXT,
    "payment_mode" TEXT,
    "cheque_number" TEXT,
    "notice_leave_adjustment_days" INTEGER NOT NULL DEFAULT 0,
    "leave_encashment_days" INTEGER NOT NULL DEFAULT 0,
    "approved_at" TIMESTAMP(3),
    "approved_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exit_settlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exit_settlement_adjustments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "exit_settlement_id" TEXT NOT NULL,
    "adjustment_type" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "note" TEXT NOT NULL,
    "created_by_membership_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exit_settlement_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exit_clearances" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "exit_case_id" TEXT NOT NULL,
    "status" "ExitClearanceStatus" NOT NULL DEFAULT 'not_started',
    "blocked_reason" TEXT,
    "completed_at" TIMESTAMP(3),
    "completed_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exit_clearances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exit_clearance_assets" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "exit_clearance_id" TEXT NOT NULL,
    "allocation_id" TEXT NOT NULL,
    "is_mandatory" BOOLEAN NOT NULL DEFAULT true,
    "status" "ExitClearanceStatus" NOT NULL DEFAULT 'not_started',
    "recovery_note" TEXT,
    "recovered_at" TIMESTAMP(3),
    "recovered_by_membership_id" TEXT,
    "document_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exit_clearance_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exit_clearance_departments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "exit_clearance_id" TEXT NOT NULL,
    "department_key" TEXT NOT NULL,
    "status" "ExitClearanceStatus" NOT NULL DEFAULT 'not_started',
    "note" TEXT,
    "completed_at" TIMESTAMP(3),
    "completed_by_membership_id" TEXT,
    "document_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exit_clearance_departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exit_clearance_access" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "exit_clearance_id" TEXT NOT NULL,
    "system_key" TEXT NOT NULL,
    "is_mandatory" BOOLEAN NOT NULL DEFAULT true,
    "status" "ExitClearanceStatus" NOT NULL DEFAULT 'not_started',
    "note" TEXT,
    "completed_at" TIMESTAMP(3),
    "completed_by_membership_id" TEXT,
    "document_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exit_clearance_access_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exit_clearance_evidence" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "document_id" TEXT,
    "file_name" TEXT,
    "file_url" TEXT,
    "storage_path" TEXT,
    "mime_type" TEXT,
    "file_size_bytes" INTEGER,
    "asset_id" TEXT,
    "department_id" TEXT,
    "access_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "exit_clearance_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exit_case_notes" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "exit_case_id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "author_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "exit_case_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_inductions" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "onboarding_case_id" TEXT NOT NULL,
    "induction_type" "HireInductionType" NOT NULL,
    "scheduled_at" TIMESTAMP(3),
    "attendance_status" "HireInductionAttendanceStatus" NOT NULL DEFAULT 'pending',
    "feedback" TEXT,
    "status" "HireInductionStatus" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_inductions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_asset_allocations" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "onboarding_case_id" TEXT NOT NULL,
    "asset_access_type_id" TEXT NOT NULL,
    "provided_by" "HireAssetProvidedBy" NOT NULL,
    "asset_ref" TEXT,
    "issued_at" TIMESTAMP(3),
    "acknowledged_at" TIMESTAMP(3),
    "status" "HireAssetAllocationStatus" NOT NULL DEFAULT 'requested',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_asset_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_onboarding_completions" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "onboarding_case_id" TEXT NOT NULL,
    "mandatory_docs_complete" BOOLEAN NOT NULL DEFAULT false,
    "joined_complete" BOOLEAN NOT NULL DEFAULT false,
    "induction_complete" BOOLEAN NOT NULL DEFAULT false,
    "assets_acknowledged" BOOLEAN NOT NULL DEFAULT false,
    "manager_or_spoc_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "hr_closed" BOOLEAN NOT NULL DEFAULT false,
    "status" "HireOnboardingCompletionStatus" NOT NULL DEFAULT 'in_progress',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_onboarding_completions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_candidate_submissions" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "candidate_requisition_id" TEXT NOT NULL,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submitted_by_membership_id" TEXT,
    "client_contact_id" TEXT,
    "external_portal_submitted" BOOLEAN NOT NULL DEFAULT false,
    "external_portal_reference" TEXT,
    "external_portal_submitted_at" TIMESTAMP(3),
    "fourth_day_follow_up_at" TIMESTAMP(3),
    "eighth_day_follow_up_at" TIMESTAMP(3),
    "next_follow_up_at" TIMESTAMP(3),
    "client_feedback" TEXT,
    "client_feedback_at" TIMESTAMP(3),
    "candidate_feedback" TEXT,
    "candidate_feedback_at" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'submitted',
    "remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_candidate_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_screenings" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "candidate_requisition_id" TEXT NOT NULL,
    "screening_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "screened_by_membership_id" TEXT,
    "score" INTEGER NOT NULL,
    "confirmed_ctc_monthly_inr" DECIMAL(12,2),
    "confirmed_notice_period_id" TEXT,
    "confirmed_availability_date" TIMESTAMP(3),
    "confirmed_availability_end_date" TIMESTAMP(3),
    "skill_fit" TEXT,
    "location_fit" TEXT,
    "shift_fit" TEXT,
    "outcome" "HireScreeningOutcome" NOT NULL,
    "reason_id" TEXT,
    "remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_screenings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_interview_rounds" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "candidate_requisition_id" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "round_type_id" TEXT NOT NULL,
    "conductor" "HireRoundConductor" NOT NULL,
    "scheduled_at" TIMESTAMP(3),
    "mode_id" TEXT,
    "mode_link_or_venue" TEXT,
    "internal_interviewer_membership_ids" JSONB NOT NULL DEFAULT '[]',
    "client_panel_contact_ids" JSONB NOT NULL DEFAULT '[]',
    "status" "HireInterviewRoundStatus" NOT NULL DEFAULT 'awaiting_schedule',
    "outcome_reason_id" TEXT,
    "rating" INTEGER,
    "panel_or_client_feedback" TEXT,
    "candidate_experience_feedback" TEXT,
    "client_feedback_date" TIMESTAMP(3),
    "external_portal_submitted" BOOLEAN NOT NULL DEFAULT false,
    "external_portal_reference" TEXT,
    "external_portal_submitted_date" TIMESTAMP(3),
    "follow_up_date" TIMESTAMP(3),
    "reschedule_history" JSONB NOT NULL DEFAULT '[]',
    "scheduled_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_interview_rounds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_cities" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "system_seeded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_cities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_designations" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "role_family" TEXT NOT NULL,
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "system_seeded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_designations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_roles" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "role_family_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "system_seeded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_skills" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "family" TEXT,
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "system_seeded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_skills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_internal_departments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "system_seeded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_internal_departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_source_channels" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "sub_field_kind" TEXT,
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "system_seeded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_source_channels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_notice_periods" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "approx_days" INTEGER,
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "system_seeded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_notice_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_round_types" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "system_seeded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_round_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_interview_modes" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "extra_field_kind" TEXT,
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "system_seeded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_interview_modes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_reasons" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "reason_kind" "HireReasonKind" NOT NULL,
    "note_required" BOOLEAN NOT NULL DEFAULT false,
    "behavior_flags" JSONB NOT NULL DEFAULT '{}',
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "system_seeded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_reasons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_document_types" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "validation_kind" TEXT,
    "supports_versions" BOOLEAN NOT NULL DEFAULT true,
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "system_seeded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_document_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_letter_templates" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "category_variant" TEXT,
    "body_template" TEXT NOT NULL,
    "merge_fields" JSONB NOT NULL DEFAULT '[]',
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "system_seeded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_letter_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_asset_access_types" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "default_provided_by" TEXT,
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "system_seeded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_asset_access_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_fee_types" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "calc_rule_ref" TEXT,
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "system_seeded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_fee_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_tax_configs" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "gst_rate" DECIMAL(5,2) NOT NULL,
    "gst_split_kind" TEXT NOT NULL,
    "tds_section" TEXT,
    "tds_rate" DECIMAL(5,2),
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "system_seeded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_tax_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hire_payment_modes" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "status" "HireMasterStatus" NOT NULL DEFAULT 'active',
    "system_seeded" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hire_payment_modes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_admins" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "status" "PlatformAdminStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_admins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employees" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "membership_id" TEXT,
    "department_id" TEXT,
    "office_id" TEXT,
    "job_title_id" TEXT,
    "employee_band_id" TEXT,
    "access_role" "MembershipRole",
    "allow_password_login" BOOLEAN NOT NULL DEFAULT false,
    "allow_google_login" BOOLEAN NOT NULL DEFAULT false,
    "allow_microsoft_login" BOOLEAN NOT NULL DEFAULT false,
    "name_prefix" "EmployeeNamePrefix",
    "first_name" TEXT,
    "last_name" TEXT,
    "employee_code" TEXT,
    "display_name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "profile_photo_url" TEXT,
    "profile_photo_storage_path" TEXT,
    "profile_photo_updated_at" TIMESTAMP(3),
    "joining_company_name" TEXT,
    "designation" TEXT,
    "employee_status" "EmployeeProfileStatus" NOT NULL DEFAULT 'active',
    "employment_status" "EmploymentStatus" NOT NULL DEFAULT 'active',
    "employment_type" "EmploymentType" NOT NULL DEFAULT 'full_time',
    "join_date" TIMESTAMP(3),
    "work_mode" "EmployeeWorkMode",
    "standard_working_days" INTEGER,
    "planned_confirmation_date" TIMESTAMP(3),
    "actual_confirmation_date" TIMESTAMP(3),
    "one_year_completion_date" TIMESTAMP(3),
    "one_year_salary_revision_date" TIMESTAMP(3),
    "office" TEXT,
    "line_manager_name" TEXT,
    "manager_employee_id" TEXT,
    "timezone" TEXT,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_rejoin_chains" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "current_employee_id" TEXT NOT NULL,
    "previous_employee_id" TEXT NOT NULL,
    "current_membership_id" TEXT,
    "previous_membership_id" TEXT,
    "confirmed_by_membership_id" TEXT,
    "rejoin_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_rejoin_chains_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "entity_type" TEXT,
    "entity_id" TEXT,
    "action_url" TEXT,
    "channel_record" JSONB,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_recipients" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "notification_id" TEXT NOT NULL,
    "membership_id" TEXT NOT NULL,
    "employee_id" TEXT,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_preferences" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "in_app_enabled" BOOLEAN NOT NULL DEFAULT true,
    "email_enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_devices" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "membership_id" TEXT NOT NULL,
    "employee_id" TEXT,
    "token" TEXT NOT NULL,
    "platform" TEXT,
    "origin" TEXT,
    "user_agent" TEXT,
    "disabled_at" TIMESTAMP(3),
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "push_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "birthday_wishes" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "celebration_type" "CelebrationType" NOT NULL DEFAULT 'birthday',
    "recipient_employee_id" TEXT NOT NULL,
    "sender_employee_id" TEXT NOT NULL,
    "sender_membership_id" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "celebration_date" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "birthday_wishes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_celebration_assets" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "asset_type" "CelebrationAssetType" NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "file_size" INTEGER NOT NULL,
    "file_url" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "uploaded_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_celebration_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "celebration_events" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "event_type" "CelebrationEventType" NOT NULL DEFAULT 'other',
    "description" TEXT,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3),
    "audience_scope" "CelebrationEventAudienceScope" NOT NULL DEFAULT 'company',
    "department_id" TEXT,
    "office_id" TEXT,
    "created_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "celebration_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcements" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "content_html" TEXT NOT NULL,
    "content_text" TEXT NOT NULL,
    "announcement_type" "AnnouncementType" NOT NULL,
    "custom_type_label" TEXT,
    "status" "AnnouncementStatus" NOT NULL DEFAULT 'draft',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "publish_at" TIMESTAMP(3),
    "published_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "banner_image_url" TEXT,
    "banner_storage_path" TEXT,
    "created_by_membership_id" TEXT NOT NULL,
    "updated_by_membership_id" TEXT,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement_attachments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "announcement_id" TEXT NOT NULL,
    "uploaded_by_membership_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "mime_type" TEXT,
    "file_size_bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement_audiences" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "announcement_id" TEXT NOT NULL,
    "audience_type" "AnnouncementAudienceType" NOT NULL,
    "department_id" TEXT,
    "job_title_id" TEXT,
    "manager_employee_id" TEXT,
    "office_id" TEXT,
    "employee_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_audiences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement_read_statuses" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "announcement_id" TEXT NOT NULL,
    "membership_id" TEXT NOT NULL,
    "employee_id" TEXT,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "announcement_read_statuses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement_activities" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "announcement_id" TEXT NOT NULL,
    "actor_membership_id" TEXT NOT NULL,
    "actor_employee_id" TEXT,
    "event_type" "AnnouncementActivityEventType" NOT NULL,
    "event_label" TEXT NOT NULL,
    "old_value_json" JSONB,
    "new_value_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "helpdesk_settings" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "ticket_prefix" TEXT NOT NULL DEFAULT 'HDT',
    "next_ticket_sequence" INTEGER NOT NULL DEFAULT 1,
    "notify_line_manager_default" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "helpdesk_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "helpdesk_categories" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "helpdesk_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "helpdesk_tickets" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "ticket_number" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "created_by_membership_id" TEXT NOT NULL,
    "created_by_employee_id" TEXT,
    "line_manager_membership_id" TEXT,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" "HelpdeskStatus" NOT NULL DEFAULT 'new',
    "priority" "HelpdeskPriority" NOT NULL DEFAULT 'medium',
    "closed_at" TIMESTAMP(3),
    "closed_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "helpdesk_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "helpdesk_ticket_replies" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "author_membership_id" TEXT NOT NULL,
    "author_employee_id" TEXT,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "helpdesk_ticket_replies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "helpdesk_ticket_attachments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "reply_id" TEXT,
    "uploaded_by_membership_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "mime_type" TEXT,
    "file_size_bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "helpdesk_ticket_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "helpdesk_ticket_activities" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "ticket_id" TEXT NOT NULL,
    "actor_membership_id" TEXT NOT NULL,
    "actor_employee_id" TEXT,
    "event_type" "HelpdeskTicketActivityEventType" NOT NULL,
    "event_label" TEXT NOT NULL,
    "event_payload_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "helpdesk_ticket_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_categories" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category_color" TEXT NOT NULL DEFAULT '#ffffff',
    "category_type" "WorkCategoryType" NOT NULL DEFAULT 'work',
    "description" TEXT,
    "share_with_direct_reports" BOOLEAN NOT NULL DEFAULT false,
    "status" "WorkCategoryStatus" NOT NULL DEFAULT 'active',
    "created_by_membership_id" TEXT NOT NULL,
    "created_by_employee_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "archived_at" TIMESTAMP(3),
    "workspace_project_id" TEXT,

    CONSTRAINT "workspace_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_tasks" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "category_id" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "assignee_employee_id" TEXT,
    "assignee_membership_id" TEXT,
    "assigned_by_membership_id" TEXT NOT NULL,
    "due_date" TIMESTAMP(3),
    "estimated_minutes" INTEGER,
    "priority" "WorkTaskPriority" NOT NULL DEFAULT 'medium',
    "status" "WorkTaskStatus" NOT NULL DEFAULT 'pending',
    "task_type" "WorkTaskType" NOT NULL DEFAULT 'normal',
    "bucket_status" "WorkTaskBucketStatus",
    "originated_from_bucket" BOOLEAN NOT NULL DEFAULT false,
    "created_by_membership_id" TEXT NOT NULL,
    "created_by_employee_id" TEXT NOT NULL,
    "start_date" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "archived_at" TIMESTAMP(3),
    "workspace_project_id" TEXT,

    CONSTRAINT "workspace_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_task_reviews" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "cycle_number" INTEGER NOT NULL,
    "reviewer_employee_id" TEXT NOT NULL,
    "reviewer_membership_id" TEXT NOT NULL,
    "submitted_by_employee_id" TEXT NOT NULL,
    "submitted_by_membership_id" TEXT NOT NULL,
    "submission_note" TEXT,
    "status" "WorkTaskReviewStatus" NOT NULL DEFAULT 'open',
    "decision_note" TEXT,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workspace_task_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_task_review_comments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "review_id" TEXT NOT NULL,
    "author_employee_id" TEXT NOT NULL,
    "author_membership_id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workspace_task_review_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_time_logs" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "membership_id" TEXT NOT NULL,
    "log_date" TIMESTAMP(3) NOT NULL,
    "minutes_spent" INTEGER NOT NULL,
    "notes" TEXT,
    "edit_window_days" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workspace_time_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_activity_events" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "category_id" TEXT,
    "task_id" TEXT,
    "actor_membership_id" TEXT NOT NULL,
    "actor_employee_id" TEXT,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "workspace_project_id" TEXT,

    CONSTRAINT "workspace_activity_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scrum_settings" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "project_creator_policy" "ScrumProjectCreatorPolicy" NOT NULL DEFAULT 'managers_and_tenant_admins',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scrum_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scrum_projects" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "project_key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" "ScrumProjectStatus" NOT NULL DEFAULT 'active',
    "sprint_duration_weeks" INTEGER NOT NULL DEFAULT 2,
    "story_point_scale" "ScrumStoryPointScale" NOT NULL DEFAULT 'fibonacci',
    "definition_of_done" JSONB NOT NULL DEFAULT '[]',
    "working_days" JSONB NOT NULL DEFAULT '[]',
    "default_hours_per_day" DOUBLE PRECISION NOT NULL DEFAULT 8,
    "created_by_membership_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "archived_at" TIMESTAMP(3),

    CONSTRAINT "scrum_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scrum_project_members" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "membership_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "role" "ScrumProjectRole" NOT NULL,
    "allocation_percent" INTEGER NOT NULL DEFAULT 100,
    "hours_per_day" DOUBLE PRECISION NOT NULL DEFAULT 8,
    "status" "ScrumProjectMemberStatus" NOT NULL DEFAULT 'active',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removed_at" TIMESTAMP(3),

    CONSTRAINT "scrum_project_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scrum_epics" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "start_date" TIMESTAMP(3),
    "target_date" TIMESTAMP(3),
    "status" "ScrumEpicStatus" NOT NULL DEFAULT 'planning',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scrum_epics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scrum_sprints" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "sprint_number" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "goal" TEXT NOT NULL,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3) NOT NULL,
    "status" "ScrumSprintStatus" NOT NULL DEFAULT 'planned',
    "capacity_hours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "committed_points" INTEGER NOT NULL DEFAULT 0,
    "completed_points" INTEGER NOT NULL DEFAULT 0,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scrum_sprints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scrum_stories" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "epic_id" TEXT,
    "sprint_id" TEXT,
    "story_key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "story_type" "ScrumStoryType" NOT NULL DEFAULT 'user_story',
    "priority" "ScrumPriority" NOT NULL DEFAULT 'medium',
    "story_points" INTEGER,
    "status" "ScrumStoryStatus" NOT NULL DEFAULT 'backlog',
    "acceptance_criteria" JSONB NOT NULL DEFAULT '[]',
    "labels" JSONB NOT NULL DEFAULT '[]',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "assigned_project_member_id" TEXT,
    "created_by_membership_id" TEXT NOT NULL,
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scrum_stories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scrum_story_attachments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "story_id" TEXT NOT NULL,
    "uploaded_by_membership_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "mime_type" TEXT,
    "file_size_bytes" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scrum_story_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scrum_tasks" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "story_id" TEXT NOT NULL,
    "parent_task_id" TEXT,
    "task_key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "task_type" "ScrumTaskType" NOT NULL DEFAULT 'development',
    "status" "ScrumTaskStatus" NOT NULL DEFAULT 'to_do',
    "assignee_project_member_id" TEXT,
    "original_estimate_hours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "remaining_estimate_hours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "time_logged_hours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "priority" "ScrumPriority" NOT NULL DEFAULT 'medium',
    "due_date" TIMESTAMP(3),
    "is_blocked" BOOLEAN NOT NULL DEFAULT false,
    "blocker_description" TEXT,
    "created_by_membership_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scrum_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scrum_story_comments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "story_id" TEXT NOT NULL,
    "author_membership_id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scrum_story_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scrum_task_comments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "author_membership_id" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scrum_task_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scrum_task_links" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "source_task_id" TEXT NOT NULL,
    "target_task_id" TEXT NOT NULL,
    "link_type" "ScrumTaskLinkType" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scrum_task_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scrum_time_logs" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "project_member_id" TEXT NOT NULL,
    "membership_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "hours" DOUBLE PRECISION NOT NULL,
    "log_date" TIMESTAMP(3) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scrum_time_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scrum_activity_events" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "actor_membership_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scrum_activity_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_statutory_details" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "pan_number" TEXT,
    "aadhaar_number" TEXT,
    "uan_number" TEXT,
    "esic_number" TEXT,
    "eps_account_number" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_statutory_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_bank_details" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "bank_name" TEXT,
    "bank_ifsc_code" TEXT,
    "bank_account_number" TEXT,
    "account_holder_name" TEXT,
    "bank_branch" TEXT,
    "cancelled_cheque_file_name" TEXT,
    "cancelled_cheque_file_url" TEXT,
    "cancelled_cheque_storage_path" TEXT,
    "cancelled_cheque_mime_type" TEXT,
    "cancelled_cheque_file_size_bytes" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_bank_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_personal_details" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "date_of_birth" TIMESTAMP(3),
    "gender" "EmployeeGender",
    "phone" TEXT,
    "personal_email" TEXT,
    "current_address_street_name" TEXT,
    "current_address_landmark" TEXT,
    "current_address_city" TEXT,
    "current_address_district" TEXT,
    "current_address_state" TEXT,
    "current_address_postal_code" TEXT,
    "current_address_country" TEXT,
    "commute_address_street_name" TEXT,
    "commute_address_landmark" TEXT,
    "commute_address_city" TEXT,
    "commute_address_district" TEXT,
    "commute_address_state" TEXT,
    "commute_address_postal_code" TEXT,
    "commute_address_country" TEXT,
    "commute_address_same_as_current" BOOLEAN NOT NULL DEFAULT true,
    "parent_guardian_name" TEXT,
    "parent_guardian_phone" TEXT,
    "parent_guardian_date_of_birth" TIMESTAMP(3),
    "second_parent_guardian_name" TEXT,
    "second_parent_guardian_phone" TEXT,
    "second_parent_guardian_date_of_birth" TIMESTAMP(3),
    "marital_status" TEXT,
    "spouse_name" TEXT,
    "spouse_contact_number" TEXT,
    "spouse_date_of_birth" TIMESTAMP(3),
    "marriage_anniversary_date" TIMESTAMP(3),
    "professional_references" JSONB,
    "blood_group" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_personal_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_health_details" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "medical_contact_person_name" TEXT,
    "emergency_medical_contact_number" TEXT,
    "medical_conditions" TEXT,
    "allergies" TEXT,
    "current_medications_or_supplements" TEXT,
    "past_surgeries_or_procedures" TEXT,
    "mental_health_history" TEXT,
    "immunization_status" TEXT,
    "tobacco_use" TEXT,
    "tobacco_frequency_type" TEXT,
    "alcohol_use" TEXT,
    "alcohol_frequency_quantity" TEXT,
    "exercise_frequency" TEXT,
    "exercise_routine_details" TEXT,
    "wake_up_time" TEXT,
    "sleep_time" TEXT,
    "medical_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_health_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_exit_details" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "resignation_date" TIMESTAMP(3),
    "last_working_day" TIMESTAMP(3),
    "full_and_final_settlement_date" TIMESTAMP(3),
    "experience_letter_serial_number" TEXT,
    "relieving_letter_serial_number" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_exit_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_document_categories" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "status" "EmployeeDocumentCategoryStatus" NOT NULL DEFAULT 'active',
    "visible_to_employee_by_default" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_document_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_documents" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "category_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "file_name" TEXT,
    "file_url" TEXT NOT NULL,
    "mime_type" TEXT,
    "notes" TEXT,
    "visible_to_employee" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "acknowledgement_required" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_document_acknowledgements" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "document_id" TEXT NOT NULL,
    "document_version" INTEGER NOT NULL,
    "acknowledged_by_membership_id" TEXT NOT NULL,
    "statement_snapshot" TEXT NOT NULL,
    "acknowledged_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_document_acknowledgements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_document_events" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "document_id" TEXT NOT NULL,
    "event_type" "EmployeeDocumentEventType" NOT NULL,
    "event_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_membership_id" TEXT NOT NULL,
    "payload_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_document_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_document_attachments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "document_id" TEXT NOT NULL,
    "file_name" TEXT,
    "file_url" TEXT NOT NULL,
    "storage_path" TEXT,
    "mime_type" TEXT,
    "file_size_bytes" INTEGER,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_document_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_payslips" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "pay_month" INTEGER NOT NULL,
    "pay_year" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "file_name" TEXT,
    "file_url" TEXT NOT NULL,
    "visible_to_employee" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_payslips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_periods" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "period_label" TEXT NOT NULL,
    "period_year" INTEGER NOT NULL,
    "period_month" INTEGER NOT NULL,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3) NOT NULL,
    "status" "PayrollPeriodStatus" NOT NULL DEFAULT 'open',
    "attendance_frozen_at" TIMESTAMP(3),
    "variable_input_frozen_at" TIMESTAMP(3),
    "has_stored_attendance_grid" BOOLEAN NOT NULL DEFAULT false,
    "finalized_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payroll_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salary_components" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "component_type" "SalaryComponentType" NOT NULL,
    "calculation_mode" "SalaryCalculationMode" NOT NULL,
    "input_behavior" "SalaryInputBehavior",
    "is_taxable" BOOLEAN NOT NULL DEFAULT false,
    "is_proratable" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "salary_components_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salary_structures" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "proration_method" "SalaryProrationMethod" NOT NULL DEFAULT 'working_days',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "salary_structures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salary_structure_components" (
    "id" TEXT NOT NULL,
    "salary_structure_id" TEXT NOT NULL,
    "salary_component_id" TEXT NOT NULL,
    "amount_or_percent" DECIMAL(12,2) NOT NULL,
    "value_mode" "SalaryStructureValueMode" NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "salary_structure_components_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_salary_assignments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "salary_structure_id" TEXT NOT NULL,
    "effective_from" TIMESTAMP(3) NOT NULL,
    "effective_to" TIMESTAMP(3),
    "monthly_ctc" DECIMAL(12,2),
    "monthly_gross" DECIMAL(12,2) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "supersedes_assignment_id" TEXT,
    "band_snapshot_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_salary_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_salary_assignment_recurring_values" (
    "id" TEXT NOT NULL,
    "employee_salary_assignment_id" TEXT NOT NULL,
    "salary_component_id" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_salary_assignment_recurring_values_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_runs" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "payroll_period_id" TEXT NOT NULL,
    "status" "PayrollRunStatus" NOT NULL DEFAULT 'draft',
    "run_type" TEXT NOT NULL DEFAULT 'monthly',
    "created_by_membership_id" TEXT NOT NULL,
    "reviewed_by_membership_id" TEXT,
    "finalized_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payroll_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_run_employees" (
    "id" TEXT NOT NULL,
    "payroll_run_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "attendance_summary_json" JSONB NOT NULL,
    "calculation_summary_json" JSONB,
    "earnings_total" DECIMAL(12,2) NOT NULL,
    "deductions_total" DECIMAL(12,2) NOT NULL,
    "net_pay" DECIMAL(12,2) NOT NULL,
    "status" "PayrollRunEmployeeStatus" NOT NULL DEFAULT 'calculated',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "tenantId" TEXT,

    CONSTRAINT "payroll_run_employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_inputs" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "payroll_period_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "input_type" TEXT NOT NULL,
    "amount_or_value" DECIMAL(12,2) NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payroll_inputs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payslips" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "payroll_period_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "payroll_run_employee_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "file_name" TEXT,
    "file_url" TEXT,
    "gross_earnings" DECIMAL(12,2) NOT NULL,
    "total_deductions" DECIMAL(12,2) NOT NULL,
    "net_pay" DECIMAL(12,2) NOT NULL,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payslips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_documents" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "file_name" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "mime_type" TEXT,
    "file_size_bytes" INTEGER NOT NULL,
    "visible_to_employee" BOOLEAN NOT NULL DEFAULT true,
    "created_by_membership_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "archived_at" TIMESTAMP(3),

    CONSTRAINT "tenant_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_document_versions" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "tenant_document_id" TEXT NOT NULL,
    "version_number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "file_name" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "mime_type" TEXT,
    "file_size_bytes" INTEGER NOT NULL,
    "visible_to_employee" BOOLEAN NOT NULL,
    "created_by_membership_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_document_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_categories" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "category_name" TEXT NOT NULL,
    "category_code" TEXT NOT NULL,
    "generation_template" TEXT NOT NULL,
    "counter_next_value" INTEGER NOT NULL DEFAULT 1,
    "counter_padding" INTEGER NOT NULL DEFAULT 4,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "asset_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assets" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "asset_tag" TEXT,
    "asset_name" TEXT NOT NULL,
    "item_type" TEXT,
    "asset_category_id" TEXT,
    "asset_category" TEXT NOT NULL,
    "asset_code" TEXT NOT NULL,
    "ownership" "AssetOwnership" NOT NULL DEFAULT 'company',
    "serial_number" TEXT,
    "current_user_display_name" TEXT,
    "previous_user_display_name" TEXT,
    "manufacturer" TEXT,
    "model" TEXT,
    "color" TEXT,
    "contents" TEXT,
    "specifications" TEXT,
    "condition_status" "AssetConditionStatus" NOT NULL DEFAULT 'unknown',
    "purchase_or_rental_price" DECIMAL(12,2),
    "warranty_cost" DECIMAL(12,2),
    "is_warranty" BOOLEAN NOT NULL DEFAULT false,
    "warranty_due_date" TIMESTAMP(3),
    "is_rental" BOOLEAN NOT NULL DEFAULT false,
    "rental_vendor_id" TEXT,
    "rental_start_date" TIMESTAMP(3),
    "rental_end_date" TIMESTAMP(3),
    "rental_billing_cycle" "AssetBillingCycle",
    "rental_amount" DECIMAL(12,2),
    "is_amc" BOOLEAN NOT NULL DEFAULT false,
    "amc_vendor_id" TEXT,
    "amc_start_date" TIMESTAMP(3),
    "amc_end_date" TIMESTAMP(3),
    "amc_billing_cycle" "AssetBillingCycle",
    "amc_amount" DECIMAL(12,2),
    "order_number" TEXT,
    "vendor_id" TEXT,
    "vendor_details" TEXT,
    "remarks" TEXT,
    "assignable_to_employee" BOOLEAN NOT NULL DEFAULT true,
    "description" TEXT,
    "status" "AssetStatus" NOT NULL DEFAULT 'available',
    "procured_on" TIMESTAMP(3),
    "disposed_at" TIMESTAMP(3),
    "disposal_reason" TEXT,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendors" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "vendor_name" TEXT NOT NULL,
    "vendor_code" TEXT,
    "service_category" TEXT,
    "sub_category" TEXT,
    "owner_name" TEXT,
    "owner_number" TEXT,
    "contact_person" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "poc_phone_number" TEXT,
    "gst_number" TEXT,
    "pan" TEXT,
    "bank_account_no" TEXT,
    "account_name" TEXT,
    "ifsc_code" TEXT,
    "payment_terms" TEXT,
    "rate_card_reference" TEXT,
    "tds_percentage_applicable" DECIMAL(5,2),
    "billing_address" TEXT,
    "current_city" TEXT,
    "service_location" TEXT,
    "established_year" INTEGER,
    "vendor_rating" INTEGER,
    "introduced_by" TEXT,
    "address_line_1" TEXT,
    "address_line_2" TEXT,
    "city" TEXT,
    "state" TEXT,
    "postal_code" TEXT,
    "country" TEXT,
    "tax_id" TEXT,
    "website" TEXT,
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vendors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_items" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "item_name" TEXT NOT NULL,
    "item_code" TEXT NOT NULL,
    "active_item_code" TEXT,
    "category" TEXT NOT NULL,
    "unit_of_measure" TEXT NOT NULL,
    "current_quantity" INTEGER NOT NULL DEFAULT 0,
    "minimum_threshold" INTEGER NOT NULL DEFAULT 0,
    "reorder_quantity" INTEGER,
    "storage_location" TEXT,
    "vendor_id" TEXT,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inventory_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_transactions" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "inventory_item_id" TEXT NOT NULL,
    "transaction_type" "InventoryTransactionType" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "balance_after" INTEGER NOT NULL,
    "transaction_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,
    "vendor_id" TEXT,
    "reference_type" TEXT,
    "reference_id" TEXT,
    "actor_membership_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_rental_contracts" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "vendor_id" TEXT,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3),
    "billing_cycle" "AssetBillingCycle" NOT NULL,
    "amount" DECIMAL(12,2),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "ended_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "asset_rental_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_amc_contracts" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "vendor_id" TEXT,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3),
    "billing_cycle" "AssetBillingCycle" NOT NULL,
    "amount" DECIMAL(12,2),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "ended_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "asset_amc_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_images" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "mime_type" TEXT,
    "file_size_bytes" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "asset_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_asset_allocations" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "allocated_by_membership_id" TEXT NOT NULL,
    "allocation_date" TIMESTAMP(3) NOT NULL,
    "expected_return_date" TIMESTAMP(3),
    "actual_return_date" TIMESTAMP(3),
    "status" "EmployeeAssetAllocationStatus" NOT NULL DEFAULT 'active',
    "replacement_of_allocation_id" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_asset_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_asset_events" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "employee_id" TEXT,
    "allocation_id" TEXT,
    "event_type" "EmployeeAssetEventType" NOT NULL,
    "event_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_membership_id" TEXT NOT NULL,
    "payload_json" JSONB,
    "idempotency_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_asset_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_asset_event_images" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_asset_event_id" TEXT NOT NULL,
    "uploaded_by_membership_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "mime_type" TEXT,
    "file_size_bytes" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_asset_event_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_maintenance_events" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "event_date" TIMESTAMP(3) NOT NULL,
    "event_type" "AssetMaintenanceEventType" NOT NULL,
    "notes" TEXT,
    "vendor_id" TEXT,
    "vendor_details" TEXT,
    "cost_amount" DECIMAL(12,2),
    "actor_membership_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_maintenance_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_maintenance_event_images" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "asset_maintenance_event_id" TEXT NOT NULL,
    "uploaded_by_membership_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "mime_type" TEXT,
    "file_size_bytes" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_maintenance_event_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_disposals" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "disposal_date" TIMESTAMP(3) NOT NULL,
    "disposal_method" TEXT NOT NULL,
    "disposal_reason" TEXT NOT NULL,
    "approved_by_membership_id" TEXT NOT NULL,
    "remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_disposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_disposal_images" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "asset_disposal_id" TEXT NOT NULL,
    "uploaded_by_membership_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_url" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "mime_type" TEXT,
    "file_size_bytes" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_disposal_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_spaces" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "asset_spaces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_space_allocations" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "asset_space_id" TEXT NOT NULL,
    "allocated_by_membership_id" TEXT NOT NULL,
    "allocation_date" TIMESTAMP(3) NOT NULL,
    "released_at" TIMESTAMP(3),
    "status" "AssetSpaceAllocationStatus" NOT NULL DEFAULT 'active',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "asset_space_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_requests" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "leave_type_id" TEXT,
    "leave_type" TEXT NOT NULL,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3) NOT NULL,
    "half_day_placement" "LeaveDayFractionPlacement" NOT NULL DEFAULT 'none',
    "reason" TEXT,
    "created_by_membership_id" TEXT,
    "is_backdated" BOOLEAN NOT NULL DEFAULT false,
    "status" "LeaveRequestStatus" NOT NULL DEFAULT 'pending',
    "manager_approval_status" "LeaveApprovalStageStatus" NOT NULL DEFAULT 'not_required',
    "manager_review_reason" TEXT,
    "manager_reviewed_by_membership_id" TEXT,
    "manager_reviewed_at" TIMESTAMP(3),
    "hr_approval_status" "LeaveApprovalStageStatus" NOT NULL DEFAULT 'not_required',
    "hr_review_reason" TEXT,
    "hr_reviewed_by_membership_id" TEXT,
    "hr_reviewed_at" TIMESTAMP(3),
    "review_reason" TEXT,
    "reviewed_by_membership_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "cancelled_by_membership_id" TEXT,
    "cancel_reason" TEXT,
    "cancel_source" "LeaveCancellationSource",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leave_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_balance_snapshots" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "bucket_id" TEXT,
    "leave_year" INTEGER NOT NULL,
    "opening_balance" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "carry_forward" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "accrued" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "reserved" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "consumed" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "released" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "correction" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "available_paid" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "calculated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leave_balance_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_balance_ledger" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "bucket_id" TEXT,
    "leave_year" INTEGER NOT NULL,
    "request_id" TEXT,
    "entry_type" "LeaveAccountingEntryType" NOT NULL,
    "amount" DECIMAL(8,2) NOT NULL,
    "paid_days" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "lop_days" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leave_balance_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_request_allocations" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "bucket_id" TEXT,
    "leave_year" INTEGER NOT NULL,
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3) NOT NULL,
    "totalDays" DECIMAL(8,2) NOT NULL,
    "paid_days" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "lop_days" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "status" "LeaveRequestAllocationStatus" NOT NULL DEFAULT 'reserved',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leave_request_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_accrual_runs" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "bucket_id" TEXT,
    "leave_year" INTEGER NOT NULL,
    "accrual_month_key" TEXT NOT NULL,
    "amount" DECIMAL(8,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'applied',
    "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leave_accrual_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_policy_settings" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "paid_leaves_per_month" DECIMAL(6,2) NOT NULL DEFAULT 2,
    "accrual_enabled" BOOLEAN NOT NULL DEFAULT true,
    "accrual_starts_after_probation" BOOLEAN NOT NULL DEFAULT true,
    "accrual_year_start_month" INTEGER NOT NULL DEFAULT 1,
    "accrual_year_start_day" INTEGER NOT NULL DEFAULT 1,
    "carry_forward_enabled" BOOLEAN NOT NULL DEFAULT false,
    "carry_forward_limit" DECIMAL(6,2),
    "yearly_balance_cap" DECIMAL(6,2),
    "probation_leave_allowed" BOOLEAN NOT NULL DEFAULT false,
    "paid_leave_during_probation" BOOLEAN NOT NULL DEFAULT false,
    "minimum_service_days_before_leave" INTEGER NOT NULL DEFAULT 0,
    "allow_loss_of_pay" BOOLEAN NOT NULL DEFAULT true,
    "warn_when_lop_applies" BOOLEAN NOT NULL DEFAULT true,
    "block_request_when_balance_zero" BOOLEAN NOT NULL DEFAULT false,
    "exclude_weekends" BOOLEAN NOT NULL DEFAULT true,
    "exclude_holidays" BOOLEAN NOT NULL DEFAULT true,
    "auto_calculate_days" BOOLEAN NOT NULL DEFAULT true,
    "sandwich_rule_enabled" BOOLEAN NOT NULL DEFAULT true,
    "sandwich_applies_to_weekends" BOOLEAN NOT NULL DEFAULT true,
    "sandwich_applies_to_holidays" BOOLEAN NOT NULL DEFAULT false,
    "sandwich_advance_notice_exemption_days" INTEGER NOT NULL DEFAULT 15,
    "sandwich_mode" "LeaveSandwichMode" NOT NULL DEFAULT 'warning_only',
    "approval_mode" "LeaveApprovalMode" NOT NULL DEFAULT 'manager_then_hr',
    "final_approval_authority" TEXT NOT NULL DEFAULT 'hr',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leave_policy_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_policy_accrual_slabs" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "start_day" INTEGER NOT NULL,
    "end_day" INTEGER,
    "accrual_amount" DECIMAL(6,2) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leave_policy_accrual_slabs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_types" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "bucket_id" TEXT,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "status" "LeaveTypeStatus" NOT NULL DEFAULT 'active',
    "is_paid" BOOLEAN NOT NULL DEFAULT true,
    "counts_toward_balance" BOOLEAN NOT NULL DEFAULT true,
    "default_color" TEXT,
    "yearly_allocated_days" DECIMAL(8,2),
    "min_days_per_request" DECIMAL(8,2),
    "max_days_per_request" DECIMAL(8,2),
    "minimum_advance_notice_days" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leave_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_buckets" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "status" "LeaveBucketStatus" NOT NULL DEFAULT 'active',
    "credit_frequency" "LeaveBucketCreditFrequency" NOT NULL DEFAULT 'none',
    "credit_timing" "LeaveBucketCreditTiming" NOT NULL DEFAULT 'period_start',
    "credit_count" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "carry_forward_enabled" BOOLEAN NOT NULL DEFAULT false,
    "carry_forward_limit" DECIMAL(8,2),
    "yearly_balance_cap" DECIMAL(8,2),
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leave_buckets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_templates" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "category" "EmailTemplateCategory" NOT NULL,
    "variant" "EmailTemplateVariant",
    "subject" TEXT NOT NULL,
    "body_html" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "updated_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "email_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lop_report_deliveries" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "run_id" TEXT,
    "manager_employee_id" TEXT NOT NULL,
    "requested_by_membership_id" TEXT,
    "period_year" INTEGER NOT NULL,
    "period_month" INTEGER NOT NULL,
    "trigger_type" TEXT NOT NULL,
    "report_source" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "attempt_count" INTEGER,
    "idempotency_key" TEXT NOT NULL,
    "manager_email" TEXT NOT NULL,
    "team_name" TEXT NOT NULL,
    "total_team_members" INTEGER NOT NULL,
    "lop_employee_count" INTEGER NOT NULL,
    "total_lop_days" DECIMAL(8,2) NOT NULL,
    "error_message" TEXT,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lop_report_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lop_report_runs" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "period_year" INTEGER NOT NULL,
    "period_month" INTEGER NOT NULL,
    "trigger_type" TEXT NOT NULL,
    "recipient_mode" TEXT NOT NULL,
    "requested_by_membership_id" TEXT,
    "schedule_key" TEXT,
    "status" TEXT NOT NULL,
    "freshness" TEXT,
    "recipients_total" INTEGER NOT NULL DEFAULT 0,
    "recipients_sent" INTEGER NOT NULL DEFAULT 0,
    "recipients_failed" INTEGER NOT NULL DEFAULT 0,
    "recipients_skipped" INTEGER NOT NULL DEFAULT 0,
    "error_message" TEXT,
    "lease_expires_at" TIMESTAMP(3),
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lop_report_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lop_report_settings" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "automatic_delivery_enabled" BOOLEAN NOT NULL,
    "send_day_of_month" INTEGER,
    "send_on_month_end" BOOLEAN NOT NULL DEFAULT false,
    "updated_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lop_report_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Calcutta',
    "status" "DepartmentStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "offices" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "contact_number" TEXT,
    "contact_email" TEXT,
    "is_hq" BOOLEAN NOT NULL DEFAULT false,
    "status" "OfficeStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "offices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_titles" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "JobTitleStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_titles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_bands" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" "EmployeeBandStatus" NOT NULL DEFAULT 'active',
    "min_salary" DECIMAL(12,2),
    "max_salary" DECIMAL(12,2),
    "min_experience_years" DECIMAL(5,2),
    "max_experience_years" DECIMAL(5,2),
    "grade_code" TEXT,
    "grade_name" TEXT,
    "metadata_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_bands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_band_assignments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "employee_band_id" TEXT NOT NULL,
    "effective_from" TIMESTAMP(3) NOT NULL,
    "effective_to" TIMESTAMP(3),
    "reason" TEXT,
    "changed_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_band_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_schedules" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "effective_from" TIMESTAMP(3) NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "standard_hours_per_day_minutes" INTEGER NOT NULL,
    "full_day_minimum_minutes" INTEGER NOT NULL DEFAULT 420,
    "half_day_minimum_minutes" INTEGER NOT NULL DEFAULT 240,
    "schedule_type" "WorkScheduleType" NOT NULL,
    "late_mark_enabled" BOOLEAN NOT NULL DEFAULT false,
    "late_mark_grace_minutes" INTEGER,
    "logout_grace_minutes" INTEGER NOT NULL DEFAULT 15,
    "allowed_late_marks_per_month" INTEGER,
    "late_mark_penalty_mode" "WorkScheduleLateMarkPenaltyMode",
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "status" "WorkScheduleStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_schedule_days" (
    "id" TEXT NOT NULL,
    "work_schedule_id" TEXT NOT NULL,
    "day_of_week" "Weekday" NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "daily_minutes" INTEGER,
    "start_time" TEXT,
    "end_time" TEXT,
    "full_day_minimum_minutes" INTEGER,
    "half_day_minimum_minutes" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_schedule_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_schedule_day_breaks" (
    "id" TEXT NOT NULL,
    "work_schedule_day_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "auto_apply_on_logout" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_schedule_day_breaks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_schedule_day_occurrences" (
    "id" TEXT NOT NULL,
    "work_schedule_day_id" TEXT NOT NULL,
    "occurrence_number" INTEGER NOT NULL,
    "enabled" BOOLEAN NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_schedule_day_occurrences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_schedule_assignments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "work_schedule_id" TEXT NOT NULL,
    "assignee_type" "WorkScheduleAssigneeType" NOT NULL,
    "assignee_id" TEXT,
    "effective_from" TIMESTAMP(3) NOT NULL,
    "effective_to" TIMESTAMP(3),
    "assigned_by_user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_schedule_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "holidays" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "holiday_date" TIMESTAMP(3) NOT NULL,
    "scope" "HolidayScope" NOT NULL,
    "holiday_type" "HolidayType" NOT NULL DEFAULT 'compulsory',
    "department_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "holidays_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_days" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "business_date" TIMESTAMP(3) NOT NULL,
    "business_date_key" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "work_schedule_id" TEXT,
    "work_schedule_name" TEXT,
    "work_schedule_source" "WorkScheduleAssigneeType",
    "work_schedule_source_label" TEXT,
    "work_schedule_assignment_id" TEXT,
    "work_mode" "AttendanceWorkMode",
    "work_mode_changed_at" TIMESTAMP(3),
    "work_mode_changed_by_membership_id" TEXT,
    "is_holiday" BOOLEAN NOT NULL DEFAULT false,
    "holiday_id" TEXT,
    "holiday_name" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_sessions" (
    "id" TEXT NOT NULL,
    "attendance_day_id" TEXT NOT NULL,
    "login_at" TIMESTAMP(3) NOT NULL,
    "logout_at" TIMESTAMP(3),
    "checkout_reminder_sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_correction_requests" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "attendance_day_id" TEXT NOT NULL,
    "attendance_session_id" TEXT NOT NULL,
    "business_date_key" TEXT NOT NULL,
    "original_snapshot" JSONB NOT NULL,
    "requested_snapshot" JSONB NOT NULL,
    "final_snapshot" JSONB,
    "employee_reason" TEXT NOT NULL,
    "status" "AttendanceCorrectionStatus" NOT NULL DEFAULT 'pending',
    "submitted_by_membership_id" TEXT NOT NULL,
    "approved_by_membership_id" TEXT,
    "rejected_by_membership_id" TEXT,
    "hr_remarks" TEXT,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approved_at" TIMESTAMP(3),
    "rejected_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_correction_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_breaks" (
    "id" TEXT NOT NULL,
    "attendance_session_id" TEXT NOT NULL,
    "break_start_at" TIMESTAMP(3) NOT NULL,
    "break_end_at" TIMESTAMP(3),
    "source" "AttendanceBreakSource" NOT NULL DEFAULT 'manual',
    "break_exceeded_reminder_sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_breaks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_break_skip_logs" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "attendance_day_id" TEXT NOT NULL,
    "attendance_session_id" TEXT NOT NULL,
    "business_date_key" TEXT NOT NULL,
    "scheduled_break_name" TEXT NOT NULL,
    "scheduled_break_start_time" TEXT NOT NULL,
    "scheduled_break_end_time" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_break_skip_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_report_periods" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "period_year" INTEGER NOT NULL,
    "period_month" INTEGER NOT NULL,
    "status" "AttendanceReportPeriodStatus" NOT NULL DEFAULT 'open',
    "last_synced_at" TIMESTAMP(3),
    "last_synced_by_membership_id" TEXT,
    "changed_since_sync_at" TIMESTAMP(3),
    "changed_employee_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "changed_all_employees" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 0,
    "sync_result_at" TIMESTAMP(3),
    "sync_result_status" TEXT,
    "sync_result_message" TEXT,
    "sync_result_source" TEXT,
    "finalized_at" TIMESTAMP(3),
    "finalized_by_membership_id" TEXT,
    "reopened_at" TIMESTAMP(3),
    "reopened_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_report_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_report_days" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "business_date" DATE NOT NULL,
    "business_date_key" TEXT NOT NULL,
    "timezone" TEXT,
    "calculated_code" TEXT NOT NULL,
    "calculated_payable" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "calculated_lop" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "calculated_attendance_payable" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "final_code" TEXT NOT NULL,
    "final_payable" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "final_lop" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "final_attendance_payable" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "final_paid_leave" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "final_unpaid_leave" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "is_adjusted" BOOLEAN NOT NULL DEFAULT false,
    "applied_adjustment_id" TEXT,
    "source_attendance_day_id" TEXT,
    "leave_request_id" TEXT,
    "leave_type" TEXT,
    "paid_leave_fraction" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "lop_leave_fraction" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "work_mode" "AttendanceWorkMode",
    "first_login_at" TIMESTAMP(3),
    "last_logout_at" TIMESTAMP(3),
    "has_active_session" BOOLEAN NOT NULL DEFAULT false,
    "worked_minutes" INTEGER NOT NULL DEFAULT 0,
    "break_minutes" INTEGER NOT NULL DEFAULT 0,
    "scheduled_minutes" INTEGER NOT NULL DEFAULT 0,
    "exceeded_minutes" INTEGER NOT NULL DEFAULT 0,
    "schedule_start_time" TEXT,
    "schedule_end_time" TEXT,
    "is_service_day" BOOLEAN NOT NULL DEFAULT true,
    "is_scheduled_working_day" BOOLEAN NOT NULL DEFAULT false,
    "is_holiday" BOOLEAN NOT NULL DEFAULT false,
    "is_late_mark" BOOLEAN NOT NULL DEFAULT false,
    "login_late_minutes" INTEGER,
    "late_mark_grace_minutes" INTEGER,
    "logout_late_minutes" INTEGER,
    "logout_grace_minutes" INTEGER,
    "allowed_late_marks" INTEGER,
    "late_mark_sequence" INTEGER,
    "is_late_mark_penalty" BOOLEAN NOT NULL DEFAULT false,
    "late_mark_penalty_mode" TEXT,
    "calc_version" INTEGER NOT NULL DEFAULT 1,
    "computed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_report_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_report_adjustments" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "business_date" DATE NOT NULL,
    "business_date_key" TEXT NOT NULL,
    "adjustment_type" TEXT NOT NULL,
    "original_code" TEXT NOT NULL,
    "new_code" TEXT NOT NULL,
    "original_payable" DECIMAL(5,2) NOT NULL,
    "new_payable" DECIMAL(5,2) NOT NULL,
    "original_lop" DECIMAL(5,2) NOT NULL,
    "new_lop" DECIMAL(5,2) NOT NULL,
    "waive_late_mark" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT NOT NULL,
    "created_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMP(3),
    "revoked_by_membership_id" TEXT,
    "revoke_reason" TEXT,

    CONSTRAINT "attendance_report_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_report_day_history" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "period_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "business_date" DATE NOT NULL,
    "business_date_key" TEXT NOT NULL,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "change_source" TEXT NOT NULL,
    "changed_by_membership_id" TEXT,
    "period_status_at_change" "AttendanceReportPeriodStatus" NOT NULL,
    "adjustment_id" TEXT,
    "old_code" TEXT,
    "new_code" TEXT NOT NULL,
    "old_payable" DECIMAL(5,2),
    "new_payable" DECIMAL(5,2) NOT NULL,
    "old_lop" DECIMAL(5,2),
    "new_lop" DECIMAL(5,2) NOT NULL,
    "note" TEXT,

    CONSTRAINT "attendance_report_day_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_clients" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "client_code" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "client_type" "WorkspaceClientType" NOT NULL DEFAULT 'customer',
    "legal_name" TEXT,
    "description" TEXT,
    "industry" TEXT,
    "website" TEXT,
    "primary_email" TEXT,
    "primary_phone" TEXT,
    "status" "WorkspaceClientStatus" NOT NULL DEFAULT 'active',
    "created_by_membership_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "archived_at" TIMESTAMP(3),

    CONSTRAINT "workspace_clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_client_contacts" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "designation" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "note" TEXT,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by_membership_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workspace_client_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_projects" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "project_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "project_type" TEXT,
    "delivery_model" TEXT,
    "status" "WorkspaceProjectStatus" NOT NULL DEFAULT 'draft',
    "priority" "WorkspaceProjectPriority",
    "start_date" TIMESTAMP(3),
    "target_date" TIMESTAMP(3),
    "actual_end_date" TIMESTAMP(3),
    "manager_employee_id" TEXT NOT NULL,
    "created_by_membership_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "archived_at" TIMESTAMP(3),

    CONSTRAINT "workspace_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workspace_project_members" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "can_manage_categories" BOOLEAN NOT NULL DEFAULT false,
    "is_default_member" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "added_by_membership_id" TEXT NOT NULL,
    "removed_by_membership_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "removed_at" TIMESTAMP(3),

    CONSTRAINT "workspace_project_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" UUID NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "actor_user_id" TEXT NOT NULL,
    "actor_membership_id" TEXT,
    "actor_role" TEXT,
    "correlation_id" TEXT,
    "request_method" TEXT,
    "request_path" TEXT,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "before_data" JSONB NOT NULL,
    "after_data" JSONB NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tenants_slug_key" ON "tenants"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "tenants_subdomain_key" ON "tenants"("subdomain");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_settings_tenant_id_key" ON "tenant_settings"("tenant_id");

-- CreateIndex
CREATE INDEX "tenant_settings_tenant_id_idx" ON "tenant_settings"("tenant_id");

-- CreateIndex
CREATE INDEX "performance_review_definitions_tenant_id_owned_by_name_idx" ON "performance_review_definitions"("tenant_id", "owned_by", "name");

-- CreateIndex
CREATE INDEX "performance_review_definitions_final_score_enabled_idx" ON "performance_review_definitions"("tenant_id", "final_score_enabled");

-- CreateIndex
CREATE INDEX "performance_review_definitions_final_score_column_idx" ON "performance_review_definitions"("tenant_id", "final_score_column_id");

-- CreateIndex
CREATE INDEX "performance_review_definitions_final_score_weight_column_idx" ON "performance_review_definitions"("tenant_id", "final_score_weight_column_id");

-- CreateIndex
CREATE UNIQUE INDEX "performance_review_definitions_tenant_id_name_key" ON "performance_review_definitions"("tenant_id", "name");

-- CreateIndex
CREATE INDEX "performance_review_templates_tenant_id_performance_review_d_idx" ON "performance_review_templates"("tenant_id", "performance_review_definition_id", "status");

-- CreateIndex
CREATE INDEX "performance_review_templates_tenant_id_created_by_membershi_idx" ON "performance_review_templates"("tenant_id", "created_by_membership_id", "created_at");

-- CreateIndex
CREATE INDEX "performance_review_templates_tenant_id_cadence_period_start_idx" ON "performance_review_templates"("tenant_id", "cadence", "period_start", "period_end");

-- CreateIndex
CREATE INDEX "performance_review_templates_series_period_idx" ON "performance_review_templates"("tenant_id", "series_id", "period_start");

-- CreateIndex
CREATE INDEX "performance_review_templates_tenant_id_template_name_idx" ON "performance_review_templates"("tenant_id", "template_name");

-- CreateIndex
CREATE INDEX "performance_review_templates_tenant_id_cycle_name_idx" ON "performance_review_templates"("tenant_id", "cycle_name");

-- CreateIndex
CREATE UNIQUE INDEX "performance_review_templates_series_period_key" ON "performance_review_templates"("tenant_id", "series_id", "period_start");

-- CreateIndex
CREATE INDEX "performance_review_template_rows_tenant_id_performance_revi_idx" ON "performance_review_template_rows"("tenant_id", "performance_review_template_id", "row_order");

-- CreateIndex
CREATE UNIQUE INDEX "performance_review_template_rows_order_key" ON "performance_review_template_rows"("tenant_id", "performance_review_template_id", "row_order");

-- CreateIndex
CREATE INDEX "performance_review_template_assignments_template_idx" ON "performance_review_template_assignments"("tenant_id", "performance_review_template_id");

-- CreateIndex
CREATE INDEX "performance_review_template_assignments_employee_idx" ON "performance_review_template_assignments"("tenant_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "performance_review_template_assignments_unique_key" ON "performance_review_template_assignments"("tenant_id", "performance_review_template_id", "employee_id");

-- CreateIndex
CREATE INDEX "performance_review_template_cells_template_idx" ON "performance_review_template_cells"("tenant_id", "performance_review_template_id");

-- CreateIndex
CREATE INDEX "performance_review_template_cells_column_idx" ON "performance_review_template_cells"("tenant_id", "performance_review_definition_column_id");

-- CreateIndex
CREATE INDEX "performance_review_template_cells_attachment_idx" ON "performance_review_template_cells"("tenant_id", "attachment_id");

-- CreateIndex
CREATE UNIQUE INDEX "performance_review_template_cells_row_column_key" ON "performance_review_template_cells"("tenant_id", "performance_review_template_row_id", "performance_review_definition_column_id");

-- CreateIndex
CREATE INDEX "performance_review_definition_columns_tenant_id_performance_idx" ON "performance_review_definition_columns"("tenant_id", "performance_review_definition_id", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "performance_review_definition_columns_name_key" ON "performance_review_definition_columns"("tenant_id", "performance_review_definition_id", "column_name");

-- CreateIndex
CREATE UNIQUE INDEX "performance_review_definition_columns_order_key" ON "performance_review_definition_columns"("tenant_id", "performance_review_definition_id", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "employee_performance_reviews_performance_review_template_as_key" ON "employee_performance_reviews"("performance_review_template_assignment_id");

-- CreateIndex
CREATE INDEX "employee_performance_reviews_template_idx" ON "employee_performance_reviews"("tenant_id", "performance_review_template_id");

-- CreateIndex
CREATE INDEX "employee_performance_reviews_employee_idx" ON "employee_performance_reviews"("tenant_id", "employee_id");

-- CreateIndex
CREATE INDEX "employee_performance_reviews_final_score_band_idx" ON "employee_performance_reviews"("tenant_id", "final_score_band_id");

-- CreateIndex
CREATE INDEX "employee_performance_reviews_workflow_idx" ON "employee_performance_reviews"("tenant_id", "workflow_status", "current_stage_role");

-- CreateIndex
CREATE UNIQUE INDEX "employee_performance_reviews_template_employee_key" ON "employee_performance_reviews"("tenant_id", "performance_review_template_id", "employee_id");

-- CreateIndex
CREATE INDEX "performance_review_score_bands_tenant_order_idx" ON "performance_review_score_bands"("tenant_id", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "performance_review_score_bands_order_key" ON "performance_review_score_bands"("tenant_id", "display_order");

-- CreateIndex
CREATE INDEX "employee_performance_review_stages_review_sequence_idx" ON "employee_performance_review_stages"("tenant_id", "employee_performance_review_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "employee_performance_review_stages_role_key" ON "employee_performance_review_stages"("tenant_id", "employee_performance_review_id", "role");

-- CreateIndex
CREATE INDEX "employee_performance_review_rows_review_idx" ON "employee_performance_review_rows"("tenant_id", "employee_performance_review_id");

-- CreateIndex
CREATE INDEX "employee_performance_review_rows_template_row_idx" ON "employee_performance_review_rows"("tenant_id", "performance_review_template_row_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_performance_review_rows_order_key" ON "employee_performance_review_rows"("tenant_id", "employee_performance_review_id", "row_order");

-- CreateIndex
CREATE UNIQUE INDEX "employee_performance_review_rows_template_row_key" ON "employee_performance_review_rows"("tenant_id", "employee_performance_review_id", "performance_review_template_row_id");

-- CreateIndex
CREATE INDEX "employee_performance_review_cells_review_idx" ON "employee_performance_review_cells"("tenant_id", "employee_performance_review_id");

-- CreateIndex
CREATE INDEX "employee_performance_review_cells_column_idx" ON "employee_performance_review_cells"("tenant_id", "performance_review_definition_column_id");

-- CreateIndex
CREATE INDEX "employee_performance_review_cells_attachment_idx" ON "employee_performance_review_cells"("tenant_id", "attachment_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_performance_review_cells_row_column_key" ON "employee_performance_review_cells"("tenant_id", "employee_performance_review_row_id", "performance_review_definition_column_id");

-- CreateIndex
CREATE INDEX "performance_review_column_sources_tenant_id_computed_column_idx" ON "performance_review_column_sources"("tenant_id", "computed_column_id", "sort_order");

-- CreateIndex
CREATE INDEX "performance_review_column_sources_tenant_id_source_column_i_idx" ON "performance_review_column_sources"("tenant_id", "source_column_id");

-- CreateIndex
CREATE UNIQUE INDEX "performance_review_column_sources_tenant_id_computed_column_key" ON "performance_review_column_sources"("tenant_id", "computed_column_id", "source_column_id");

-- CreateIndex
CREATE INDEX "performance_review_template_columns_tenant_id_performance_r_idx" ON "performance_review_template_columns"("tenant_id", "performance_review_template_id", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "performance_review_template_columns_definition_key" ON "performance_review_template_columns"("tenant_id", "performance_review_template_id", "definition_column_id");

-- CreateIndex
CREATE UNIQUE INDEX "performance_review_template_columns_order_key" ON "performance_review_template_columns"("tenant_id", "performance_review_template_id", "display_order");

-- CreateIndex
CREATE INDEX "performance_review_template_column_sources_tenant_id_comput_idx" ON "performance_review_template_column_sources"("tenant_id", "computed_column_id", "sort_order");

-- CreateIndex
CREATE INDEX "performance_review_template_column_sources_tenant_id_source_idx" ON "performance_review_template_column_sources"("tenant_id", "source_column_id");

-- CreateIndex
CREATE UNIQUE INDEX "performance_review_template_column_sources_tenant_id_comput_key" ON "performance_review_template_column_sources"("tenant_id", "computed_column_id", "source_column_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_firebase_uid_key" ON "users"("firebase_uid");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_onboarding_invites_tenant_id_key" ON "tenant_onboarding_invites"("tenant_id");

-- CreateIndex
CREATE INDEX "tenant_onboarding_invites_claimed_by_user_id_idx" ON "tenant_onboarding_invites"("claimed_by_user_id");

-- CreateIndex
CREATE INDEX "tenant_onboarding_invites_initial_admin_email_idx" ON "tenant_onboarding_invites"("initial_admin_email");

-- CreateIndex
CREATE INDEX "memberships_tenant_id_user_id_idx" ON "memberships"("tenant_id", "user_id");

-- CreateIndex
CREATE INDEX "memberships_tenant_id_user_id_archived_at_idx" ON "memberships"("tenant_id", "user_id", "archived_at");

-- CreateIndex
CREATE INDEX "memberships_tenant_id_idx" ON "memberships"("tenant_id");

-- CreateIndex
CREATE INDEX "memberships_user_id_idx" ON "memberships"("user_id");

-- CreateIndex
CREATE INDEX "module_role_assignments_tenant_id_module_key_role_key_statu_idx" ON "module_role_assignments"("tenant_id", "module_key", "role_key", "status");

-- CreateIndex
CREATE INDEX "module_role_assignments_tenant_id_membership_id_status_idx" ON "module_role_assignments"("tenant_id", "membership_id", "status");

-- CreateIndex
CREATE INDEX "module_role_assignments_assigned_by_membership_id_idx" ON "module_role_assignments"("assigned_by_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "module_role_assignments_tenant_id_membership_id_module_key__key" ON "module_role_assignments"("tenant_id", "membership_id", "module_key", "role_key");

-- CreateIndex
CREATE INDEX "hire_activity_events_tenant_id_entity_type_entity_id_create_idx" ON "hire_activity_events"("tenant_id", "entity_type", "entity_id", "created_at");

-- CreateIndex
CREATE INDEX "hire_activity_events_tenant_id_event_type_created_at_idx" ON "hire_activity_events"("tenant_id", "event_type", "created_at");

-- CreateIndex
CREATE INDEX "hire_activity_events_actor_membership_id_idx" ON "hire_activity_events"("actor_membership_id");

-- CreateIndex
CREATE INDEX "hire_clients_tenant_id_status_name_idx" ON "hire_clients"("tenant_id", "status", "name");

-- CreateIndex
CREATE INDEX "hire_clients_account_owner_membership_id_idx" ON "hire_clients"("account_owner_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_clients_tenant_id_code_key" ON "hire_clients"("tenant_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "hire_clients_tenant_id_internal_org_key_key" ON "hire_clients"("tenant_id", "internal_org_key");

-- CreateIndex
CREATE INDEX "hire_client_locations_tenant_id_client_id_status_idx" ON "hire_client_locations"("tenant_id", "client_id", "status");

-- CreateIndex
CREATE INDEX "hire_client_locations_tenant_id_city_id_idx" ON "hire_client_locations"("tenant_id", "city_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_client_locations_tenant_id_client_id_system_key_key" ON "hire_client_locations"("tenant_id", "client_id", "system_key");

-- CreateIndex
CREATE INDEX "hire_client_contacts_tenant_id_client_id_status_idx" ON "hire_client_contacts"("tenant_id", "client_id", "status");

-- CreateIndex
CREATE INDEX "hire_client_contacts_tenant_id_email_idx" ON "hire_client_contacts"("tenant_id", "email");

-- CreateIndex
CREATE UNIQUE INDEX "hire_client_billing_configs_client_id_key" ON "hire_client_billing_configs"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_client_billing_configs_tenant_id_client_id_key" ON "hire_client_billing_configs"("tenant_id", "client_id");

-- CreateIndex
CREATE INDEX "hire_client_round_configs_tenant_id_client_id_status_idx" ON "hire_client_round_configs"("tenant_id", "client_id", "status");

-- CreateIndex
CREATE INDEX "hire_client_round_configs_tenant_id_role_family_id_idx" ON "hire_client_round_configs"("tenant_id", "role_family_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_client_round_configs_tenant_id_client_id_role_family_i_key" ON "hire_client_round_configs"("tenant_id", "client_id", "role_family_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_requirements_requisition_id_key" ON "hire_requirements"("requisition_id");

-- CreateIndex
CREATE INDEX "hire_requirements_tenant_id_kind_status_created_at_idx" ON "hire_requirements"("tenant_id", "kind", "status", "created_at");

-- CreateIndex
CREATE INDEX "hire_requirements_tenant_id_client_id_status_idx" ON "hire_requirements"("tenant_id", "client_id", "status");

-- CreateIndex
CREATE INDEX "hire_requirements_tenant_id_department_id_status_idx" ON "hire_requirements"("tenant_id", "department_id", "status");

-- CreateIndex
CREATE INDEX "hire_requirements_created_by_membership_id_idx" ON "hire_requirements"("created_by_membership_id");

-- CreateIndex
CREATE INDEX "hire_requirements_reviewed_by_membership_id_idx" ON "hire_requirements"("reviewed_by_membership_id");

-- CreateIndex
CREATE INDEX "hire_requirement_approvals_tenant_id_requirement_id_status_idx" ON "hire_requirement_approvals"("tenant_id", "requirement_id", "status");

-- CreateIndex
CREATE INDEX "hire_requirement_approvals_acted_by_membership_id_idx" ON "hire_requirement_approvals"("acted_by_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_requirement_approvals_tenant_id_requirement_id_step_or_key" ON "hire_requirement_approvals"("tenant_id", "requirement_id", "step_order");

-- CreateIndex
CREATE INDEX "hire_requisitions_tenant_id_client_id_status_idx" ON "hire_requisitions"("tenant_id", "client_id", "status");

-- CreateIndex
CREATE INDEX "hire_requisitions_tenant_id_hiring_stream_status_idx" ON "hire_requisitions"("tenant_id", "hiring_stream", "status");

-- CreateIndex
CREATE INDEX "hire_requisitions_tenant_id_account_owner_membership_id_sta_idx" ON "hire_requisitions"("tenant_id", "account_owner_membership_id", "status");

-- CreateIndex
CREATE INDEX "hire_requisitions_role_family_id_idx" ON "hire_requisitions"("role_family_id");

-- CreateIndex
CREATE INDEX "hire_requisitions_role_id_idx" ON "hire_requisitions"("role_id");

-- CreateIndex
CREATE INDEX "hire_requisitions_client_location_id_idx" ON "hire_requisitions"("client_location_id");

-- CreateIndex
CREATE INDEX "hire_requisitions_created_by_membership_id_idx" ON "hire_requisitions"("created_by_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_requisitions_tenant_id_requisition_code_key" ON "hire_requisitions"("tenant_id", "requisition_code");

-- CreateIndex
CREATE INDEX "hire_requisition_skills_tenant_id_skill_id_idx" ON "hire_requisition_skills"("tenant_id", "skill_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_requisition_skills_tenant_id_requisition_id_skill_id_key" ON "hire_requisition_skills"("tenant_id", "requisition_id", "skill_id");

-- CreateIndex
CREATE INDEX "hire_requisition_rounds_tenant_id_round_type_id_idx" ON "hire_requisition_rounds"("tenant_id", "round_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_requisition_rounds_tenant_id_requisition_id_sequence_key" ON "hire_requisition_rounds"("tenant_id", "requisition_id", "sequence");

-- CreateIndex
CREATE INDEX "hire_candidates_tenant_id_email_idx" ON "hire_candidates"("tenant_id", "email");

-- CreateIndex
CREATE INDEX "hire_candidates_tenant_id_phone_idx" ON "hire_candidates"("tenant_id", "phone");

-- CreateIndex
CREATE INDEX "hire_candidates_tenant_id_owner_membership_id_idx" ON "hire_candidates"("tenant_id", "owner_membership_id");

-- CreateIndex
CREATE INDEX "hire_candidates_tenant_id_default_source_channel_id_idx" ON "hire_candidates"("tenant_id", "default_source_channel_id");

-- CreateIndex
CREATE INDEX "hire_candidates_tenant_id_position_title_idx" ON "hire_candidates"("tenant_id", "position_title");

-- CreateIndex
CREATE INDEX "hire_candidates_tenant_id_candidate_date_idx" ON "hire_candidates"("tenant_id", "candidate_date");

-- CreateIndex
CREATE INDEX "hire_candidates_created_by_membership_id_idx" ON "hire_candidates"("created_by_membership_id");

-- CreateIndex
CREATE INDEX "hire_candidates_updated_by_membership_id_idx" ON "hire_candidates"("updated_by_membership_id");

-- CreateIndex
CREATE INDEX "hire_candidates_tenant_id_is_flagged_idx" ON "hire_candidates"("tenant_id", "is_flagged");

-- CreateIndex
CREATE INDEX "hire_candidate_skills_tenant_id_skill_id_idx" ON "hire_candidate_skills"("tenant_id", "skill_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_candidate_skills_tenant_id_candidate_id_skill_id_key" ON "hire_candidate_skills"("tenant_id", "candidate_id", "skill_id");

-- CreateIndex
CREATE INDEX "hire_candidate_requisitions_tenant_id_requisition_id_status_idx" ON "hire_candidate_requisitions"("tenant_id", "requisition_id", "status");

-- CreateIndex
CREATE INDEX "hire_candidate_requisitions_tenant_id_owner_membership_id_s_idx" ON "hire_candidate_requisitions"("tenant_id", "owner_membership_id", "status");

-- CreateIndex
CREATE INDEX "hire_candidate_requisitions_tenant_id_source_channel_id_idx" ON "hire_candidate_requisitions"("tenant_id", "source_channel_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_candidate_requisitions_tenant_id_candidate_id_requisit_key" ON "hire_candidate_requisitions"("tenant_id", "candidate_id", "requisition_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_selections_candidate_requisition_id_key" ON "hire_selections"("candidate_requisition_id");

-- CreateIndex
CREATE INDEX "hire_selections_tenant_id_decision_recommended_at_idx" ON "hire_selections"("tenant_id", "decision", "recommended_at");

-- CreateIndex
CREATE INDEX "hire_selections_tenant_id_client_confirmation_status_idx" ON "hire_selections"("tenant_id", "client_confirmation_status");

-- CreateIndex
CREATE INDEX "hire_selections_tenant_id_approved_by_membership_id_idx" ON "hire_selections"("tenant_id", "approved_by_membership_id");

-- CreateIndex
CREATE INDEX "hire_offers_tenant_id_candidate_requisition_id_status_idx" ON "hire_offers"("tenant_id", "candidate_requisition_id", "status");

-- CreateIndex
CREATE INDEX "hire_offers_tenant_id_status_expiry_at_idx" ON "hire_offers"("tenant_id", "status", "expiry_at");

-- CreateIndex
CREATE INDEX "hire_offers_tenant_id_created_by_membership_id_idx" ON "hire_offers"("tenant_id", "created_by_membership_id");

-- CreateIndex
CREATE INDEX "hire_offers_tenant_id_approved_by_membership_id_idx" ON "hire_offers"("tenant_id", "approved_by_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_offers_tenant_id_candidate_requisition_id_version_key" ON "hire_offers"("tenant_id", "candidate_requisition_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "hire_onboarding_cases_offer_id_key" ON "hire_onboarding_cases"("offer_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_onboarding_cases_placement_id_key" ON "hire_onboarding_cases"("placement_id");

-- CreateIndex
CREATE INDEX "hire_onboarding_cases_tenant_id_candidate_requisition_id_ov_idx" ON "hire_onboarding_cases"("tenant_id", "candidate_requisition_id", "overall_status");

-- CreateIndex
CREATE INDEX "hire_onboarding_cases_tenant_id_track_overall_status_idx" ON "hire_onboarding_cases"("tenant_id", "track", "overall_status");

-- CreateIndex
CREATE UNIQUE INDEX "hire_onboarding_cases_tenant_id_offer_id_key" ON "hire_onboarding_cases"("tenant_id", "offer_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_prejoining_onboarding_case_id_key" ON "hire_prejoining"("onboarding_case_id");

-- CreateIndex
CREATE INDEX "hire_prejoining_tenant_id_onboarding_case_id_status_idx" ON "hire_prejoining"("tenant_id", "onboarding_case_id", "status");

-- CreateIndex
CREATE INDEX "hire_prejoining_tenant_id_bgv_status_idx" ON "hire_prejoining"("tenant_id", "bgv_status");

-- CreateIndex
CREATE INDEX "hire_prejoining_tenant_id_withdrawn_reason_id_idx" ON "hire_prejoining"("tenant_id", "withdrawn_reason_id");

-- CreateIndex
CREATE INDEX "hire_onboarding_documents_tenant_id_onboarding_case_id_veri_idx" ON "hire_onboarding_documents"("tenant_id", "onboarding_case_id", "verification_status");

-- CreateIndex
CREATE INDEX "hire_onboarding_documents_tenant_id_document_type_id_verifi_idx" ON "hire_onboarding_documents"("tenant_id", "document_type_id", "verification_status");

-- CreateIndex
CREATE INDEX "hire_onboarding_documents_tenant_id_verified_by_membership__idx" ON "hire_onboarding_documents"("tenant_id", "verified_by_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_onboarding_documents_tenant_id_onboarding_case_id_docu_key" ON "hire_onboarding_documents"("tenant_id", "onboarding_case_id", "document_type_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "hire_joinings_onboarding_case_id_key" ON "hire_joinings"("onboarding_case_id");

-- CreateIndex
CREATE INDEX "hire_joinings_tenant_id_employee_id_idx" ON "hire_joinings"("tenant_id", "employee_id");

-- CreateIndex
CREATE INDEX "hire_joinings_tenant_id_status_joining_date_idx" ON "hire_joinings"("tenant_id", "status", "joining_date");

-- CreateIndex
CREATE UNIQUE INDEX "hire_joinings_tenant_id_onboarding_case_id_key" ON "hire_joinings"("tenant_id", "onboarding_case_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_placements_candidate_requisition_id_key" ON "hire_placements"("candidate_requisition_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_placements_offer_id_key" ON "hire_placements"("offer_id");

-- CreateIndex
CREATE INDEX "hire_placements_tenant_id_client_id_status_idx" ON "hire_placements"("tenant_id", "client_id", "status");

-- CreateIndex
CREATE INDEX "hire_placements_tenant_id_employee_id_status_idx" ON "hire_placements"("tenant_id", "employee_id", "status");

-- CreateIndex
CREATE INDEX "hire_placements_tenant_id_candidate_requisition_id_idx" ON "hire_placements"("tenant_id", "candidate_requisition_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_placements_tenant_id_offer_id_key" ON "hire_placements"("tenant_id", "offer_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_contracts_placement_id_key" ON "hire_contracts"("placement_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_contracts_current_term_id_key" ON "hire_contracts"("current_term_id");

-- CreateIndex
CREATE INDEX "hire_contracts_tenant_id_client_id_status_idx" ON "hire_contracts"("tenant_id", "client_id", "status");

-- CreateIndex
CREATE INDEX "hire_contracts_tenant_id_employee_id_status_idx" ON "hire_contracts"("tenant_id", "employee_id", "status");

-- CreateIndex
CREATE INDEX "hire_contracts_tenant_id_billing_cycle_day_status_idx" ON "hire_contracts"("tenant_id", "billing_cycle_day", "status");

-- CreateIndex
CREATE INDEX "hire_contract_terms_tenant_id_contract_id_is_current_idx" ON "hire_contract_terms"("tenant_id", "contract_id", "is_current");

-- CreateIndex
CREATE UNIQUE INDEX "hire_contract_terms_tenant_id_contract_id_version_key" ON "hire_contract_terms"("tenant_id", "contract_id", "version");

-- CreateIndex
CREATE INDEX "hire_conversion_events_tenant_id_status_notified_date_idx" ON "hire_conversion_events"("tenant_id", "status", "notified_date");

-- CreateIndex
CREATE UNIQUE INDEX "hire_conversion_events_tenant_id_contract_id_key" ON "hire_conversion_events"("tenant_id", "contract_id");

-- CreateIndex
CREATE INDEX "hire_fee_events_tenant_id_status_client_id_idx" ON "hire_fee_events"("tenant_id", "status", "client_id");

-- CreateIndex
CREATE INDEX "hire_fee_events_tenant_id_contract_id_source_trigger_idx" ON "hire_fee_events"("tenant_id", "contract_id", "source_trigger");

-- CreateIndex
CREATE INDEX "hire_fee_events_tenant_id_conversion_event_id_idx" ON "hire_fee_events"("tenant_id", "conversion_event_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_fee_events_tenant_id_idempotency_key_key" ON "hire_fee_events"("tenant_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "hire_invoices_tenant_id_status_due_date_idx" ON "hire_invoices"("tenant_id", "status", "due_date");

-- CreateIndex
CREATE INDEX "hire_invoices_tenant_id_client_id_invoice_date_idx" ON "hire_invoices"("tenant_id", "client_id", "invoice_date");

-- CreateIndex
CREATE UNIQUE INDEX "hire_invoices_tenant_id_invoice_number_key" ON "hire_invoices"("tenant_id", "invoice_number");

-- CreateIndex
CREATE INDEX "hire_invoice_lines_tenant_id_fee_event_id_idx" ON "hire_invoice_lines"("tenant_id", "fee_event_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_invoice_lines_tenant_id_invoice_id_fee_event_id_key" ON "hire_invoice_lines"("tenant_id", "invoice_id", "fee_event_id");

-- CreateIndex
CREATE INDEX "hire_payments_tenant_id_invoice_id_payment_date_idx" ON "hire_payments"("tenant_id", "invoice_id", "payment_date");

-- CreateIndex
CREATE INDEX "hire_payments_tenant_id_payment_mode_id_idx" ON "hire_payments"("tenant_id", "payment_mode_id");

-- CreateIndex
CREATE INDEX "hire_payments_tenant_id_recorded_by_membership_id_idx" ON "hire_payments"("tenant_id", "recorded_by_membership_id");

-- CreateIndex
CREATE INDEX "hire_credit_notes_tenant_id_client_id_status_idx" ON "hire_credit_notes"("tenant_id", "client_id", "status");

-- CreateIndex
CREATE INDEX "hire_credit_notes_tenant_id_original_invoice_id_idx" ON "hire_credit_notes"("tenant_id", "original_invoice_id");

-- CreateIndex
CREATE INDEX "hire_credit_notes_tenant_id_created_by_membership_id_idx" ON "hire_credit_notes"("tenant_id", "created_by_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_offboardings_placement_id_key" ON "hire_offboardings"("placement_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_offboardings_contract_id_key" ON "hire_offboardings"("contract_id");

-- CreateIndex
CREATE INDEX "hire_offboardings_tenant_id_status_last_working_day_idx" ON "hire_offboardings"("tenant_id", "status", "last_working_day");

-- CreateIndex
CREATE INDEX "hire_offboardings_tenant_id_employee_id_status_idx" ON "hire_offboardings"("tenant_id", "employee_id", "status");

-- CreateIndex
CREATE INDEX "hire_offboardings_tenant_id_offboarding_reason_id_idx" ON "hire_offboardings"("tenant_id", "offboarding_reason_id");

-- CreateIndex
CREATE INDEX "exit_cases_tenant_id_employee_id_status_idx" ON "exit_cases"("tenant_id", "employee_id", "status");

-- CreateIndex
CREATE INDEX "exit_cases_tenant_id_status_confirmed_last_working_day_idx" ON "exit_cases"("tenant_id", "status", "confirmed_last_working_day");

-- CreateIndex
CREATE INDEX "exit_cases_tenant_id_case_owner_membership_id_idx" ON "exit_cases"("tenant_id", "case_owner_membership_id");

-- CreateIndex
CREATE INDEX "exit_documents_tenant_id_status_idx" ON "exit_documents"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "exit_documents_exit_case_id_document_type_key" ON "exit_documents"("exit_case_id", "document_type");

-- CreateIndex
CREATE UNIQUE INDEX "exit_settlements_exit_case_id_key" ON "exit_settlements"("exit_case_id");

-- CreateIndex
CREATE INDEX "exit_settlements_tenant_id_status_idx" ON "exit_settlements"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "exit_settlement_adjustments_tenant_id_exit_settlement_id_cr_idx" ON "exit_settlement_adjustments"("tenant_id", "exit_settlement_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "exit_clearances_exit_case_id_key" ON "exit_clearances"("exit_case_id");

-- CreateIndex
CREATE INDEX "exit_clearances_tenant_id_status_idx" ON "exit_clearances"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "exit_clearance_assets_tenant_id_status_idx" ON "exit_clearance_assets"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "exit_clearance_assets_exit_clearance_id_allocation_id_key" ON "exit_clearance_assets"("exit_clearance_id", "allocation_id");

-- CreateIndex
CREATE UNIQUE INDEX "exit_clearance_departments_exit_clearance_id_department_key_key" ON "exit_clearance_departments"("exit_clearance_id", "department_key");

-- CreateIndex
CREATE UNIQUE INDEX "exit_clearance_access_exit_clearance_id_system_key_key" ON "exit_clearance_access"("exit_clearance_id", "system_key");

-- CreateIndex
CREATE INDEX "exit_clearance_evidence_tenant_id_created_at_idx" ON "exit_clearance_evidence"("tenant_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "exit_clearance_evidence_asset_id_document_id_key" ON "exit_clearance_evidence"("asset_id", "document_id");

-- CreateIndex
CREATE UNIQUE INDEX "exit_clearance_evidence_department_id_document_id_key" ON "exit_clearance_evidence"("department_id", "document_id");

-- CreateIndex
CREATE UNIQUE INDEX "exit_clearance_evidence_access_id_document_id_key" ON "exit_clearance_evidence"("access_id", "document_id");

-- CreateIndex
CREATE INDEX "exit_case_notes_tenant_id_exit_case_id_created_at_idx" ON "exit_case_notes"("tenant_id", "exit_case_id", "created_at");

-- CreateIndex
CREATE INDEX "hire_inductions_tenant_id_onboarding_case_id_status_idx" ON "hire_inductions"("tenant_id", "onboarding_case_id", "status");

-- CreateIndex
CREATE INDEX "hire_inductions_tenant_id_induction_type_status_idx" ON "hire_inductions"("tenant_id", "induction_type", "status");

-- CreateIndex
CREATE UNIQUE INDEX "hire_inductions_tenant_id_onboarding_case_id_induction_type_key" ON "hire_inductions"("tenant_id", "onboarding_case_id", "induction_type");

-- CreateIndex
CREATE INDEX "hire_asset_allocations_tenant_id_onboarding_case_id_provide_idx" ON "hire_asset_allocations"("tenant_id", "onboarding_case_id", "provided_by");

-- CreateIndex
CREATE INDEX "hire_asset_allocations_tenant_id_onboarding_case_id_status_idx" ON "hire_asset_allocations"("tenant_id", "onboarding_case_id", "status");

-- CreateIndex
CREATE INDEX "hire_asset_allocations_tenant_id_asset_access_type_id_idx" ON "hire_asset_allocations"("tenant_id", "asset_access_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "hire_onboarding_completions_onboarding_case_id_key" ON "hire_onboarding_completions"("onboarding_case_id");

-- CreateIndex
CREATE INDEX "hire_onboarding_completions_tenant_id_status_idx" ON "hire_onboarding_completions"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "hire_onboarding_completions_tenant_id_onboarding_case_id_key" ON "hire_onboarding_completions"("tenant_id", "onboarding_case_id");

-- CreateIndex
CREATE INDEX "hire_candidate_submissions_tenant_id_candidate_requisition__idx" ON "hire_candidate_submissions"("tenant_id", "candidate_requisition_id", "submitted_at");

-- CreateIndex
CREATE INDEX "hire_candidate_submissions_tenant_id_status_next_follow_up__idx" ON "hire_candidate_submissions"("tenant_id", "status", "next_follow_up_at");

-- CreateIndex
CREATE INDEX "hire_candidate_submissions_tenant_id_submitted_by_membershi_idx" ON "hire_candidate_submissions"("tenant_id", "submitted_by_membership_id");

-- CreateIndex
CREATE INDEX "hire_candidate_submissions_tenant_id_client_contact_id_idx" ON "hire_candidate_submissions"("tenant_id", "client_contact_id");

-- CreateIndex
CREATE INDEX "hire_screenings_tenant_id_candidate_requisition_id_screenin_idx" ON "hire_screenings"("tenant_id", "candidate_requisition_id", "screening_date");

-- CreateIndex
CREATE INDEX "hire_screenings_tenant_id_outcome_idx" ON "hire_screenings"("tenant_id", "outcome");

-- CreateIndex
CREATE INDEX "hire_screenings_tenant_id_screened_by_membership_id_idx" ON "hire_screenings"("tenant_id", "screened_by_membership_id");

-- CreateIndex
CREATE INDEX "hire_screenings_tenant_id_reason_id_idx" ON "hire_screenings"("tenant_id", "reason_id");

-- CreateIndex
CREATE INDEX "hire_interview_rounds_tenant_id_candidate_requisition_id_st_idx" ON "hire_interview_rounds"("tenant_id", "candidate_requisition_id", "status");

-- CreateIndex
CREATE INDEX "hire_interview_rounds_tenant_id_round_type_id_idx" ON "hire_interview_rounds"("tenant_id", "round_type_id");

-- CreateIndex
CREATE INDEX "hire_interview_rounds_tenant_id_mode_id_idx" ON "hire_interview_rounds"("tenant_id", "mode_id");

-- CreateIndex
CREATE INDEX "hire_interview_rounds_tenant_id_outcome_reason_id_idx" ON "hire_interview_rounds"("tenant_id", "outcome_reason_id");

-- CreateIndex
CREATE INDEX "hire_interview_rounds_tenant_id_scheduled_at_idx" ON "hire_interview_rounds"("tenant_id", "scheduled_at");

-- CreateIndex
CREATE UNIQUE INDEX "hire_interview_rounds_tenant_id_candidate_requisition_id_se_key" ON "hire_interview_rounds"("tenant_id", "candidate_requisition_id", "sequence");

-- CreateIndex
CREATE INDEX "hire_cities_tenant_id_status_city_idx" ON "hire_cities"("tenant_id", "status", "city");

-- CreateIndex
CREATE UNIQUE INDEX "hire_cities_tenant_id_city_state_key" ON "hire_cities"("tenant_id", "city", "state");

-- CreateIndex
CREATE INDEX "hire_designations_tenant_id_status_role_family_idx" ON "hire_designations"("tenant_id", "status", "role_family");

-- CreateIndex
CREATE UNIQUE INDEX "hire_designations_tenant_id_code_key" ON "hire_designations"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "hire_roles_tenant_id_role_family_id_status_idx" ON "hire_roles"("tenant_id", "role_family_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "hire_roles_tenant_id_code_key" ON "hire_roles"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "hire_skills_tenant_id_status_family_idx" ON "hire_skills"("tenant_id", "status", "family");

-- CreateIndex
CREATE UNIQUE INDEX "hire_skills_tenant_id_name_key" ON "hire_skills"("tenant_id", "name");

-- CreateIndex
CREATE INDEX "hire_internal_departments_tenant_id_status_name_idx" ON "hire_internal_departments"("tenant_id", "status", "name");

-- CreateIndex
CREATE UNIQUE INDEX "hire_internal_departments_tenant_id_name_key" ON "hire_internal_departments"("tenant_id", "name");

-- CreateIndex
CREATE INDEX "hire_source_channels_tenant_id_status_channel_idx" ON "hire_source_channels"("tenant_id", "status", "channel");

-- CreateIndex
CREATE UNIQUE INDEX "hire_source_channels_tenant_id_channel_key" ON "hire_source_channels"("tenant_id", "channel");

-- CreateIndex
CREATE INDEX "hire_notice_periods_tenant_id_status_approx_days_idx" ON "hire_notice_periods"("tenant_id", "status", "approx_days");

-- CreateIndex
CREATE UNIQUE INDEX "hire_notice_periods_tenant_id_label_key" ON "hire_notice_periods"("tenant_id", "label");

-- CreateIndex
CREATE INDEX "hire_round_types_tenant_id_status_name_idx" ON "hire_round_types"("tenant_id", "status", "name");

-- CreateIndex
CREATE UNIQUE INDEX "hire_round_types_tenant_id_name_key" ON "hire_round_types"("tenant_id", "name");

-- CreateIndex
CREATE INDEX "hire_interview_modes_tenant_id_status_mode_idx" ON "hire_interview_modes"("tenant_id", "status", "mode");

-- CreateIndex
CREATE UNIQUE INDEX "hire_interview_modes_tenant_id_mode_key" ON "hire_interview_modes"("tenant_id", "mode");

-- CreateIndex
CREATE INDEX "hire_reasons_tenant_id_reason_kind_status_idx" ON "hire_reasons"("tenant_id", "reason_kind", "status");

-- CreateIndex
CREATE INDEX "hire_reasons_tenant_id_category_idx" ON "hire_reasons"("tenant_id", "category");

-- CreateIndex
CREATE UNIQUE INDEX "hire_reasons_tenant_id_reason_kind_value_key" ON "hire_reasons"("tenant_id", "reason_kind", "value");

-- CreateIndex
CREATE INDEX "hire_document_types_tenant_id_status_name_idx" ON "hire_document_types"("tenant_id", "status", "name");

-- CreateIndex
CREATE UNIQUE INDEX "hire_document_types_tenant_id_name_key" ON "hire_document_types"("tenant_id", "name");

-- CreateIndex
CREATE INDEX "hire_letter_templates_tenant_id_status_type_idx" ON "hire_letter_templates"("tenant_id", "status", "type");

-- CreateIndex
CREATE UNIQUE INDEX "hire_letter_templates_tenant_id_type_category_variant_key" ON "hire_letter_templates"("tenant_id", "type", "category_variant");

-- CreateIndex
CREATE INDEX "hire_asset_access_types_tenant_id_status_name_idx" ON "hire_asset_access_types"("tenant_id", "status", "name");

-- CreateIndex
CREATE UNIQUE INDEX "hire_asset_access_types_tenant_id_name_key" ON "hire_asset_access_types"("tenant_id", "name");

-- CreateIndex
CREATE INDEX "hire_fee_types_tenant_id_status_type_idx" ON "hire_fee_types"("tenant_id", "status", "type");

-- CreateIndex
CREATE UNIQUE INDEX "hire_fee_types_tenant_id_type_key" ON "hire_fee_types"("tenant_id", "type");

-- CreateIndex
CREATE INDEX "hire_tax_configs_tenant_id_status_state_idx" ON "hire_tax_configs"("tenant_id", "status", "state");

-- CreateIndex
CREATE UNIQUE INDEX "hire_tax_configs_tenant_id_state_key" ON "hire_tax_configs"("tenant_id", "state");

-- CreateIndex
CREATE INDEX "hire_payment_modes_tenant_id_status_mode_idx" ON "hire_payment_modes"("tenant_id", "status", "mode");

-- CreateIndex
CREATE UNIQUE INDEX "hire_payment_modes_tenant_id_mode_key" ON "hire_payment_modes"("tenant_id", "mode");

-- CreateIndex
CREATE UNIQUE INDEX "platform_admins_user_id_key" ON "platform_admins"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "employees_membership_id_key" ON "employees"("membership_id");

-- CreateIndex
CREATE INDEX "employees_tenant_id_email_idx" ON "employees"("tenant_id", "email");

-- CreateIndex
CREATE INDEX "employees_tenant_id_employee_code_idx" ON "employees"("tenant_id", "employee_code");

-- CreateIndex
CREATE INDEX "employees_tenant_id_archived_at_idx" ON "employees"("tenant_id", "archived_at");

-- CreateIndex
CREATE INDEX "employees_tenant_id_email_archived_at_idx" ON "employees"("tenant_id", "email", "archived_at");

-- CreateIndex
CREATE INDEX "employees_tenant_id_employee_code_archived_at_idx" ON "employees"("tenant_id", "employee_code", "archived_at");

-- CreateIndex
CREATE INDEX "employees_tenant_id_idx" ON "employees"("tenant_id");

-- CreateIndex
CREATE INDEX "employees_tenant_id_employment_status_employee_status_idx" ON "employees"("tenant_id", "employment_status", "employee_status");

-- CreateIndex
CREATE INDEX "employees_department_id_idx" ON "employees"("department_id");

-- CreateIndex
CREATE INDEX "employees_office_id_idx" ON "employees"("office_id");

-- CreateIndex
CREATE INDEX "employees_job_title_id_idx" ON "employees"("job_title_id");

-- CreateIndex
CREATE INDEX "employees_employee_band_id_idx" ON "employees"("employee_band_id");

-- CreateIndex
CREATE INDEX "employees_manager_employee_id_idx" ON "employees"("manager_employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_rejoin_chains_current_employee_id_key" ON "employee_rejoin_chains"("current_employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_rejoin_chains_previous_employee_id_key" ON "employee_rejoin_chains"("previous_employee_id");

-- CreateIndex
CREATE INDEX "employee_rejoin_chains_tenant_id_created_at_idx" ON "employee_rejoin_chains"("tenant_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_tenant_id_created_at_idx" ON "notifications"("tenant_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_tenant_id_expires_at_idx" ON "notifications"("tenant_id", "expires_at");

-- CreateIndex
CREATE INDEX "notification_recipients_tenant_id_membership_id_created_at_idx" ON "notification_recipients"("tenant_id", "membership_id", "created_at");

-- CreateIndex
CREATE INDEX "notification_recipients_tenant_id_membership_id_read_at_idx" ON "notification_recipients"("tenant_id", "membership_id", "read_at");

-- CreateIndex
CREATE INDEX "notification_recipients_tenant_id_employee_id_idx" ON "notification_recipients"("tenant_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "notification_recipients_notification_id_membership_id_key" ON "notification_recipients"("notification_id", "membership_id");

-- CreateIndex
CREATE INDEX "notification_preferences_tenant_id_idx" ON "notification_preferences"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "notification_preferences_tenant_id_category_key" ON "notification_preferences"("tenant_id", "category");

-- CreateIndex
CREATE UNIQUE INDEX "push_devices_token_key" ON "push_devices"("token");

-- CreateIndex
CREATE INDEX "push_devices_tenant_id_membership_id_disabled_at_idx" ON "push_devices"("tenant_id", "membership_id", "disabled_at");

-- CreateIndex
CREATE INDEX "push_devices_tenant_id_employee_id_idx" ON "push_devices"("tenant_id", "employee_id");

-- CreateIndex
CREATE INDEX "birthday_wishes_tenant_id_celebration_type_recipient_employ_idx" ON "birthday_wishes"("tenant_id", "celebration_type", "recipient_employee_id", "celebration_date");

-- CreateIndex
CREATE INDEX "birthday_wishes_tenant_id_celebration_type_sender_employee__idx" ON "birthday_wishes"("tenant_id", "celebration_type", "sender_employee_id", "celebration_date");

-- CreateIndex
CREATE UNIQUE INDEX "birthday_wishes_tenant_id_celebration_type_recipient_employ_key" ON "birthday_wishes"("tenant_id", "celebration_type", "recipient_employee_id", "sender_membership_id", "celebration_date");

-- CreateIndex
CREATE INDEX "employee_celebration_assets_tenant_id_asset_type_idx" ON "employee_celebration_assets"("tenant_id", "asset_type");

-- CreateIndex
CREATE INDEX "employee_celebration_assets_employee_id_idx" ON "employee_celebration_assets"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_celebration_assets_tenant_id_employee_id_asset_typ_key" ON "employee_celebration_assets"("tenant_id", "employee_id", "asset_type");

-- CreateIndex
CREATE INDEX "celebration_events_tenant_id_starts_at_idx" ON "celebration_events"("tenant_id", "starts_at");

-- CreateIndex
CREATE INDEX "celebration_events_tenant_id_audience_scope_starts_at_idx" ON "celebration_events"("tenant_id", "audience_scope", "starts_at");

-- CreateIndex
CREATE INDEX "celebration_events_department_id_idx" ON "celebration_events"("department_id");

-- CreateIndex
CREATE INDEX "celebration_events_office_id_idx" ON "celebration_events"("office_id");

-- CreateIndex
CREATE INDEX "announcements_tenant_id_status_publish_at_idx" ON "announcements"("tenant_id", "status", "publish_at");

-- CreateIndex
CREATE INDEX "announcements_tenant_id_announcement_type_published_at_idx" ON "announcements"("tenant_id", "announcement_type", "published_at");

-- CreateIndex
CREATE INDEX "announcements_tenant_id_is_active_published_at_idx" ON "announcements"("tenant_id", "is_active", "published_at");

-- CreateIndex
CREATE INDEX "announcements_tenant_id_updated_at_idx" ON "announcements"("tenant_id", "updated_at");

-- CreateIndex
CREATE INDEX "announcements_tenant_id_title_idx" ON "announcements"("tenant_id", "title");

-- CreateIndex
CREATE INDEX "announcements_created_by_membership_id_idx" ON "announcements"("created_by_membership_id");

-- CreateIndex
CREATE INDEX "announcements_updated_by_membership_id_idx" ON "announcements"("updated_by_membership_id");

-- CreateIndex
CREATE INDEX "announcement_attachments_tenant_id_announcement_id_created__idx" ON "announcement_attachments"("tenant_id", "announcement_id", "created_at");

-- CreateIndex
CREATE INDEX "announcement_attachments_uploaded_by_membership_id_idx" ON "announcement_attachments"("uploaded_by_membership_id");

-- CreateIndex
CREATE INDEX "announcement_audiences_tenant_id_announcement_id_audience_t_idx" ON "announcement_audiences"("tenant_id", "announcement_id", "audience_type");

-- CreateIndex
CREATE INDEX "announcement_audiences_department_id_idx" ON "announcement_audiences"("department_id");

-- CreateIndex
CREATE INDEX "announcement_audiences_job_title_id_idx" ON "announcement_audiences"("job_title_id");

-- CreateIndex
CREATE INDEX "announcement_audiences_manager_employee_id_idx" ON "announcement_audiences"("manager_employee_id");

-- CreateIndex
CREATE INDEX "announcement_audiences_office_id_idx" ON "announcement_audiences"("office_id");

-- CreateIndex
CREATE INDEX "announcement_audiences_employee_id_idx" ON "announcement_audiences"("employee_id");

-- CreateIndex
CREATE INDEX "announcement_read_statuses_tenant_id_membership_id_read_at_idx" ON "announcement_read_statuses"("tenant_id", "membership_id", "read_at");

-- CreateIndex
CREATE INDEX "announcement_read_statuses_tenant_id_employee_id_idx" ON "announcement_read_statuses"("tenant_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "announcement_read_statuses_announcement_id_membership_id_key" ON "announcement_read_statuses"("announcement_id", "membership_id");

-- CreateIndex
CREATE INDEX "announcement_activities_tenant_id_announcement_id_created_a_idx" ON "announcement_activities"("tenant_id", "announcement_id", "created_at");

-- CreateIndex
CREATE INDEX "announcement_activities_actor_membership_id_idx" ON "announcement_activities"("actor_membership_id");

-- CreateIndex
CREATE INDEX "announcement_activities_actor_employee_id_idx" ON "announcement_activities"("actor_employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "helpdesk_settings_tenant_id_key" ON "helpdesk_settings"("tenant_id");

-- CreateIndex
CREATE INDEX "helpdesk_settings_tenant_id_idx" ON "helpdesk_settings"("tenant_id");

-- CreateIndex
CREATE INDEX "helpdesk_categories_tenant_id_is_active_name_idx" ON "helpdesk_categories"("tenant_id", "is_active", "name");

-- CreateIndex
CREATE UNIQUE INDEX "helpdesk_categories_tenant_id_name_key" ON "helpdesk_categories"("tenant_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "helpdesk_categories_tenant_id_code_key" ON "helpdesk_categories"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "helpdesk_tickets_tenant_id_status_updated_at_idx" ON "helpdesk_tickets"("tenant_id", "status", "updated_at");

-- CreateIndex
CREATE INDEX "helpdesk_tickets_tenant_id_priority_updated_at_idx" ON "helpdesk_tickets"("tenant_id", "priority", "updated_at");

-- CreateIndex
CREATE INDEX "helpdesk_tickets_tenant_id_category_id_updated_at_idx" ON "helpdesk_tickets"("tenant_id", "category_id", "updated_at");

-- CreateIndex
CREATE INDEX "helpdesk_tickets_tenant_id_created_by_membership_id_updated_idx" ON "helpdesk_tickets"("tenant_id", "created_by_membership_id", "updated_at");

-- CreateIndex
CREATE INDEX "helpdesk_tickets_line_manager_membership_id_idx" ON "helpdesk_tickets"("line_manager_membership_id");

-- CreateIndex
CREATE INDEX "helpdesk_tickets_closed_by_membership_id_idx" ON "helpdesk_tickets"("closed_by_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "helpdesk_tickets_tenant_id_ticket_number_key" ON "helpdesk_tickets"("tenant_id", "ticket_number");

-- CreateIndex
CREATE INDEX "helpdesk_ticket_replies_tenant_id_ticket_id_created_at_idx" ON "helpdesk_ticket_replies"("tenant_id", "ticket_id", "created_at");

-- CreateIndex
CREATE INDEX "helpdesk_ticket_replies_author_membership_id_idx" ON "helpdesk_ticket_replies"("author_membership_id");

-- CreateIndex
CREATE INDEX "helpdesk_ticket_replies_author_employee_id_idx" ON "helpdesk_ticket_replies"("author_employee_id");

-- CreateIndex
CREATE INDEX "helpdesk_ticket_attachments_tenant_id_ticket_id_created_at_idx" ON "helpdesk_ticket_attachments"("tenant_id", "ticket_id", "created_at");

-- CreateIndex
CREATE INDEX "helpdesk_ticket_attachments_reply_id_idx" ON "helpdesk_ticket_attachments"("reply_id");

-- CreateIndex
CREATE INDEX "helpdesk_ticket_attachments_uploaded_by_membership_id_idx" ON "helpdesk_ticket_attachments"("uploaded_by_membership_id");

-- CreateIndex
CREATE INDEX "helpdesk_ticket_activities_tenant_id_ticket_id_created_at_idx" ON "helpdesk_ticket_activities"("tenant_id", "ticket_id", "created_at");

-- CreateIndex
CREATE INDEX "helpdesk_ticket_activities_actor_membership_id_idx" ON "helpdesk_ticket_activities"("actor_membership_id");

-- CreateIndex
CREATE INDEX "helpdesk_ticket_activities_actor_employee_id_idx" ON "helpdesk_ticket_activities"("actor_employee_id");

-- CreateIndex
CREATE INDEX "workspace_categories_tenant_id_status_idx" ON "workspace_categories"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "workspace_categories_created_by_membership_id_idx" ON "workspace_categories"("created_by_membership_id");

-- CreateIndex
CREATE INDEX "workspace_categories_created_by_employee_id_idx" ON "workspace_categories"("created_by_employee_id");

-- CreateIndex
CREATE INDEX "workspace_categories_workspace_project_id_idx" ON "workspace_categories"("workspace_project_id");

-- CreateIndex
CREATE UNIQUE INDEX "workspace_categories_tenant_id_workspace_project_id_name_key" ON "workspace_categories"("tenant_id", "workspace_project_id", "name");

-- CreateIndex
CREATE INDEX "workspace_tasks_tenant_id_category_id_archived_at_idx" ON "workspace_tasks"("tenant_id", "category_id", "archived_at");

-- CreateIndex
CREATE INDEX "workspace_tasks_tenant_id_assignee_employee_id_archived_at_idx" ON "workspace_tasks"("tenant_id", "assignee_employee_id", "archived_at");

-- CreateIndex
CREATE INDEX "workspace_tasks_tenant_id_assignee_membership_id_archived_a_idx" ON "workspace_tasks"("tenant_id", "assignee_membership_id", "archived_at");

-- CreateIndex
CREATE INDEX "workspace_tasks_tenant_id_status_due_date_idx" ON "workspace_tasks"("tenant_id", "status", "due_date");

-- CreateIndex
CREATE INDEX "workspace_tasks_tenant_id_start_date_idx" ON "workspace_tasks"("tenant_id", "start_date");

-- CreateIndex
CREATE INDEX "workspace_tasks_created_by_membership_id_idx" ON "workspace_tasks"("created_by_membership_id");

-- CreateIndex
CREATE INDEX "workspace_tasks_workspace_project_id_idx" ON "workspace_tasks"("workspace_project_id");

-- CreateIndex
CREATE INDEX "workspace_task_reviews_tenant_id_reviewer_membership_id_sta_idx" ON "workspace_task_reviews"("tenant_id", "reviewer_membership_id", "status", "submitted_at");

-- CreateIndex
CREATE INDEX "workspace_task_reviews_tenant_id_task_id_submitted_at_idx" ON "workspace_task_reviews"("tenant_id", "task_id", "submitted_at");

-- CreateIndex
CREATE UNIQUE INDEX "workspace_task_reviews_task_id_cycle_number_key" ON "workspace_task_reviews"("task_id", "cycle_number");

-- CreateIndex
CREATE INDEX "workspace_task_review_comments_tenant_id_review_id_created__idx" ON "workspace_task_review_comments"("tenant_id", "review_id", "created_at");

-- CreateIndex
CREATE INDEX "workspace_time_logs_tenant_id_task_id_log_date_idx" ON "workspace_time_logs"("tenant_id", "task_id", "log_date");

-- CreateIndex
CREATE INDEX "workspace_time_logs_employee_id_idx" ON "workspace_time_logs"("employee_id");

-- CreateIndex
CREATE INDEX "workspace_activity_events_tenant_id_category_id_created_at_idx" ON "workspace_activity_events"("tenant_id", "category_id", "created_at");

-- CreateIndex
CREATE INDEX "workspace_activity_events_tenant_id_task_id_created_at_idx" ON "workspace_activity_events"("tenant_id", "task_id", "created_at");

-- CreateIndex
CREATE INDEX "workspace_activity_events_actor_membership_id_idx" ON "workspace_activity_events"("actor_membership_id");

-- CreateIndex
CREATE INDEX "workspace_activity_events_actor_employee_id_idx" ON "workspace_activity_events"("actor_employee_id");

-- CreateIndex
CREATE INDEX "workspace_activity_events_workspace_project_id_created_at_idx" ON "workspace_activity_events"("workspace_project_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "scrum_settings_tenant_id_key" ON "scrum_settings"("tenant_id");

-- CreateIndex
CREATE INDEX "scrum_settings_tenant_id_idx" ON "scrum_settings"("tenant_id");

-- CreateIndex
CREATE INDEX "scrum_projects_tenant_id_status_idx" ON "scrum_projects"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "scrum_projects_created_by_membership_id_idx" ON "scrum_projects"("created_by_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "scrum_projects_tenant_id_project_key_key" ON "scrum_projects"("tenant_id", "project_key");

-- CreateIndex
CREATE INDEX "scrum_project_members_tenant_id_project_id_status_idx" ON "scrum_project_members"("tenant_id", "project_id", "status");

-- CreateIndex
CREATE INDEX "scrum_project_members_tenant_id_membership_id_idx" ON "scrum_project_members"("tenant_id", "membership_id");

-- CreateIndex
CREATE INDEX "scrum_project_members_tenant_id_employee_id_idx" ON "scrum_project_members"("tenant_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "scrum_project_members_tenant_id_project_id_membership_id_key" ON "scrum_project_members"("tenant_id", "project_id", "membership_id");

-- CreateIndex
CREATE INDEX "scrum_epics_tenant_id_project_id_status_idx" ON "scrum_epics"("tenant_id", "project_id", "status");

-- CreateIndex
CREATE INDEX "scrum_sprints_tenant_id_project_id_status_idx" ON "scrum_sprints"("tenant_id", "project_id", "status");

-- CreateIndex
CREATE INDEX "scrum_sprints_tenant_id_start_date_idx" ON "scrum_sprints"("tenant_id", "start_date");

-- CreateIndex
CREATE UNIQUE INDEX "scrum_sprints_tenant_id_project_id_sprint_number_key" ON "scrum_sprints"("tenant_id", "project_id", "sprint_number");

-- CreateIndex
CREATE INDEX "scrum_stories_tenant_id_project_id_sprint_id_status_idx" ON "scrum_stories"("tenant_id", "project_id", "sprint_id", "status");

-- CreateIndex
CREATE INDEX "scrum_stories_tenant_id_project_id_sort_order_idx" ON "scrum_stories"("tenant_id", "project_id", "sort_order");

-- CreateIndex
CREATE INDEX "scrum_stories_assigned_project_member_id_idx" ON "scrum_stories"("assigned_project_member_id");

-- CreateIndex
CREATE INDEX "scrum_stories_created_by_membership_id_idx" ON "scrum_stories"("created_by_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "scrum_stories_tenant_id_story_key_key" ON "scrum_stories"("tenant_id", "story_key");

-- CreateIndex
CREATE INDEX "scrum_story_attachments_tenant_id_story_id_created_at_idx" ON "scrum_story_attachments"("tenant_id", "story_id", "created_at");

-- CreateIndex
CREATE INDEX "scrum_story_attachments_tenant_id_project_id_created_at_idx" ON "scrum_story_attachments"("tenant_id", "project_id", "created_at");

-- CreateIndex
CREATE INDEX "scrum_story_attachments_uploaded_by_membership_id_idx" ON "scrum_story_attachments"("uploaded_by_membership_id");

-- CreateIndex
CREATE INDEX "scrum_tasks_tenant_id_project_id_story_id_status_idx" ON "scrum_tasks"("tenant_id", "project_id", "story_id", "status");

-- CreateIndex
CREATE INDEX "scrum_tasks_tenant_id_assignee_project_member_id_status_idx" ON "scrum_tasks"("tenant_id", "assignee_project_member_id", "status");

-- CreateIndex
CREATE INDEX "scrum_tasks_parent_task_id_idx" ON "scrum_tasks"("parent_task_id");

-- CreateIndex
CREATE INDEX "scrum_tasks_created_by_membership_id_idx" ON "scrum_tasks"("created_by_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "scrum_tasks_tenant_id_task_key_key" ON "scrum_tasks"("tenant_id", "task_key");

-- CreateIndex
CREATE INDEX "scrum_story_comments_tenant_id_story_id_created_at_idx" ON "scrum_story_comments"("tenant_id", "story_id", "created_at");

-- CreateIndex
CREATE INDEX "scrum_story_comments_tenant_id_project_id_created_at_idx" ON "scrum_story_comments"("tenant_id", "project_id", "created_at");

-- CreateIndex
CREATE INDEX "scrum_story_comments_author_membership_id_idx" ON "scrum_story_comments"("author_membership_id");

-- CreateIndex
CREATE INDEX "scrum_task_comments_tenant_id_task_id_created_at_idx" ON "scrum_task_comments"("tenant_id", "task_id", "created_at");

-- CreateIndex
CREATE INDEX "scrum_task_comments_tenant_id_project_id_created_at_idx" ON "scrum_task_comments"("tenant_id", "project_id", "created_at");

-- CreateIndex
CREATE INDEX "scrum_task_comments_author_membership_id_idx" ON "scrum_task_comments"("author_membership_id");

-- CreateIndex
CREATE INDEX "scrum_task_links_tenant_id_project_id_idx" ON "scrum_task_links"("tenant_id", "project_id");

-- CreateIndex
CREATE INDEX "scrum_task_links_source_task_id_idx" ON "scrum_task_links"("source_task_id");

-- CreateIndex
CREATE INDEX "scrum_task_links_target_task_id_idx" ON "scrum_task_links"("target_task_id");

-- CreateIndex
CREATE UNIQUE INDEX "scrum_task_links_tenant_id_source_task_id_target_task_id_li_key" ON "scrum_task_links"("tenant_id", "source_task_id", "target_task_id", "link_type");

-- CreateIndex
CREATE INDEX "scrum_time_logs_tenant_id_project_id_task_id_log_date_idx" ON "scrum_time_logs"("tenant_id", "project_id", "task_id", "log_date");

-- CreateIndex
CREATE INDEX "scrum_time_logs_tenant_id_membership_id_idx" ON "scrum_time_logs"("tenant_id", "membership_id");

-- CreateIndex
CREATE INDEX "scrum_time_logs_tenant_id_employee_id_idx" ON "scrum_time_logs"("tenant_id", "employee_id");

-- CreateIndex
CREATE INDEX "scrum_activity_events_tenant_id_project_id_created_at_idx" ON "scrum_activity_events"("tenant_id", "project_id", "created_at");

-- CreateIndex
CREATE INDEX "scrum_activity_events_tenant_id_entity_type_entity_id_idx" ON "scrum_activity_events"("tenant_id", "entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "scrum_activity_events_actor_membership_id_idx" ON "scrum_activity_events"("actor_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_statutory_details_employee_id_key" ON "employee_statutory_details"("employee_id");

-- CreateIndex
CREATE INDEX "employee_statutory_details_tenant_id_idx" ON "employee_statutory_details"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_bank_details_employee_id_key" ON "employee_bank_details"("employee_id");

-- CreateIndex
CREATE INDEX "employee_bank_details_tenant_id_idx" ON "employee_bank_details"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_personal_details_employee_id_key" ON "employee_personal_details"("employee_id");

-- CreateIndex
CREATE INDEX "employee_personal_details_tenant_id_idx" ON "employee_personal_details"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_health_details_employee_id_key" ON "employee_health_details"("employee_id");

-- CreateIndex
CREATE INDEX "employee_health_details_tenant_id_idx" ON "employee_health_details"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_exit_details_employee_id_key" ON "employee_exit_details"("employee_id");

-- CreateIndex
CREATE INDEX "employee_exit_details_tenant_id_idx" ON "employee_exit_details"("tenant_id");

-- CreateIndex
CREATE INDEX "employee_document_categories_tenant_id_idx" ON "employee_document_categories"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_document_categories_tenant_id_name_key" ON "employee_document_categories"("tenant_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "employee_document_categories_tenant_id_code_key" ON "employee_document_categories"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "employee_documents_tenant_id_idx" ON "employee_documents"("tenant_id");

-- CreateIndex
CREATE INDEX "employee_documents_employee_id_idx" ON "employee_documents"("employee_id");

-- CreateIndex
CREATE INDEX "employee_documents_category_id_idx" ON "employee_documents"("category_id");

-- CreateIndex
CREATE INDEX "employee_document_acknowledgements_tenant_id_employee_id_ac_idx" ON "employee_document_acknowledgements"("tenant_id", "employee_id", "acknowledged_at");

-- CreateIndex
CREATE INDEX "employee_document_acknowledgements_tenant_id_document_id_do_idx" ON "employee_document_acknowledgements"("tenant_id", "document_id", "document_version");

-- CreateIndex
CREATE UNIQUE INDEX "employee_document_acknowledgements_document_id_document_ver_key" ON "employee_document_acknowledgements"("document_id", "document_version");

-- CreateIndex
CREATE INDEX "employee_document_events_tenant_id_employee_id_event_at_idx" ON "employee_document_events"("tenant_id", "employee_id", "event_at");

-- CreateIndex
CREATE INDEX "employee_document_events_tenant_id_document_id_event_at_idx" ON "employee_document_events"("tenant_id", "document_id", "event_at");

-- CreateIndex
CREATE INDEX "employee_document_events_actor_membership_id_idx" ON "employee_document_events"("actor_membership_id");

-- CreateIndex
CREATE INDEX "employee_document_attachments_tenant_id_document_id_sort_or_idx" ON "employee_document_attachments"("tenant_id", "document_id", "sort_order", "created_at");

-- CreateIndex
CREATE INDEX "employee_document_attachments_employee_id_idx" ON "employee_document_attachments"("employee_id");

-- CreateIndex
CREATE INDEX "employee_payslips_tenant_id_idx" ON "employee_payslips"("tenant_id");

-- CreateIndex
CREATE INDEX "employee_payslips_employee_id_idx" ON "employee_payslips"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_payslips_employee_id_pay_month_pay_year_key" ON "employee_payslips"("employee_id", "pay_month", "pay_year");

-- CreateIndex
CREATE INDEX "payroll_periods_tenant_id_status_start_date_idx" ON "payroll_periods"("tenant_id", "status", "start_date");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_periods_tenant_id_period_year_period_month_key" ON "payroll_periods"("tenant_id", "period_year", "period_month");

-- CreateIndex
CREATE INDEX "salary_components_tenant_id_is_active_component_type_idx" ON "salary_components"("tenant_id", "is_active", "component_type");

-- CreateIndex
CREATE UNIQUE INDEX "salary_components_tenant_id_name_key" ON "salary_components"("tenant_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "salary_components_tenant_id_code_key" ON "salary_components"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "salary_structures_tenant_id_is_active_updated_at_idx" ON "salary_structures"("tenant_id", "is_active", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "salary_structures_tenant_id_name_key" ON "salary_structures"("tenant_id", "name");

-- CreateIndex
CREATE INDEX "salary_structure_components_salary_structure_id_sort_order_idx" ON "salary_structure_components"("salary_structure_id", "sort_order");

-- CreateIndex
CREATE INDEX "salary_structure_components_salary_component_id_idx" ON "salary_structure_components"("salary_component_id");

-- CreateIndex
CREATE UNIQUE INDEX "salary_structure_components_salary_structure_id_salary_comp_key" ON "salary_structure_components"("salary_structure_id", "salary_component_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_salary_assignments_supersedes_assignment_id_key" ON "employee_salary_assignments"("supersedes_assignment_id");

-- CreateIndex
CREATE INDEX "employee_salary_assignments_tenant_id_employee_id_effective_idx" ON "employee_salary_assignments"("tenant_id", "employee_id", "effective_from", "effective_to");

-- CreateIndex
CREATE INDEX "employee_salary_assignments_salary_structure_id_idx" ON "employee_salary_assignments"("salary_structure_id");

-- CreateIndex
CREATE INDEX "employee_salary_assignment_recurring_values_salary_componen_idx" ON "employee_salary_assignment_recurring_values"("salary_component_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_salary_assignment_recurring_values_employee_salary_key" ON "employee_salary_assignment_recurring_values"("employee_salary_assignment_id", "salary_component_id");

-- CreateIndex
CREATE INDEX "payroll_runs_tenant_id_payroll_period_id_status_idx" ON "payroll_runs"("tenant_id", "payroll_period_id", "status");

-- CreateIndex
CREATE INDEX "payroll_runs_created_by_membership_id_idx" ON "payroll_runs"("created_by_membership_id");

-- CreateIndex
CREATE INDEX "payroll_runs_reviewed_by_membership_id_idx" ON "payroll_runs"("reviewed_by_membership_id");

-- CreateIndex
CREATE INDEX "payroll_runs_finalized_by_membership_id_idx" ON "payroll_runs"("finalized_by_membership_id");

-- CreateIndex
CREATE INDEX "payroll_run_employees_employee_id_idx" ON "payroll_run_employees"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_run_employees_payroll_run_id_employee_id_key" ON "payroll_run_employees"("payroll_run_id", "employee_id");

-- CreateIndex
CREATE INDEX "payroll_inputs_tenant_id_payroll_period_id_employee_id_idx" ON "payroll_inputs"("tenant_id", "payroll_period_id", "employee_id");

-- CreateIndex
CREATE INDEX "payroll_inputs_tenant_id_payroll_period_id_input_type_idx" ON "payroll_inputs"("tenant_id", "payroll_period_id", "input_type");

-- CreateIndex
CREATE UNIQUE INDEX "payslips_payroll_run_employee_id_key" ON "payslips"("payroll_run_employee_id");

-- CreateIndex
CREATE INDEX "payslips_tenant_id_employee_id_published_at_idx" ON "payslips"("tenant_id", "employee_id", "published_at");

-- CreateIndex
CREATE INDEX "payslips_payroll_period_id_idx" ON "payslips"("payroll_period_id");

-- CreateIndex
CREATE UNIQUE INDEX "payslips_employee_id_payroll_period_id_key" ON "payslips"("employee_id", "payroll_period_id");

-- CreateIndex
CREATE INDEX "tenant_documents_tenant_id_created_at_idx" ON "tenant_documents"("tenant_id", "created_at");

-- CreateIndex
CREATE INDEX "tenant_documents_tenant_id_visible_to_employee_archived_at_idx" ON "tenant_documents"("tenant_id", "visible_to_employee", "archived_at");

-- CreateIndex
CREATE INDEX "tenant_documents_created_by_membership_id_idx" ON "tenant_documents"("created_by_membership_id");

-- CreateIndex
CREATE INDEX "tenant_document_versions_tenant_id_tenant_document_id_versi_idx" ON "tenant_document_versions"("tenant_id", "tenant_document_id", "version_number");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_document_versions_tenant_document_id_version_number_key" ON "tenant_document_versions"("tenant_document_id", "version_number");

-- CreateIndex
CREATE INDEX "asset_categories_tenant_id_is_active_updated_at_idx" ON "asset_categories"("tenant_id", "is_active", "updated_at");

-- CreateIndex
CREATE INDEX "asset_categories_tenant_id_archived_at_created_at_idx" ON "asset_categories"("tenant_id", "archived_at", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "asset_categories_tenant_id_category_name_key" ON "asset_categories"("tenant_id", "category_name");

-- CreateIndex
CREATE UNIQUE INDEX "asset_categories_tenant_id_category_code_key" ON "asset_categories"("tenant_id", "category_code");

-- CreateIndex
CREATE INDEX "assets_tenant_id_status_updated_at_idx" ON "assets"("tenant_id", "status", "updated_at");

-- CreateIndex
CREATE INDEX "assets_tenant_id_item_type_asset_category_idx" ON "assets"("tenant_id", "item_type", "asset_category");

-- CreateIndex
CREATE INDEX "assets_tenant_id_asset_category_id_updated_at_idx" ON "assets"("tenant_id", "asset_category_id", "updated_at");

-- CreateIndex
CREATE INDEX "assets_tenant_id_vendor_id_updated_at_idx" ON "assets"("tenant_id", "vendor_id", "updated_at");

-- CreateIndex
CREATE INDEX "assets_tenant_id_rental_vendor_id_updated_at_idx" ON "assets"("tenant_id", "rental_vendor_id", "updated_at");

-- CreateIndex
CREATE INDEX "assets_tenant_id_amc_vendor_id_updated_at_idx" ON "assets"("tenant_id", "amc_vendor_id", "updated_at");

-- CreateIndex
CREATE INDEX "assets_tenant_id_condition_status_updated_at_idx" ON "assets"("tenant_id", "condition_status", "updated_at");

-- CreateIndex
CREATE INDEX "assets_tenant_id_archived_at_created_at_idx" ON "assets"("tenant_id", "archived_at", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "assets_tenant_id_asset_tag_key" ON "assets"("tenant_id", "asset_tag");

-- CreateIndex
CREATE UNIQUE INDEX "assets_tenant_id_asset_code_key" ON "assets"("tenant_id", "asset_code");

-- CreateIndex
CREATE INDEX "vendors_tenant_id_vendor_name_idx" ON "vendors"("tenant_id", "vendor_name");

-- CreateIndex
CREATE INDEX "vendors_tenant_id_is_active_updated_at_idx" ON "vendors"("tenant_id", "is_active", "updated_at");

-- CreateIndex
CREATE INDEX "vendors_tenant_id_archived_at_idx" ON "vendors"("tenant_id", "archived_at");

-- CreateIndex
CREATE UNIQUE INDEX "vendors_tenant_id_vendor_name_key" ON "vendors"("tenant_id", "vendor_name");

-- CreateIndex
CREATE UNIQUE INDEX "vendors_tenant_id_vendor_code_key" ON "vendors"("tenant_id", "vendor_code");

-- CreateIndex
CREATE INDEX "inventory_items_tenant_id_item_name_idx" ON "inventory_items"("tenant_id", "item_name");

-- CreateIndex
CREATE INDEX "inventory_items_tenant_id_item_code_idx" ON "inventory_items"("tenant_id", "item_code");

-- CreateIndex
CREATE INDEX "inventory_items_tenant_id_current_quantity_minimum_threshol_idx" ON "inventory_items"("tenant_id", "current_quantity", "minimum_threshold");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_items_tenant_id_active_item_code_key" ON "inventory_items"("tenant_id", "active_item_code");

-- CreateIndex
CREATE INDEX "inventory_transactions_tenant_id_inventory_item_id_transact_idx" ON "inventory_transactions"("tenant_id", "inventory_item_id", "transaction_date");

-- CreateIndex
CREATE INDEX "inventory_transactions_tenant_id_vendor_id_idx" ON "inventory_transactions"("tenant_id", "vendor_id");

-- CreateIndex
CREATE INDEX "inventory_transactions_actor_membership_id_idx" ON "inventory_transactions"("actor_membership_id");

-- CreateIndex
CREATE INDEX "asset_rental_contracts_tenant_id_asset_id_is_active_start_d_idx" ON "asset_rental_contracts"("tenant_id", "asset_id", "is_active", "start_date");

-- CreateIndex
CREATE INDEX "asset_rental_contracts_tenant_id_vendor_id_start_date_idx" ON "asset_rental_contracts"("tenant_id", "vendor_id", "start_date");

-- CreateIndex
CREATE INDEX "asset_amc_contracts_tenant_id_asset_id_is_active_start_date_idx" ON "asset_amc_contracts"("tenant_id", "asset_id", "is_active", "start_date");

-- CreateIndex
CREATE INDEX "asset_amc_contracts_tenant_id_vendor_id_start_date_idx" ON "asset_amc_contracts"("tenant_id", "vendor_id", "start_date");

-- CreateIndex
CREATE INDEX "asset_images_tenant_id_asset_id_sort_order_idx" ON "asset_images"("tenant_id", "asset_id", "sort_order");

-- CreateIndex
CREATE INDEX "employee_asset_allocations_tenant_id_employee_id_status_all_idx" ON "employee_asset_allocations"("tenant_id", "employee_id", "status", "allocation_date");

-- CreateIndex
CREATE INDEX "employee_asset_allocations_tenant_id_asset_id_status_alloca_idx" ON "employee_asset_allocations"("tenant_id", "asset_id", "status", "allocation_date");

-- CreateIndex
CREATE INDEX "employee_asset_allocations_allocated_by_membership_id_idx" ON "employee_asset_allocations"("allocated_by_membership_id");

-- CreateIndex
CREATE INDEX "employee_asset_events_tenant_id_asset_id_event_at_idx" ON "employee_asset_events"("tenant_id", "asset_id", "event_at");

-- CreateIndex
CREATE INDEX "employee_asset_events_tenant_id_employee_id_event_at_idx" ON "employee_asset_events"("tenant_id", "employee_id", "event_at");

-- CreateIndex
CREATE INDEX "employee_asset_events_tenant_id_allocation_id_event_at_idx" ON "employee_asset_events"("tenant_id", "allocation_id", "event_at");

-- CreateIndex
CREATE INDEX "employee_asset_events_actor_membership_id_idx" ON "employee_asset_events"("actor_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "employee_asset_events_tenant_id_idempotency_key_key" ON "employee_asset_events"("tenant_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "employee_asset_event_images_tenant_id_employee_asset_event__idx" ON "employee_asset_event_images"("tenant_id", "employee_asset_event_id", "sort_order");

-- CreateIndex
CREATE INDEX "employee_asset_event_images_uploaded_by_membership_id_idx" ON "employee_asset_event_images"("uploaded_by_membership_id");

-- CreateIndex
CREATE INDEX "asset_maintenance_events_tenant_id_asset_id_event_date_idx" ON "asset_maintenance_events"("tenant_id", "asset_id", "event_date");

-- CreateIndex
CREATE INDEX "asset_maintenance_events_tenant_id_event_type_event_date_idx" ON "asset_maintenance_events"("tenant_id", "event_type", "event_date");

-- CreateIndex
CREATE INDEX "asset_maintenance_events_tenant_id_vendor_id_event_date_idx" ON "asset_maintenance_events"("tenant_id", "vendor_id", "event_date");

-- CreateIndex
CREATE INDEX "asset_maintenance_events_actor_membership_id_idx" ON "asset_maintenance_events"("actor_membership_id");

-- CreateIndex
CREATE INDEX "asset_maintenance_event_images_tenant_id_asset_maintenance__idx" ON "asset_maintenance_event_images"("tenant_id", "asset_maintenance_event_id", "sort_order");

-- CreateIndex
CREATE INDEX "asset_maintenance_event_images_uploaded_by_membership_id_idx" ON "asset_maintenance_event_images"("uploaded_by_membership_id");

-- CreateIndex
CREATE INDEX "asset_disposals_tenant_id_asset_id_disposal_date_idx" ON "asset_disposals"("tenant_id", "asset_id", "disposal_date");

-- CreateIndex
CREATE INDEX "asset_disposals_approved_by_membership_id_idx" ON "asset_disposals"("approved_by_membership_id");

-- CreateIndex
CREATE INDEX "asset_disposal_images_tenant_id_asset_disposal_id_sort_orde_idx" ON "asset_disposal_images"("tenant_id", "asset_disposal_id", "sort_order");

-- CreateIndex
CREATE INDEX "asset_disposal_images_uploaded_by_membership_id_idx" ON "asset_disposal_images"("uploaded_by_membership_id");

-- CreateIndex
CREATE INDEX "asset_spaces_tenant_id_is_active_created_at_idx" ON "asset_spaces"("tenant_id", "is_active", "created_at");

-- CreateIndex
CREATE INDEX "asset_spaces_tenant_id_archived_at_created_at_idx" ON "asset_spaces"("tenant_id", "archived_at", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "asset_spaces_tenant_id_code_key" ON "asset_spaces"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "asset_space_allocations_tenant_id_asset_id_status_allocatio_idx" ON "asset_space_allocations"("tenant_id", "asset_id", "status", "allocation_date");

-- CreateIndex
CREATE INDEX "asset_space_allocations_tenant_id_asset_space_id_status_all_idx" ON "asset_space_allocations"("tenant_id", "asset_space_id", "status", "allocation_date");

-- CreateIndex
CREATE INDEX "asset_space_allocations_allocated_by_membership_id_idx" ON "asset_space_allocations"("allocated_by_membership_id");

-- CreateIndex
CREATE INDEX "leave_requests_tenant_id_idx" ON "leave_requests"("tenant_id");

-- CreateIndex
CREATE INDEX "leave_requests_employee_id_idx" ON "leave_requests"("employee_id");

-- CreateIndex
CREATE INDEX "leave_requests_leave_type_id_idx" ON "leave_requests"("leave_type_id");

-- CreateIndex
CREATE INDEX "leave_requests_tenant_id_status_idx" ON "leave_requests"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "leave_requests_attendance_month_idx" ON "leave_requests"("tenant_id", "employee_id", "status", "start_date", "end_date");

-- CreateIndex
CREATE INDEX "leave_requests_created_by_membership_id_idx" ON "leave_requests"("created_by_membership_id");

-- CreateIndex
CREATE INDEX "leave_requests_manager_reviewed_by_membership_id_idx" ON "leave_requests"("manager_reviewed_by_membership_id");

-- CreateIndex
CREATE INDEX "leave_requests_hr_reviewed_by_membership_id_idx" ON "leave_requests"("hr_reviewed_by_membership_id");

-- CreateIndex
CREATE INDEX "leave_requests_reviewed_by_membership_id_idx" ON "leave_requests"("reviewed_by_membership_id");

-- CreateIndex
CREATE INDEX "leave_requests_cancelled_by_membership_id_idx" ON "leave_requests"("cancelled_by_membership_id");

-- CreateIndex
CREATE INDEX "leave_balance_snapshots_tenant_id_leave_year_idx" ON "leave_balance_snapshots"("tenant_id", "leave_year");

-- CreateIndex
CREATE INDEX "leave_balance_snapshots_bucket_id_idx" ON "leave_balance_snapshots"("bucket_id");

-- CreateIndex
CREATE UNIQUE INDEX "leave_balance_snapshots_tenant_id_employee_id_bucket_id_lea_key" ON "leave_balance_snapshots"("tenant_id", "employee_id", "bucket_id", "leave_year");

-- CreateIndex
CREATE INDEX "leave_balance_ledger_tenant_id_employee_id_leave_year_creat_idx" ON "leave_balance_ledger"("tenant_id", "employee_id", "leave_year", "created_at");

-- CreateIndex
CREATE INDEX "leave_balance_ledger_bucket_id_idx" ON "leave_balance_ledger"("bucket_id");

-- CreateIndex
CREATE INDEX "leave_balance_ledger_request_id_idx" ON "leave_balance_ledger"("request_id");

-- CreateIndex
CREATE INDEX "leave_request_allocations_tenant_id_employee_id_leave_year_idx" ON "leave_request_allocations"("tenant_id", "employee_id", "leave_year");

-- CreateIndex
CREATE INDEX "leave_request_allocations_bucket_id_idx" ON "leave_request_allocations"("bucket_id");

-- CreateIndex
CREATE INDEX "leave_request_allocations_request_id_idx" ON "leave_request_allocations"("request_id");

-- CreateIndex
CREATE INDEX "leave_accrual_runs_tenant_id_employee_id_leave_year_idx" ON "leave_accrual_runs"("tenant_id", "employee_id", "leave_year");

-- CreateIndex
CREATE INDEX "leave_accrual_runs_bucket_id_idx" ON "leave_accrual_runs"("bucket_id");

-- CreateIndex
CREATE UNIQUE INDEX "leave_accrual_runs_tenant_id_employee_id_bucket_id_accrual__key" ON "leave_accrual_runs"("tenant_id", "employee_id", "bucket_id", "accrual_month_key");

-- CreateIndex
CREATE UNIQUE INDEX "leave_policy_settings_tenant_id_key" ON "leave_policy_settings"("tenant_id");

-- CreateIndex
CREATE INDEX "leave_policy_settings_tenant_id_idx" ON "leave_policy_settings"("tenant_id");

-- CreateIndex
CREATE INDEX "leave_policy_accrual_slabs_tenant_id_is_active_sort_order_idx" ON "leave_policy_accrual_slabs"("tenant_id", "is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "leave_policy_accrual_slabs_tenant_id_start_day_end_day_key" ON "leave_policy_accrual_slabs"("tenant_id", "start_day", "end_day");

-- CreateIndex
CREATE INDEX "leave_types_tenant_id_idx" ON "leave_types"("tenant_id");

-- CreateIndex
CREATE INDEX "leave_types_bucket_id_idx" ON "leave_types"("bucket_id");

-- CreateIndex
CREATE UNIQUE INDEX "leave_types_tenant_id_name_key" ON "leave_types"("tenant_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "leave_types_tenant_id_code_key" ON "leave_types"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "leave_buckets_tenant_id_status_idx" ON "leave_buckets"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "leave_buckets_tenant_id_is_default_idx" ON "leave_buckets"("tenant_id", "is_default");

-- CreateIndex
CREATE UNIQUE INDEX "leave_buckets_tenant_id_name_key" ON "leave_buckets"("tenant_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "leave_buckets_tenant_id_code_key" ON "leave_buckets"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "email_templates_tenant_id_category_idx" ON "email_templates"("tenant_id", "category");

-- CreateIndex
CREATE INDEX "email_templates_updated_by_membership_id_idx" ON "email_templates"("updated_by_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "email_templates_tenant_id_category_variant_key" ON "email_templates"("tenant_id", "category", "variant");

-- CreateIndex
CREATE UNIQUE INDEX "lop_report_deliveries_idempotency_key_key" ON "lop_report_deliveries"("idempotency_key");

-- CreateIndex
CREATE INDEX "lop_report_deliveries_tenant_id_run_id_idx" ON "lop_report_deliveries"("tenant_id", "run_id");

-- CreateIndex
CREATE INDEX "lop_report_deliveries_tenant_id_period_year_period_month_cr_idx" ON "lop_report_deliveries"("tenant_id", "period_year", "period_month", "created_at");

-- CreateIndex
CREATE INDEX "lop_report_deliveries_tenant_id_manager_employee_id_created_idx" ON "lop_report_deliveries"("tenant_id", "manager_employee_id", "created_at");

-- CreateIndex
CREATE INDEX "lop_report_deliveries_status_created_at_idx" ON "lop_report_deliveries"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "lop_report_runs_schedule_key_key" ON "lop_report_runs"("schedule_key");

-- CreateIndex
CREATE INDEX "lop_report_runs_tenant_id_period_year_period_month_status_idx" ON "lop_report_runs"("tenant_id", "period_year", "period_month", "status");

-- CreateIndex
CREATE INDEX "lop_report_runs_tenant_id_status_started_at_idx" ON "lop_report_runs"("tenant_id", "status", "started_at");

-- CreateIndex
CREATE INDEX "lop_report_runs_lease_expires_at_idx" ON "lop_report_runs"("lease_expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "lop_report_settings_tenant_id_key" ON "lop_report_settings"("tenant_id");

-- CreateIndex
CREATE INDEX "lop_report_settings_updated_by_membership_id_idx" ON "lop_report_settings"("updated_by_membership_id");

-- CreateIndex
CREATE INDEX "departments_tenant_id_idx" ON "departments"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "departments_tenant_id_name_key" ON "departments"("tenant_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "departments_tenant_id_code_key" ON "departments"("tenant_id", "code");

-- CreateIndex
CREATE INDEX "offices_tenant_id_idx" ON "offices"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "offices_tenant_id_name_key" ON "offices"("tenant_id", "name");

-- CreateIndex
CREATE INDEX "job_titles_tenant_id_idx" ON "job_titles"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "job_titles_tenant_id_title_key" ON "job_titles"("tenant_id", "title");

-- CreateIndex
CREATE INDEX "employee_bands_tenant_status_idx" ON "employee_bands"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "employee_bands_tenant_code_key" ON "employee_bands"("tenant_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "employee_bands_tenant_name_key" ON "employee_bands"("tenant_id", "name");

-- CreateIndex
CREATE INDEX "employee_band_assignments_employee_effective_idx" ON "employee_band_assignments"("tenant_id", "employee_id", "effective_from");

-- CreateIndex
CREATE INDEX "employee_band_assignments_band_idx" ON "employee_band_assignments"("tenant_id", "employee_band_id");

-- CreateIndex
CREATE INDEX "employee_band_assignments_changed_by_idx" ON "employee_band_assignments"("tenant_id", "changed_by_membership_id");

-- CreateIndex
CREATE INDEX "work_schedules_tenant_id_idx" ON "work_schedules"("tenant_id");

-- CreateIndex
CREATE UNIQUE INDEX "work_schedules_tenant_id_name_key" ON "work_schedules"("tenant_id", "name");

-- CreateIndex
CREATE INDEX "work_schedule_days_work_schedule_id_idx" ON "work_schedule_days"("work_schedule_id");

-- CreateIndex
CREATE UNIQUE INDEX "work_schedule_days_work_schedule_id_day_of_week_key" ON "work_schedule_days"("work_schedule_id", "day_of_week");

-- CreateIndex
CREATE INDEX "work_schedule_day_breaks_work_schedule_day_id_idx" ON "work_schedule_day_breaks"("work_schedule_day_id");

-- CreateIndex
CREATE INDEX "work_schedule_day_occurrences_work_schedule_day_id_idx" ON "work_schedule_day_occurrences"("work_schedule_day_id");

-- CreateIndex
CREATE UNIQUE INDEX "work_schedule_day_occurrences_work_schedule_day_id_occurren_key" ON "work_schedule_day_occurrences"("work_schedule_day_id", "occurrence_number");

-- CreateIndex
CREATE INDEX "work_schedule_assignments_tenant_id_idx" ON "work_schedule_assignments"("tenant_id");

-- CreateIndex
CREATE INDEX "work_schedule_assignments_work_schedule_id_idx" ON "work_schedule_assignments"("work_schedule_id");

-- CreateIndex
CREATE INDEX "work_schedule_assignments_assignee_idx" ON "work_schedule_assignments"("tenant_id", "assignee_type", "assignee_id");

-- CreateIndex
CREATE INDEX "work_schedule_assignments_assignee_effective_idx" ON "work_schedule_assignments"("tenant_id", "assignee_type", "assignee_id", "effective_from");

-- CreateIndex
CREATE INDEX "work_schedule_assignments_attendance_lookup_idx" ON "work_schedule_assignments"("tenant_id", "assignee_type", "assignee_id", "effective_from", "effective_to");

-- CreateIndex
CREATE INDEX "holidays_tenant_id_idx" ON "holidays"("tenant_id");

-- CreateIndex
CREATE INDEX "holidays_department_id_idx" ON "holidays"("department_id");

-- CreateIndex
CREATE INDEX "holidays_tenant_id_holiday_date_idx" ON "holidays"("tenant_id", "holiday_date");

-- CreateIndex
CREATE INDEX "holidays_department_scope_date_idx" ON "holidays"("tenant_id", "department_id", "scope", "holiday_date");

-- CreateIndex
CREATE INDEX "holidays_tenant_scope_date_idx" ON "holidays"("tenant_id", "scope", "holiday_date");

-- CreateIndex
CREATE INDEX "attendance_days_tenant_id_idx" ON "attendance_days"("tenant_id");

-- CreateIndex
CREATE INDEX "attendance_days_employee_id_idx" ON "attendance_days"("employee_id");

-- CreateIndex
CREATE INDEX "attendance_days_tenant_id_business_date_idx" ON "attendance_days"("tenant_id", "business_date");

-- CreateIndex
CREATE INDEX "attendance_days_employee_month_idx" ON "attendance_days"("tenant_id", "employee_id", "business_date");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_days_tenant_id_employee_id_business_date_key_key" ON "attendance_days"("tenant_id", "employee_id", "business_date_key");

-- CreateIndex
CREATE INDEX "attendance_sessions_attendance_day_id_idx" ON "attendance_sessions"("attendance_day_id");

-- CreateIndex
CREATE INDEX "attendance_sessions_logout_at_idx" ON "attendance_sessions"("logout_at");

-- CreateIndex
CREATE INDEX "attendance_sessions_logout_at_checkout_reminder_sent_at_idx" ON "attendance_sessions"("logout_at", "checkout_reminder_sent_at");

-- CreateIndex
CREATE INDEX "attendance_correction_requests_tenant_id_status_submitted_a_idx" ON "attendance_correction_requests"("tenant_id", "status", "submitted_at");

-- CreateIndex
CREATE INDEX "attendance_correction_requests_tenant_id_employee_id_busine_idx" ON "attendance_correction_requests"("tenant_id", "employee_id", "business_date_key");

-- CreateIndex
CREATE INDEX "attendance_correction_requests_attendance_day_id_idx" ON "attendance_correction_requests"("attendance_day_id");

-- CreateIndex
CREATE INDEX "attendance_correction_requests_attendance_session_id_idx" ON "attendance_correction_requests"("attendance_session_id");

-- CreateIndex
CREATE INDEX "attendance_correction_requests_submitted_by_membership_id_idx" ON "attendance_correction_requests"("submitted_by_membership_id");

-- CreateIndex
CREATE INDEX "attendance_correction_requests_approved_by_membership_id_idx" ON "attendance_correction_requests"("approved_by_membership_id");

-- CreateIndex
CREATE INDEX "attendance_correction_requests_rejected_by_membership_id_idx" ON "attendance_correction_requests"("rejected_by_membership_id");

-- CreateIndex
CREATE INDEX "attendance_breaks_attendance_session_id_idx" ON "attendance_breaks"("attendance_session_id");

-- CreateIndex
CREATE INDEX "attendance_breaks_break_end_at_idx" ON "attendance_breaks"("break_end_at");

-- CreateIndex
CREATE INDEX "attendance_breaks_break_end_at_break_exceeded_reminder_sent_idx" ON "attendance_breaks"("break_end_at", "break_exceeded_reminder_sent_at", "break_start_at");

-- CreateIndex
CREATE INDEX "attendance_break_skip_logs_tenant_id_employee_id_business_d_idx" ON "attendance_break_skip_logs"("tenant_id", "employee_id", "business_date_key");

-- CreateIndex
CREATE INDEX "attendance_break_skip_logs_attendance_day_id_idx" ON "attendance_break_skip_logs"("attendance_day_id");

-- CreateIndex
CREATE INDEX "attendance_break_skip_logs_attendance_session_id_idx" ON "attendance_break_skip_logs"("attendance_session_id");

-- CreateIndex
CREATE INDEX "attendance_report_periods_tenant_id_status_idx" ON "attendance_report_periods"("tenant_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_report_periods_tenant_id_period_year_period_mont_key" ON "attendance_report_periods"("tenant_id", "period_year", "period_month");

-- CreateIndex
CREATE INDEX "attendance_report_days_period_id_employee_id_business_date_idx" ON "attendance_report_days"("period_id", "employee_id", "business_date");

-- CreateIndex
CREATE INDEX "attendance_report_days_tenant_id_business_date_idx" ON "attendance_report_days"("tenant_id", "business_date");

-- CreateIndex
CREATE INDEX "attendance_report_days_period_id_business_date_idx" ON "attendance_report_days"("period_id", "business_date");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_report_days_tenant_id_employee_id_business_date__key" ON "attendance_report_days"("tenant_id", "employee_id", "business_date_key");

-- CreateIndex
CREATE INDEX "attendance_report_adjustments_tenant_id_employee_id_busines_idx" ON "attendance_report_adjustments"("tenant_id", "employee_id", "business_date_key");

-- CreateIndex
CREATE INDEX "attendance_report_adjustments_tenant_id_business_date_idx" ON "attendance_report_adjustments"("tenant_id", "business_date");

-- CreateIndex
CREATE INDEX "attendance_report_day_history_tenant_id_employee_id_busines_idx" ON "attendance_report_day_history"("tenant_id", "employee_id", "business_date_key", "changed_at");

-- CreateIndex
CREATE INDEX "attendance_report_day_history_period_id_changed_at_idx" ON "attendance_report_day_history"("period_id", "changed_at");

-- CreateIndex
CREATE INDEX "workspace_clients_tenant_id_status_idx" ON "workspace_clients"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "workspace_clients_tenant_id_display_name_idx" ON "workspace_clients"("tenant_id", "display_name");

-- CreateIndex
CREATE UNIQUE INDEX "workspace_clients_tenant_id_client_code_key" ON "workspace_clients"("tenant_id", "client_code");

-- CreateIndex
CREATE INDEX "workspace_client_contacts_tenant_id_client_id_is_active_idx" ON "workspace_client_contacts"("tenant_id", "client_id", "is_active");

-- CreateIndex
CREATE INDEX "workspace_projects_tenant_id_client_id_status_idx" ON "workspace_projects"("tenant_id", "client_id", "status");

-- CreateIndex
CREATE INDEX "workspace_projects_tenant_id_manager_employee_id_status_idx" ON "workspace_projects"("tenant_id", "manager_employee_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "workspace_projects_tenant_id_project_code_key" ON "workspace_projects"("tenant_id", "project_code");

-- CreateIndex
CREATE INDEX "workspace_project_members_tenant_id_project_id_removed_at_idx" ON "workspace_project_members"("tenant_id", "project_id", "removed_at");

-- CreateIndex
CREATE INDEX "workspace_project_members_tenant_id_employee_id_removed_at_idx" ON "workspace_project_members"("tenant_id", "employee_id", "removed_at");

-- CreateIndex
CREATE UNIQUE INDEX "workspace_project_members_tenant_id_project_id_employee_id_key" ON "workspace_project_members"("tenant_id", "project_id", "employee_id");

-- CreateIndex
CREATE INDEX "audit_events_tenant_created_at_idx" ON "audit_events"("tenant_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_events_tenant_entity_created_at_idx" ON "audit_events"("tenant_id", "entity_type", "entity_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_events_tenant_action_created_at_idx" ON "audit_events"("tenant_id", "action", "created_at");

-- CreateIndex
CREATE INDEX "audit_events_correlation_id_idx" ON "audit_events"("correlation_id");

-- AddForeignKey
ALTER TABLE "tenant_settings" ADD CONSTRAINT "tenant_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_definitions" ADD CONSTRAINT "performance_review_definitions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_definitions" ADD CONSTRAINT "performance_review_definitions_final_score_column_id_fkey" FOREIGN KEY ("final_score_column_id") REFERENCES "performance_review_definition_columns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_definitions" ADD CONSTRAINT "performance_review_definitions_final_score_weight_column_i_fkey" FOREIGN KEY ("final_score_weight_column_id") REFERENCES "performance_review_definition_columns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_templates" ADD CONSTRAINT "performance_review_templates_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_templates" ADD CONSTRAINT "performance_review_templates_performance_review_definition_fkey" FOREIGN KEY ("performance_review_definition_id") REFERENCES "performance_review_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_templates" ADD CONSTRAINT "performance_review_templates_parent_template_id_fkey" FOREIGN KEY ("parent_template_id") REFERENCES "performance_review_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_template_rows" ADD CONSTRAINT "performance_review_template_rows_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_template_rows" ADD CONSTRAINT "performance_review_template_rows_performance_review_templa_fkey" FOREIGN KEY ("performance_review_template_id") REFERENCES "performance_review_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_template_assignments" ADD CONSTRAINT "performance_review_template_assignments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_template_assignments" ADD CONSTRAINT "performance_review_template_assignments_performance_review_fkey" FOREIGN KEY ("performance_review_template_id") REFERENCES "performance_review_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_template_assignments" ADD CONSTRAINT "performance_review_template_assignments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_template_cells" ADD CONSTRAINT "performance_review_template_cells_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_template_cells" ADD CONSTRAINT "performance_review_template_cells_row_fkey" FOREIGN KEY ("performance_review_template_row_id") REFERENCES "performance_review_template_rows"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_template_cells" ADD CONSTRAINT "performance_review_template_cells_template_fkey" FOREIGN KEY ("performance_review_template_id") REFERENCES "performance_review_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_template_cells" ADD CONSTRAINT "performance_review_template_cells_performance_review_defin_fkey" FOREIGN KEY ("performance_review_definition_column_id") REFERENCES "performance_review_definition_columns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_template_cells" ADD CONSTRAINT "performance_review_template_cells_attachment_id_fkey" FOREIGN KEY ("attachment_id") REFERENCES "tenant_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_definition_columns" ADD CONSTRAINT "performance_review_definition_columns_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_definition_columns" ADD CONSTRAINT "performance_review_definition_columns_performance_review_d_fkey" FOREIGN KEY ("performance_review_definition_id") REFERENCES "performance_review_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_performance_reviews" ADD CONSTRAINT "employee_performance_reviews_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_performance_reviews" ADD CONSTRAINT "employee_performance_reviews_performance_review_template_i_fkey" FOREIGN KEY ("performance_review_template_id") REFERENCES "performance_review_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_performance_reviews" ADD CONSTRAINT "employee_performance_reviews_performance_review_definition_fkey" FOREIGN KEY ("performance_review_definition_id") REFERENCES "performance_review_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_performance_reviews" ADD CONSTRAINT "employee_performance_reviews_performance_review_template_a_fkey" FOREIGN KEY ("performance_review_template_assignment_id") REFERENCES "performance_review_template_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_performance_reviews" ADD CONSTRAINT "employee_performance_reviews_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_performance_reviews" ADD CONSTRAINT "employee_performance_reviews_final_score_band_id_fkey" FOREIGN KEY ("final_score_band_id") REFERENCES "performance_review_score_bands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_score_bands" ADD CONSTRAINT "performance_review_score_bands_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_performance_review_stages" ADD CONSTRAINT "employee_performance_review_stages_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_performance_review_stages" ADD CONSTRAINT "employee_performance_review_stages_employee_performance_re_fkey" FOREIGN KEY ("employee_performance_review_id") REFERENCES "employee_performance_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_performance_review_stages" ADD CONSTRAINT "employee_performance_review_stages_submitted_by_membership_fkey" FOREIGN KEY ("submitted_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_performance_review_rows" ADD CONSTRAINT "employee_performance_review_rows_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_performance_review_rows" ADD CONSTRAINT "employee_performance_review_rows_employee_performance_revi_fkey" FOREIGN KEY ("employee_performance_review_id") REFERENCES "employee_performance_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_performance_review_rows" ADD CONSTRAINT "employee_performance_review_rows_performance_review_templa_fkey" FOREIGN KEY ("performance_review_template_row_id") REFERENCES "performance_review_template_rows"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_performance_review_cells" ADD CONSTRAINT "employee_performance_review_cells_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_performance_review_cells" ADD CONSTRAINT "employee_performance_review_cells_row_fkey" FOREIGN KEY ("employee_performance_review_row_id") REFERENCES "employee_performance_review_rows"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_performance_review_cells" ADD CONSTRAINT "employee_performance_review_cells_review_fkey" FOREIGN KEY ("employee_performance_review_id") REFERENCES "employee_performance_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_performance_review_cells" ADD CONSTRAINT "employee_performance_review_cells_performance_review_defin_fkey" FOREIGN KEY ("performance_review_definition_column_id") REFERENCES "performance_review_definition_columns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_performance_review_cells" ADD CONSTRAINT "employee_performance_review_cells_attachment_id_fkey" FOREIGN KEY ("attachment_id") REFERENCES "tenant_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_column_sources" ADD CONSTRAINT "performance_review_column_sources_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_column_sources" ADD CONSTRAINT "performance_review_column_sources_computed_column_id_fkey" FOREIGN KEY ("computed_column_id") REFERENCES "performance_review_definition_columns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_column_sources" ADD CONSTRAINT "performance_review_column_sources_source_column_id_fkey" FOREIGN KEY ("source_column_id") REFERENCES "performance_review_definition_columns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_template_columns" ADD CONSTRAINT "performance_review_template_columns_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_template_columns" ADD CONSTRAINT "performance_review_template_columns_performance_review_tem_fkey" FOREIGN KEY ("performance_review_template_id") REFERENCES "performance_review_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_template_column_sources" ADD CONSTRAINT "performance_review_template_column_sources_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_template_column_sources" ADD CONSTRAINT "performance_review_template_column_sources_computed_column_fkey" FOREIGN KEY ("computed_column_id") REFERENCES "performance_review_template_columns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "performance_review_template_column_sources" ADD CONSTRAINT "performance_review_template_column_sources_source_column_i_fkey" FOREIGN KEY ("source_column_id") REFERENCES "performance_review_template_columns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_onboarding_invites" ADD CONSTRAINT "tenant_onboarding_invites_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_onboarding_invites" ADD CONSTRAINT "tenant_onboarding_invites_claimed_by_user_id_fkey" FOREIGN KEY ("claimed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "module_role_assignments" ADD CONSTRAINT "module_role_assignments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "module_role_assignments" ADD CONSTRAINT "module_role_assignments_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "module_role_assignments" ADD CONSTRAINT "module_role_assignments_assigned_by_membership_id_fkey" FOREIGN KEY ("assigned_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_activity_events" ADD CONSTRAINT "hire_activity_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_activity_events" ADD CONSTRAINT "hire_activity_events_actor_membership_id_fkey" FOREIGN KEY ("actor_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_clients" ADD CONSTRAINT "hire_clients_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_clients" ADD CONSTRAINT "hire_clients_account_owner_membership_id_fkey" FOREIGN KEY ("account_owner_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_client_locations" ADD CONSTRAINT "hire_client_locations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_client_locations" ADD CONSTRAINT "hire_client_locations_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "hire_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_client_locations" ADD CONSTRAINT "hire_client_locations_city_id_fkey" FOREIGN KEY ("city_id") REFERENCES "hire_cities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_client_contacts" ADD CONSTRAINT "hire_client_contacts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_client_contacts" ADD CONSTRAINT "hire_client_contacts_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "hire_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_client_billing_configs" ADD CONSTRAINT "hire_client_billing_configs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_client_billing_configs" ADD CONSTRAINT "hire_client_billing_configs_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "hire_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_client_round_configs" ADD CONSTRAINT "hire_client_round_configs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_client_round_configs" ADD CONSTRAINT "hire_client_round_configs_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "hire_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_client_round_configs" ADD CONSTRAINT "hire_client_round_configs_role_family_id_fkey" FOREIGN KEY ("role_family_id") REFERENCES "hire_designations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requirements" ADD CONSTRAINT "hire_requirements_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requirements" ADD CONSTRAINT "hire_requirements_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "hire_clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requirements" ADD CONSTRAINT "hire_requirements_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requirements" ADD CONSTRAINT "hire_requirements_reviewed_by_membership_id_fkey" FOREIGN KEY ("reviewed_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requirements" ADD CONSTRAINT "hire_requirements_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "hire_requisitions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requirement_approvals" ADD CONSTRAINT "hire_requirement_approvals_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requirement_approvals" ADD CONSTRAINT "hire_requirement_approvals_requirement_id_fkey" FOREIGN KEY ("requirement_id") REFERENCES "hire_requirements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requirement_approvals" ADD CONSTRAINT "hire_requirement_approvals_acted_by_membership_id_fkey" FOREIGN KEY ("acted_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requisitions" ADD CONSTRAINT "hire_requisitions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requisitions" ADD CONSTRAINT "hire_requisitions_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "hire_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requisitions" ADD CONSTRAINT "hire_requisitions_role_family_id_fkey" FOREIGN KEY ("role_family_id") REFERENCES "hire_designations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requisitions" ADD CONSTRAINT "hire_requisitions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "hire_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requisitions" ADD CONSTRAINT "hire_requisitions_client_location_id_fkey" FOREIGN KEY ("client_location_id") REFERENCES "hire_client_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requisitions" ADD CONSTRAINT "hire_requisitions_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requisitions" ADD CONSTRAINT "hire_requisitions_account_owner_membership_id_fkey" FOREIGN KEY ("account_owner_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requisition_skills" ADD CONSTRAINT "hire_requisition_skills_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requisition_skills" ADD CONSTRAINT "hire_requisition_skills_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "hire_requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requisition_skills" ADD CONSTRAINT "hire_requisition_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "hire_skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requisition_rounds" ADD CONSTRAINT "hire_requisition_rounds_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requisition_rounds" ADD CONSTRAINT "hire_requisition_rounds_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "hire_requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_requisition_rounds" ADD CONSTRAINT "hire_requisition_rounds_round_type_id_fkey" FOREIGN KEY ("round_type_id") REFERENCES "hire_round_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidates" ADD CONSTRAINT "hire_candidates_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidates" ADD CONSTRAINT "hire_candidates_current_city_id_fkey" FOREIGN KEY ("current_city_id") REFERENCES "hire_cities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidates" ADD CONSTRAINT "hire_candidates_notice_period_id_fkey" FOREIGN KEY ("notice_period_id") REFERENCES "hire_notice_periods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidates" ADD CONSTRAINT "hire_candidates_owner_membership_id_fkey" FOREIGN KEY ("owner_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidates" ADD CONSTRAINT "hire_candidates_default_source_channel_id_fkey" FOREIGN KEY ("default_source_channel_id") REFERENCES "hire_source_channels"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidates" ADD CONSTRAINT "hire_candidates_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidates" ADD CONSTRAINT "hire_candidates_updated_by_membership_id_fkey" FOREIGN KEY ("updated_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidate_skills" ADD CONSTRAINT "hire_candidate_skills_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidate_skills" ADD CONSTRAINT "hire_candidate_skills_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "hire_candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidate_skills" ADD CONSTRAINT "hire_candidate_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "hire_skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidate_requisitions" ADD CONSTRAINT "hire_candidate_requisitions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidate_requisitions" ADD CONSTRAINT "hire_candidate_requisitions_candidate_id_fkey" FOREIGN KEY ("candidate_id") REFERENCES "hire_candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidate_requisitions" ADD CONSTRAINT "hire_candidate_requisitions_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "hire_requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidate_requisitions" ADD CONSTRAINT "hire_candidate_requisitions_source_channel_id_fkey" FOREIGN KEY ("source_channel_id") REFERENCES "hire_source_channels"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidate_requisitions" ADD CONSTRAINT "hire_candidate_requisitions_owner_membership_id_fkey" FOREIGN KEY ("owner_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_selections" ADD CONSTRAINT "hire_selections_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_selections" ADD CONSTRAINT "hire_selections_candidate_requisition_id_fkey" FOREIGN KEY ("candidate_requisition_id") REFERENCES "hire_candidate_requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_selections" ADD CONSTRAINT "hire_selections_recommended_by_membership_id_fkey" FOREIGN KEY ("recommended_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_selections" ADD CONSTRAINT "hire_selections_approved_by_membership_id_fkey" FOREIGN KEY ("approved_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_offers" ADD CONSTRAINT "hire_offers_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_offers" ADD CONSTRAINT "hire_offers_candidate_requisition_id_fkey" FOREIGN KEY ("candidate_requisition_id") REFERENCES "hire_candidate_requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_offers" ADD CONSTRAINT "hire_offers_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_offers" ADD CONSTRAINT "hire_offers_approved_by_membership_id_fkey" FOREIGN KEY ("approved_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_offers" ADD CONSTRAINT "hire_offers_released_by_membership_id_fkey" FOREIGN KEY ("released_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_offers" ADD CONSTRAINT "hire_offers_responded_by_membership_id_fkey" FOREIGN KEY ("responded_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_onboarding_cases" ADD CONSTRAINT "hire_onboarding_cases_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_onboarding_cases" ADD CONSTRAINT "hire_onboarding_cases_candidate_requisition_id_fkey" FOREIGN KEY ("candidate_requisition_id") REFERENCES "hire_candidate_requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_onboarding_cases" ADD CONSTRAINT "hire_onboarding_cases_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "hire_offers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_onboarding_cases" ADD CONSTRAINT "hire_onboarding_cases_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_onboarding_cases" ADD CONSTRAINT "hire_onboarding_cases_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "hire_placements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_onboarding_cases" ADD CONSTRAINT "hire_onboarding_cases_started_by_membership_id_fkey" FOREIGN KEY ("started_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_prejoining" ADD CONSTRAINT "hire_prejoining_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_prejoining" ADD CONSTRAINT "hire_prejoining_onboarding_case_id_fkey" FOREIGN KEY ("onboarding_case_id") REFERENCES "hire_onboarding_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_prejoining" ADD CONSTRAINT "hire_prejoining_withdrawn_reason_id_fkey" FOREIGN KEY ("withdrawn_reason_id") REFERENCES "hire_reasons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_onboarding_documents" ADD CONSTRAINT "hire_onboarding_documents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_onboarding_documents" ADD CONSTRAINT "hire_onboarding_documents_onboarding_case_id_fkey" FOREIGN KEY ("onboarding_case_id") REFERENCES "hire_onboarding_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_onboarding_documents" ADD CONSTRAINT "hire_onboarding_documents_document_type_id_fkey" FOREIGN KEY ("document_type_id") REFERENCES "hire_document_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_onboarding_documents" ADD CONSTRAINT "hire_onboarding_documents_verified_by_membership_id_fkey" FOREIGN KEY ("verified_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_joinings" ADD CONSTRAINT "hire_joinings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_joinings" ADD CONSTRAINT "hire_joinings_onboarding_case_id_fkey" FOREIGN KEY ("onboarding_case_id") REFERENCES "hire_onboarding_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_joinings" ADD CONSTRAINT "hire_joinings_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_placements" ADD CONSTRAINT "hire_placements_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_placements" ADD CONSTRAINT "hire_placements_candidate_requisition_id_fkey" FOREIGN KEY ("candidate_requisition_id") REFERENCES "hire_candidate_requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_placements" ADD CONSTRAINT "hire_placements_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "hire_offers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_placements" ADD CONSTRAINT "hire_placements_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_placements" ADD CONSTRAINT "hire_placements_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "hire_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_contracts" ADD CONSTRAINT "hire_contracts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_contracts" ADD CONSTRAINT "hire_contracts_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "hire_placements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_contracts" ADD CONSTRAINT "hire_contracts_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_contracts" ADD CONSTRAINT "hire_contracts_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "hire_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_contracts" ADD CONSTRAINT "hire_contracts_current_term_id_fkey" FOREIGN KEY ("current_term_id") REFERENCES "hire_contract_terms"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_contract_terms" ADD CONSTRAINT "hire_contract_terms_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_contract_terms" ADD CONSTRAINT "hire_contract_terms_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "hire_contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_conversion_events" ADD CONSTRAINT "hire_conversion_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_conversion_events" ADD CONSTRAINT "hire_conversion_events_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "hire_contracts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_fee_events" ADD CONSTRAINT "hire_fee_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_fee_events" ADD CONSTRAINT "hire_fee_events_fee_type_id_fkey" FOREIGN KEY ("fee_type_id") REFERENCES "hire_fee_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_fee_events" ADD CONSTRAINT "hire_fee_events_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "hire_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_fee_events" ADD CONSTRAINT "hire_fee_events_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "hire_placements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_fee_events" ADD CONSTRAINT "hire_fee_events_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "hire_contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_fee_events" ADD CONSTRAINT "hire_fee_events_conversion_event_id_fkey" FOREIGN KEY ("conversion_event_id") REFERENCES "hire_conversion_events"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_invoices" ADD CONSTRAINT "hire_invoices_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_invoices" ADD CONSTRAINT "hire_invoices_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "hire_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_invoices" ADD CONSTRAINT "hire_invoices_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_invoices" ADD CONSTRAINT "hire_invoices_approved_by_membership_id_fkey" FOREIGN KEY ("approved_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_invoice_lines" ADD CONSTRAINT "hire_invoice_lines_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_invoice_lines" ADD CONSTRAINT "hire_invoice_lines_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "hire_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_invoice_lines" ADD CONSTRAINT "hire_invoice_lines_fee_event_id_fkey" FOREIGN KEY ("fee_event_id") REFERENCES "hire_fee_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_payments" ADD CONSTRAINT "hire_payments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_payments" ADD CONSTRAINT "hire_payments_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "hire_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_payments" ADD CONSTRAINT "hire_payments_payment_mode_id_fkey" FOREIGN KEY ("payment_mode_id") REFERENCES "hire_payment_modes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_payments" ADD CONSTRAINT "hire_payments_recorded_by_membership_id_fkey" FOREIGN KEY ("recorded_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_credit_notes" ADD CONSTRAINT "hire_credit_notes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_credit_notes" ADD CONSTRAINT "hire_credit_notes_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "hire_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_credit_notes" ADD CONSTRAINT "hire_credit_notes_original_invoice_id_fkey" FOREIGN KEY ("original_invoice_id") REFERENCES "hire_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_credit_notes" ADD CONSTRAINT "hire_credit_notes_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_offboardings" ADD CONSTRAINT "hire_offboardings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_offboardings" ADD CONSTRAINT "hire_offboardings_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "hire_placements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_offboardings" ADD CONSTRAINT "hire_offboardings_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "hire_contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_offboardings" ADD CONSTRAINT "hire_offboardings_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_offboardings" ADD CONSTRAINT "hire_offboardings_offboarding_reason_id_fkey" FOREIGN KEY ("offboarding_reason_id") REFERENCES "hire_reasons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_cases" ADD CONSTRAINT "exit_cases_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_cases" ADD CONSTRAINT "exit_cases_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_cases" ADD CONSTRAINT "exit_cases_case_owner_membership_id_fkey" FOREIGN KEY ("case_owner_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_documents" ADD CONSTRAINT "exit_documents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_documents" ADD CONSTRAINT "exit_documents_exit_case_id_fkey" FOREIGN KEY ("exit_case_id") REFERENCES "exit_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_settlements" ADD CONSTRAINT "exit_settlements_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_settlements" ADD CONSTRAINT "exit_settlements_exit_case_id_fkey" FOREIGN KEY ("exit_case_id") REFERENCES "exit_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_settlements" ADD CONSTRAINT "exit_settlements_approved_by_membership_id_fkey" FOREIGN KEY ("approved_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_settlement_adjustments" ADD CONSTRAINT "exit_settlement_adjustments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_settlement_adjustments" ADD CONSTRAINT "exit_settlement_adjustments_exit_settlement_id_fkey" FOREIGN KEY ("exit_settlement_id") REFERENCES "exit_settlements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_settlement_adjustments" ADD CONSTRAINT "exit_settlement_adjustments_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearances" ADD CONSTRAINT "exit_clearances_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearances" ADD CONSTRAINT "exit_clearances_exit_case_id_fkey" FOREIGN KEY ("exit_case_id") REFERENCES "exit_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearances" ADD CONSTRAINT "exit_clearances_completed_by_membership_id_fkey" FOREIGN KEY ("completed_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_assets" ADD CONSTRAINT "exit_clearance_assets_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_assets" ADD CONSTRAINT "exit_clearance_assets_exit_clearance_id_fkey" FOREIGN KEY ("exit_clearance_id") REFERENCES "exit_clearances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_assets" ADD CONSTRAINT "exit_clearance_assets_allocation_id_fkey" FOREIGN KEY ("allocation_id") REFERENCES "employee_asset_allocations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_assets" ADD CONSTRAINT "exit_clearance_assets_recovered_by_membership_id_fkey" FOREIGN KEY ("recovered_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_assets" ADD CONSTRAINT "exit_clearance_assets_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "tenant_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_departments" ADD CONSTRAINT "exit_clearance_departments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_departments" ADD CONSTRAINT "exit_clearance_departments_exit_clearance_id_fkey" FOREIGN KEY ("exit_clearance_id") REFERENCES "exit_clearances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_departments" ADD CONSTRAINT "exit_clearance_departments_completed_by_membership_id_fkey" FOREIGN KEY ("completed_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_departments" ADD CONSTRAINT "exit_clearance_departments_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "tenant_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_access" ADD CONSTRAINT "exit_clearance_access_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_access" ADD CONSTRAINT "exit_clearance_access_exit_clearance_id_fkey" FOREIGN KEY ("exit_clearance_id") REFERENCES "exit_clearances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_access" ADD CONSTRAINT "exit_clearance_access_completed_by_membership_id_fkey" FOREIGN KEY ("completed_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_access" ADD CONSTRAINT "exit_clearance_access_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "tenant_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_evidence" ADD CONSTRAINT "exit_clearance_evidence_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_evidence" ADD CONSTRAINT "exit_clearance_evidence_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "tenant_documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_evidence" ADD CONSTRAINT "exit_clearance_evidence_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "exit_clearance_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_evidence" ADD CONSTRAINT "exit_clearance_evidence_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "exit_clearance_departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_clearance_evidence" ADD CONSTRAINT "exit_clearance_evidence_access_id_fkey" FOREIGN KEY ("access_id") REFERENCES "exit_clearance_access"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_case_notes" ADD CONSTRAINT "exit_case_notes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_case_notes" ADD CONSTRAINT "exit_case_notes_exit_case_id_fkey" FOREIGN KEY ("exit_case_id") REFERENCES "exit_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exit_case_notes" ADD CONSTRAINT "exit_case_notes_author_membership_id_fkey" FOREIGN KEY ("author_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_inductions" ADD CONSTRAINT "hire_inductions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_inductions" ADD CONSTRAINT "hire_inductions_onboarding_case_id_fkey" FOREIGN KEY ("onboarding_case_id") REFERENCES "hire_onboarding_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_asset_allocations" ADD CONSTRAINT "hire_asset_allocations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_asset_allocations" ADD CONSTRAINT "hire_asset_allocations_onboarding_case_id_fkey" FOREIGN KEY ("onboarding_case_id") REFERENCES "hire_onboarding_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_asset_allocations" ADD CONSTRAINT "hire_asset_allocations_asset_access_type_id_fkey" FOREIGN KEY ("asset_access_type_id") REFERENCES "hire_asset_access_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_onboarding_completions" ADD CONSTRAINT "hire_onboarding_completions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_onboarding_completions" ADD CONSTRAINT "hire_onboarding_completions_onboarding_case_id_fkey" FOREIGN KEY ("onboarding_case_id") REFERENCES "hire_onboarding_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidate_submissions" ADD CONSTRAINT "hire_candidate_submissions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidate_submissions" ADD CONSTRAINT "hire_candidate_submissions_candidate_requisition_id_fkey" FOREIGN KEY ("candidate_requisition_id") REFERENCES "hire_candidate_requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidate_submissions" ADD CONSTRAINT "hire_candidate_submissions_submitted_by_membership_id_fkey" FOREIGN KEY ("submitted_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_candidate_submissions" ADD CONSTRAINT "hire_candidate_submissions_client_contact_id_fkey" FOREIGN KEY ("client_contact_id") REFERENCES "hire_client_contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_screenings" ADD CONSTRAINT "hire_screenings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_screenings" ADD CONSTRAINT "hire_screenings_candidate_requisition_id_fkey" FOREIGN KEY ("candidate_requisition_id") REFERENCES "hire_candidate_requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_screenings" ADD CONSTRAINT "hire_screenings_screened_by_membership_id_fkey" FOREIGN KEY ("screened_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_screenings" ADD CONSTRAINT "hire_screenings_confirmed_notice_period_id_fkey" FOREIGN KEY ("confirmed_notice_period_id") REFERENCES "hire_notice_periods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_screenings" ADD CONSTRAINT "hire_screenings_reason_id_fkey" FOREIGN KEY ("reason_id") REFERENCES "hire_reasons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_interview_rounds" ADD CONSTRAINT "hire_interview_rounds_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_interview_rounds" ADD CONSTRAINT "hire_interview_rounds_candidate_requisition_id_fkey" FOREIGN KEY ("candidate_requisition_id") REFERENCES "hire_candidate_requisitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_interview_rounds" ADD CONSTRAINT "hire_interview_rounds_round_type_id_fkey" FOREIGN KEY ("round_type_id") REFERENCES "hire_round_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_interview_rounds" ADD CONSTRAINT "hire_interview_rounds_mode_id_fkey" FOREIGN KEY ("mode_id") REFERENCES "hire_interview_modes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_interview_rounds" ADD CONSTRAINT "hire_interview_rounds_outcome_reason_id_fkey" FOREIGN KEY ("outcome_reason_id") REFERENCES "hire_reasons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_interview_rounds" ADD CONSTRAINT "hire_interview_rounds_scheduled_by_membership_id_fkey" FOREIGN KEY ("scheduled_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_roles" ADD CONSTRAINT "hire_roles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_roles" ADD CONSTRAINT "hire_roles_role_family_id_fkey" FOREIGN KEY ("role_family_id") REFERENCES "hire_designations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_fee_types" ADD CONSTRAINT "hire_fee_types_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_tax_configs" ADD CONSTRAINT "hire_tax_configs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hire_payment_modes" ADD CONSTRAINT "hire_payment_modes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_admins" ADD CONSTRAINT "platform_admins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_office_id_fkey" FOREIGN KEY ("office_id") REFERENCES "offices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_job_title_id_fkey" FOREIGN KEY ("job_title_id") REFERENCES "job_titles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_employee_band_id_fkey" FOREIGN KEY ("employee_band_id") REFERENCES "employee_bands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_manager_employee_id_fkey" FOREIGN KEY ("manager_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_rejoin_chains" ADD CONSTRAINT "employee_rejoin_chains_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_rejoin_chains" ADD CONSTRAINT "employee_rejoin_chains_current_employee_id_fkey" FOREIGN KEY ("current_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_rejoin_chains" ADD CONSTRAINT "employee_rejoin_chains_previous_employee_id_fkey" FOREIGN KEY ("previous_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_rejoin_chains" ADD CONSTRAINT "employee_rejoin_chains_current_membership_id_fkey" FOREIGN KEY ("current_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_rejoin_chains" ADD CONSTRAINT "employee_rejoin_chains_previous_membership_id_fkey" FOREIGN KEY ("previous_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_rejoin_chains" ADD CONSTRAINT "employee_rejoin_chains_confirmed_by_membership_id_fkey" FOREIGN KEY ("confirmed_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_recipients" ADD CONSTRAINT "notification_recipients_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_recipients" ADD CONSTRAINT "notification_recipients_notification_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "notifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_recipients" ADD CONSTRAINT "notification_recipients_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_recipients" ADD CONSTRAINT "notification_recipients_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_devices" ADD CONSTRAINT "push_devices_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_devices" ADD CONSTRAINT "push_devices_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_devices" ADD CONSTRAINT "push_devices_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "birthday_wishes" ADD CONSTRAINT "birthday_wishes_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "birthday_wishes" ADD CONSTRAINT "birthday_wishes_recipient_employee_id_fkey" FOREIGN KEY ("recipient_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "birthday_wishes" ADD CONSTRAINT "birthday_wishes_sender_employee_id_fkey" FOREIGN KEY ("sender_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "birthday_wishes" ADD CONSTRAINT "birthday_wishes_sender_membership_id_fkey" FOREIGN KEY ("sender_membership_id") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_celebration_assets" ADD CONSTRAINT "employee_celebration_assets_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_celebration_assets" ADD CONSTRAINT "employee_celebration_assets_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_celebration_assets" ADD CONSTRAINT "employee_celebration_assets_uploaded_by_membership_id_fkey" FOREIGN KEY ("uploaded_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "celebration_events" ADD CONSTRAINT "celebration_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "celebration_events" ADD CONSTRAINT "celebration_events_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "celebration_events" ADD CONSTRAINT "celebration_events_office_id_fkey" FOREIGN KEY ("office_id") REFERENCES "offices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_updated_by_membership_id_fkey" FOREIGN KEY ("updated_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_attachments" ADD CONSTRAINT "announcement_attachments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_attachments" ADD CONSTRAINT "announcement_attachments_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_attachments" ADD CONSTRAINT "announcement_attachments_uploaded_by_membership_id_fkey" FOREIGN KEY ("uploaded_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_audiences" ADD CONSTRAINT "announcement_audiences_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_audiences" ADD CONSTRAINT "announcement_audiences_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_audiences" ADD CONSTRAINT "announcement_audiences_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_audiences" ADD CONSTRAINT "announcement_audiences_job_title_id_fkey" FOREIGN KEY ("job_title_id") REFERENCES "job_titles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_audiences" ADD CONSTRAINT "announcement_audiences_manager_employee_id_fkey" FOREIGN KEY ("manager_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_audiences" ADD CONSTRAINT "announcement_audiences_office_id_fkey" FOREIGN KEY ("office_id") REFERENCES "offices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_audiences" ADD CONSTRAINT "announcement_audiences_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_read_statuses" ADD CONSTRAINT "announcement_read_statuses_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_read_statuses" ADD CONSTRAINT "announcement_read_statuses_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_read_statuses" ADD CONSTRAINT "announcement_read_statuses_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_read_statuses" ADD CONSTRAINT "announcement_read_statuses_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_activities" ADD CONSTRAINT "announcement_activities_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_activities" ADD CONSTRAINT "announcement_activities_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_activities" ADD CONSTRAINT "announcement_activities_actor_membership_id_fkey" FOREIGN KEY ("actor_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_activities" ADD CONSTRAINT "announcement_activities_actor_employee_id_fkey" FOREIGN KEY ("actor_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_settings" ADD CONSTRAINT "helpdesk_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_categories" ADD CONSTRAINT "helpdesk_categories_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_tickets" ADD CONSTRAINT "helpdesk_tickets_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_tickets" ADD CONSTRAINT "helpdesk_tickets_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "helpdesk_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_tickets" ADD CONSTRAINT "helpdesk_tickets_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_tickets" ADD CONSTRAINT "helpdesk_tickets_created_by_employee_id_fkey" FOREIGN KEY ("created_by_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_tickets" ADD CONSTRAINT "helpdesk_tickets_line_manager_membership_id_fkey" FOREIGN KEY ("line_manager_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_tickets" ADD CONSTRAINT "helpdesk_tickets_closed_by_membership_id_fkey" FOREIGN KEY ("closed_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_ticket_replies" ADD CONSTRAINT "helpdesk_ticket_replies_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_ticket_replies" ADD CONSTRAINT "helpdesk_ticket_replies_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "helpdesk_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_ticket_replies" ADD CONSTRAINT "helpdesk_ticket_replies_author_membership_id_fkey" FOREIGN KEY ("author_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_ticket_replies" ADD CONSTRAINT "helpdesk_ticket_replies_author_employee_id_fkey" FOREIGN KEY ("author_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_ticket_attachments" ADD CONSTRAINT "helpdesk_ticket_attachments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_ticket_attachments" ADD CONSTRAINT "helpdesk_ticket_attachments_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "helpdesk_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_ticket_attachments" ADD CONSTRAINT "helpdesk_ticket_attachments_reply_id_fkey" FOREIGN KEY ("reply_id") REFERENCES "helpdesk_ticket_replies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_ticket_attachments" ADD CONSTRAINT "helpdesk_ticket_attachments_uploaded_by_membership_id_fkey" FOREIGN KEY ("uploaded_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_ticket_activities" ADD CONSTRAINT "helpdesk_ticket_activities_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_ticket_activities" ADD CONSTRAINT "helpdesk_ticket_activities_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "helpdesk_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_ticket_activities" ADD CONSTRAINT "helpdesk_ticket_activities_actor_membership_id_fkey" FOREIGN KEY ("actor_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "helpdesk_ticket_activities" ADD CONSTRAINT "helpdesk_ticket_activities_actor_employee_id_fkey" FOREIGN KEY ("actor_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_categories" ADD CONSTRAINT "workspace_categories_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_categories" ADD CONSTRAINT "workspace_categories_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_categories" ADD CONSTRAINT "workspace_categories_created_by_employee_id_fkey" FOREIGN KEY ("created_by_employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_categories" ADD CONSTRAINT "workspace_categories_workspace_project_id_fkey" FOREIGN KEY ("workspace_project_id") REFERENCES "workspace_projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_tasks" ADD CONSTRAINT "workspace_tasks_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_tasks" ADD CONSTRAINT "workspace_tasks_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "workspace_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_tasks" ADD CONSTRAINT "workspace_tasks_assignee_employee_id_fkey" FOREIGN KEY ("assignee_employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_tasks" ADD CONSTRAINT "workspace_tasks_assignee_membership_id_fkey" FOREIGN KEY ("assignee_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_tasks" ADD CONSTRAINT "workspace_tasks_assigned_by_membership_id_fkey" FOREIGN KEY ("assigned_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_tasks" ADD CONSTRAINT "workspace_tasks_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_tasks" ADD CONSTRAINT "workspace_tasks_created_by_employee_id_fkey" FOREIGN KEY ("created_by_employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_tasks" ADD CONSTRAINT "workspace_tasks_workspace_project_id_fkey" FOREIGN KEY ("workspace_project_id") REFERENCES "workspace_projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_task_reviews" ADD CONSTRAINT "workspace_task_reviews_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_task_reviews" ADD CONSTRAINT "workspace_task_reviews_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "workspace_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_task_review_comments" ADD CONSTRAINT "workspace_task_review_comments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_task_review_comments" ADD CONSTRAINT "workspace_task_review_comments_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "workspace_task_reviews"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_time_logs" ADD CONSTRAINT "workspace_time_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_time_logs" ADD CONSTRAINT "workspace_time_logs_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "workspace_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_time_logs" ADD CONSTRAINT "workspace_time_logs_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_time_logs" ADD CONSTRAINT "workspace_time_logs_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_activity_events" ADD CONSTRAINT "workspace_activity_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_activity_events" ADD CONSTRAINT "workspace_activity_events_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "workspace_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_activity_events" ADD CONSTRAINT "workspace_activity_events_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "workspace_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_activity_events" ADD CONSTRAINT "workspace_activity_events_actor_membership_id_fkey" FOREIGN KEY ("actor_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_activity_events" ADD CONSTRAINT "workspace_activity_events_actor_employee_id_fkey" FOREIGN KEY ("actor_employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_activity_events" ADD CONSTRAINT "workspace_activity_events_workspace_project_id_fkey" FOREIGN KEY ("workspace_project_id") REFERENCES "workspace_projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_settings" ADD CONSTRAINT "scrum_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_projects" ADD CONSTRAINT "scrum_projects_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_projects" ADD CONSTRAINT "scrum_projects_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_project_members" ADD CONSTRAINT "scrum_project_members_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_project_members" ADD CONSTRAINT "scrum_project_members_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "scrum_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_project_members" ADD CONSTRAINT "scrum_project_members_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_project_members" ADD CONSTRAINT "scrum_project_members_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_epics" ADD CONSTRAINT "scrum_epics_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_epics" ADD CONSTRAINT "scrum_epics_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "scrum_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_sprints" ADD CONSTRAINT "scrum_sprints_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_sprints" ADD CONSTRAINT "scrum_sprints_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "scrum_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_stories" ADD CONSTRAINT "scrum_stories_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_stories" ADD CONSTRAINT "scrum_stories_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "scrum_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_stories" ADD CONSTRAINT "scrum_stories_epic_id_fkey" FOREIGN KEY ("epic_id") REFERENCES "scrum_epics"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_stories" ADD CONSTRAINT "scrum_stories_sprint_id_fkey" FOREIGN KEY ("sprint_id") REFERENCES "scrum_sprints"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_stories" ADD CONSTRAINT "scrum_stories_assigned_project_member_id_fkey" FOREIGN KEY ("assigned_project_member_id") REFERENCES "scrum_project_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_stories" ADD CONSTRAINT "scrum_stories_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_story_attachments" ADD CONSTRAINT "scrum_story_attachments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_story_attachments" ADD CONSTRAINT "scrum_story_attachments_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "scrum_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_story_attachments" ADD CONSTRAINT "scrum_story_attachments_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "scrum_stories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_story_attachments" ADD CONSTRAINT "scrum_story_attachments_uploaded_by_membership_id_fkey" FOREIGN KEY ("uploaded_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_tasks" ADD CONSTRAINT "scrum_tasks_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_tasks" ADD CONSTRAINT "scrum_tasks_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "scrum_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_tasks" ADD CONSTRAINT "scrum_tasks_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "scrum_stories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_tasks" ADD CONSTRAINT "scrum_tasks_parent_task_id_fkey" FOREIGN KEY ("parent_task_id") REFERENCES "scrum_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_tasks" ADD CONSTRAINT "scrum_tasks_assignee_project_member_id_fkey" FOREIGN KEY ("assignee_project_member_id") REFERENCES "scrum_project_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_tasks" ADD CONSTRAINT "scrum_tasks_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_story_comments" ADD CONSTRAINT "scrum_story_comments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_story_comments" ADD CONSTRAINT "scrum_story_comments_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "scrum_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_story_comments" ADD CONSTRAINT "scrum_story_comments_story_id_fkey" FOREIGN KEY ("story_id") REFERENCES "scrum_stories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_story_comments" ADD CONSTRAINT "scrum_story_comments_author_membership_id_fkey" FOREIGN KEY ("author_membership_id") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_task_comments" ADD CONSTRAINT "scrum_task_comments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_task_comments" ADD CONSTRAINT "scrum_task_comments_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "scrum_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_task_comments" ADD CONSTRAINT "scrum_task_comments_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "scrum_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_task_comments" ADD CONSTRAINT "scrum_task_comments_author_membership_id_fkey" FOREIGN KEY ("author_membership_id") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_task_links" ADD CONSTRAINT "scrum_task_links_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_task_links" ADD CONSTRAINT "scrum_task_links_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "scrum_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_task_links" ADD CONSTRAINT "scrum_task_links_source_task_id_fkey" FOREIGN KEY ("source_task_id") REFERENCES "scrum_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_task_links" ADD CONSTRAINT "scrum_task_links_target_task_id_fkey" FOREIGN KEY ("target_task_id") REFERENCES "scrum_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_time_logs" ADD CONSTRAINT "scrum_time_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_time_logs" ADD CONSTRAINT "scrum_time_logs_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "scrum_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_time_logs" ADD CONSTRAINT "scrum_time_logs_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "scrum_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_time_logs" ADD CONSTRAINT "scrum_time_logs_project_member_id_fkey" FOREIGN KEY ("project_member_id") REFERENCES "scrum_project_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_time_logs" ADD CONSTRAINT "scrum_time_logs_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_time_logs" ADD CONSTRAINT "scrum_time_logs_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_activity_events" ADD CONSTRAINT "scrum_activity_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_activity_events" ADD CONSTRAINT "scrum_activity_events_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "scrum_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scrum_activity_events" ADD CONSTRAINT "scrum_activity_events_actor_membership_id_fkey" FOREIGN KEY ("actor_membership_id") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_statutory_details" ADD CONSTRAINT "employee_statutory_details_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_statutory_details" ADD CONSTRAINT "employee_statutory_details_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_bank_details" ADD CONSTRAINT "employee_bank_details_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_bank_details" ADD CONSTRAINT "employee_bank_details_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_personal_details" ADD CONSTRAINT "employee_personal_details_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_personal_details" ADD CONSTRAINT "employee_personal_details_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_health_details" ADD CONSTRAINT "employee_health_details_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_health_details" ADD CONSTRAINT "employee_health_details_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_exit_details" ADD CONSTRAINT "employee_exit_details_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_exit_details" ADD CONSTRAINT "employee_exit_details_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_document_categories" ADD CONSTRAINT "employee_document_categories_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_documents" ADD CONSTRAINT "employee_documents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_documents" ADD CONSTRAINT "employee_documents_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_documents" ADD CONSTRAINT "employee_documents_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "employee_document_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_document_acknowledgements" ADD CONSTRAINT "employee_document_acknowledgements_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_document_acknowledgements" ADD CONSTRAINT "employee_document_acknowledgements_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_document_acknowledgements" ADD CONSTRAINT "employee_document_acknowledgements_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "employee_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_document_acknowledgements" ADD CONSTRAINT "employee_document_acknowledgements_acknowledged_by_members_fkey" FOREIGN KEY ("acknowledged_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_document_events" ADD CONSTRAINT "employee_document_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_document_events" ADD CONSTRAINT "employee_document_events_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_document_events" ADD CONSTRAINT "employee_document_events_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "employee_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_document_events" ADD CONSTRAINT "employee_document_events_actor_membership_id_fkey" FOREIGN KEY ("actor_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_document_attachments" ADD CONSTRAINT "employee_document_attachments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_document_attachments" ADD CONSTRAINT "employee_document_attachments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_document_attachments" ADD CONSTRAINT "employee_document_attachments_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "employee_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_payslips" ADD CONSTRAINT "employee_payslips_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_payslips" ADD CONSTRAINT "employee_payslips_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_periods" ADD CONSTRAINT "payroll_periods_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_components" ADD CONSTRAINT "salary_components_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_structures" ADD CONSTRAINT "salary_structures_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_structure_components" ADD CONSTRAINT "salary_structure_components_salary_structure_id_fkey" FOREIGN KEY ("salary_structure_id") REFERENCES "salary_structures"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salary_structure_components" ADD CONSTRAINT "salary_structure_components_salary_component_id_fkey" FOREIGN KEY ("salary_component_id") REFERENCES "salary_components"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_salary_assignments" ADD CONSTRAINT "employee_salary_assignments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_salary_assignments" ADD CONSTRAINT "employee_salary_assignments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_salary_assignments" ADD CONSTRAINT "employee_salary_assignments_salary_structure_id_fkey" FOREIGN KEY ("salary_structure_id") REFERENCES "salary_structures"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_salary_assignments" ADD CONSTRAINT "employee_salary_assignments_supersedes_assignment_id_fkey" FOREIGN KEY ("supersedes_assignment_id") REFERENCES "employee_salary_assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_salary_assignment_recurring_values" ADD CONSTRAINT "employee_salary_assignment_recurring_values_employee_salar_fkey" FOREIGN KEY ("employee_salary_assignment_id") REFERENCES "employee_salary_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_salary_assignment_recurring_values" ADD CONSTRAINT "employee_salary_assignment_recurring_values_salary_compone_fkey" FOREIGN KEY ("salary_component_id") REFERENCES "salary_components"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_payroll_period_id_fkey" FOREIGN KEY ("payroll_period_id") REFERENCES "payroll_periods"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_reviewed_by_membership_id_fkey" FOREIGN KEY ("reviewed_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_finalized_by_membership_id_fkey" FOREIGN KEY ("finalized_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_run_employees" ADD CONSTRAINT "payroll_run_employees_payroll_run_id_fkey" FOREIGN KEY ("payroll_run_id") REFERENCES "payroll_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_run_employees" ADD CONSTRAINT "payroll_run_employees_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_run_employees" ADD CONSTRAINT "payroll_run_employees_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_inputs" ADD CONSTRAINT "payroll_inputs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_inputs" ADD CONSTRAINT "payroll_inputs_payroll_period_id_fkey" FOREIGN KEY ("payroll_period_id") REFERENCES "payroll_periods"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_inputs" ADD CONSTRAINT "payroll_inputs_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_payroll_period_id_fkey" FOREIGN KEY ("payroll_period_id") REFERENCES "payroll_periods"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_payroll_run_employee_id_fkey" FOREIGN KEY ("payroll_run_employee_id") REFERENCES "payroll_run_employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_documents" ADD CONSTRAINT "tenant_documents_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_documents" ADD CONSTRAINT "tenant_documents_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_document_versions" ADD CONSTRAINT "tenant_document_versions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_document_versions" ADD CONSTRAINT "tenant_document_versions_tenant_document_id_fkey" FOREIGN KEY ("tenant_document_id") REFERENCES "tenant_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_document_versions" ADD CONSTRAINT "tenant_document_versions_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_categories" ADD CONSTRAINT "asset_categories_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_asset_category_id_fkey" FOREIGN KEY ("asset_category_id") REFERENCES "asset_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_rental_vendor_id_fkey" FOREIGN KEY ("rental_vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_amc_vendor_id_fkey" FOREIGN KEY ("amc_vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendors" ADD CONSTRAINT "vendors_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_inventory_item_id_fkey" FOREIGN KEY ("inventory_item_id") REFERENCES "inventory_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_transactions" ADD CONSTRAINT "inventory_transactions_actor_membership_id_fkey" FOREIGN KEY ("actor_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_rental_contracts" ADD CONSTRAINT "asset_rental_contracts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_rental_contracts" ADD CONSTRAINT "asset_rental_contracts_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_rental_contracts" ADD CONSTRAINT "asset_rental_contracts_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_amc_contracts" ADD CONSTRAINT "asset_amc_contracts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_amc_contracts" ADD CONSTRAINT "asset_amc_contracts_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_amc_contracts" ADD CONSTRAINT "asset_amc_contracts_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_images" ADD CONSTRAINT "asset_images_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_images" ADD CONSTRAINT "asset_images_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_asset_allocations" ADD CONSTRAINT "employee_asset_allocations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_asset_allocations" ADD CONSTRAINT "employee_asset_allocations_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_asset_allocations" ADD CONSTRAINT "employee_asset_allocations_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_asset_allocations" ADD CONSTRAINT "employee_asset_allocations_allocated_by_membership_id_fkey" FOREIGN KEY ("allocated_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_asset_allocations" ADD CONSTRAINT "employee_asset_allocations_replacement_of_allocation_id_fkey" FOREIGN KEY ("replacement_of_allocation_id") REFERENCES "employee_asset_allocations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_asset_events" ADD CONSTRAINT "employee_asset_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_asset_events" ADD CONSTRAINT "employee_asset_events_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_asset_events" ADD CONSTRAINT "employee_asset_events_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_asset_events" ADD CONSTRAINT "employee_asset_events_allocation_id_fkey" FOREIGN KEY ("allocation_id") REFERENCES "employee_asset_allocations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_asset_events" ADD CONSTRAINT "employee_asset_events_actor_membership_id_fkey" FOREIGN KEY ("actor_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_asset_event_images" ADD CONSTRAINT "employee_asset_event_images_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_asset_event_images" ADD CONSTRAINT "employee_asset_event_images_employee_asset_event_id_fkey" FOREIGN KEY ("employee_asset_event_id") REFERENCES "employee_asset_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_asset_event_images" ADD CONSTRAINT "employee_asset_event_images_uploaded_by_membership_id_fkey" FOREIGN KEY ("uploaded_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_maintenance_events" ADD CONSTRAINT "asset_maintenance_events_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_maintenance_events" ADD CONSTRAINT "asset_maintenance_events_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_maintenance_events" ADD CONSTRAINT "asset_maintenance_events_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_maintenance_events" ADD CONSTRAINT "asset_maintenance_events_actor_membership_id_fkey" FOREIGN KEY ("actor_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_maintenance_event_images" ADD CONSTRAINT "asset_maintenance_event_images_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_maintenance_event_images" ADD CONSTRAINT "asset_maintenance_event_images_asset_maintenance_event_id_fkey" FOREIGN KEY ("asset_maintenance_event_id") REFERENCES "asset_maintenance_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_maintenance_event_images" ADD CONSTRAINT "asset_maintenance_event_images_uploaded_by_membership_id_fkey" FOREIGN KEY ("uploaded_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_disposals" ADD CONSTRAINT "asset_disposals_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_disposals" ADD CONSTRAINT "asset_disposals_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_disposals" ADD CONSTRAINT "asset_disposals_approved_by_membership_id_fkey" FOREIGN KEY ("approved_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_disposal_images" ADD CONSTRAINT "asset_disposal_images_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_disposal_images" ADD CONSTRAINT "asset_disposal_images_asset_disposal_id_fkey" FOREIGN KEY ("asset_disposal_id") REFERENCES "asset_disposals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_disposal_images" ADD CONSTRAINT "asset_disposal_images_uploaded_by_membership_id_fkey" FOREIGN KEY ("uploaded_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_spaces" ADD CONSTRAINT "asset_spaces_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_space_allocations" ADD CONSTRAINT "asset_space_allocations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_space_allocations" ADD CONSTRAINT "asset_space_allocations_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_space_allocations" ADD CONSTRAINT "asset_space_allocations_asset_space_id_fkey" FOREIGN KEY ("asset_space_id") REFERENCES "asset_spaces"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_space_allocations" ADD CONSTRAINT "asset_space_allocations_allocated_by_membership_id_fkey" FOREIGN KEY ("allocated_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_leave_type_id_fkey" FOREIGN KEY ("leave_type_id") REFERENCES "leave_types"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_manager_reviewed_by_membership_id_fkey" FOREIGN KEY ("manager_reviewed_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_hr_reviewed_by_membership_id_fkey" FOREIGN KEY ("hr_reviewed_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_reviewed_by_membership_id_fkey" FOREIGN KEY ("reviewed_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_cancelled_by_membership_id_fkey" FOREIGN KEY ("cancelled_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_balance_snapshots" ADD CONSTRAINT "leave_balance_snapshots_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_balance_snapshots" ADD CONSTRAINT "leave_balance_snapshots_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_balance_snapshots" ADD CONSTRAINT "leave_balance_snapshots_bucket_id_fkey" FOREIGN KEY ("bucket_id") REFERENCES "leave_buckets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_balance_ledger" ADD CONSTRAINT "leave_balance_ledger_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_balance_ledger" ADD CONSTRAINT "leave_balance_ledger_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_balance_ledger" ADD CONSTRAINT "leave_balance_ledger_bucket_id_fkey" FOREIGN KEY ("bucket_id") REFERENCES "leave_buckets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_balance_ledger" ADD CONSTRAINT "leave_balance_ledger_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "leave_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_request_allocations" ADD CONSTRAINT "leave_request_allocations_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_request_allocations" ADD CONSTRAINT "leave_request_allocations_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_request_allocations" ADD CONSTRAINT "leave_request_allocations_bucket_id_fkey" FOREIGN KEY ("bucket_id") REFERENCES "leave_buckets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_request_allocations" ADD CONSTRAINT "leave_request_allocations_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "leave_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_accrual_runs" ADD CONSTRAINT "leave_accrual_runs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_accrual_runs" ADD CONSTRAINT "leave_accrual_runs_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_accrual_runs" ADD CONSTRAINT "leave_accrual_runs_bucket_id_fkey" FOREIGN KEY ("bucket_id") REFERENCES "leave_buckets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_policy_settings" ADD CONSTRAINT "leave_policy_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_policy_accrual_slabs" ADD CONSTRAINT "leave_policy_accrual_slabs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_types" ADD CONSTRAINT "leave_types_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_types" ADD CONSTRAINT "leave_types_bucket_id_fkey" FOREIGN KEY ("bucket_id") REFERENCES "leave_buckets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_buckets" ADD CONSTRAINT "leave_buckets_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_templates" ADD CONSTRAINT "email_templates_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_templates" ADD CONSTRAINT "email_templates_updated_by_membership_id_fkey" FOREIGN KEY ("updated_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lop_report_deliveries" ADD CONSTRAINT "lop_report_deliveries_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lop_report_deliveries" ADD CONSTRAINT "lop_report_deliveries_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "lop_report_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lop_report_deliveries" ADD CONSTRAINT "lop_report_deliveries_manager_employee_id_fkey" FOREIGN KEY ("manager_employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lop_report_deliveries" ADD CONSTRAINT "lop_report_deliveries_requested_by_membership_id_fkey" FOREIGN KEY ("requested_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lop_report_runs" ADD CONSTRAINT "lop_report_runs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lop_report_runs" ADD CONSTRAINT "lop_report_runs_requested_by_membership_id_fkey" FOREIGN KEY ("requested_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lop_report_settings" ADD CONSTRAINT "lop_report_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lop_report_settings" ADD CONSTRAINT "lop_report_settings_updated_by_membership_id_fkey" FOREIGN KEY ("updated_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offices" ADD CONSTRAINT "offices_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_titles" ADD CONSTRAINT "job_titles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_bands" ADD CONSTRAINT "employee_bands_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_band_assignments" ADD CONSTRAINT "employee_band_assignments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_band_assignments" ADD CONSTRAINT "employee_band_assignments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_band_assignments" ADD CONSTRAINT "employee_band_assignments_employee_band_id_fkey" FOREIGN KEY ("employee_band_id") REFERENCES "employee_bands"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_band_assignments" ADD CONSTRAINT "employee_band_assignments_changed_by_membership_id_fkey" FOREIGN KEY ("changed_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_schedules" ADD CONSTRAINT "work_schedules_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_schedule_days" ADD CONSTRAINT "work_schedule_days_work_schedule_id_fkey" FOREIGN KEY ("work_schedule_id") REFERENCES "work_schedules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_schedule_day_breaks" ADD CONSTRAINT "work_schedule_day_breaks_work_schedule_day_id_fkey" FOREIGN KEY ("work_schedule_day_id") REFERENCES "work_schedule_days"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_schedule_day_occurrences" ADD CONSTRAINT "work_schedule_day_occurrences_work_schedule_day_id_fkey" FOREIGN KEY ("work_schedule_day_id") REFERENCES "work_schedule_days"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_schedule_assignments" ADD CONSTRAINT "work_schedule_assignments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_schedule_assignments" ADD CONSTRAINT "work_schedule_assignments_work_schedule_id_fkey" FOREIGN KEY ("work_schedule_id") REFERENCES "work_schedules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_schedule_assignments" ADD CONSTRAINT "work_schedule_assignments_assigned_by_user_id_fkey" FOREIGN KEY ("assigned_by_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "holidays" ADD CONSTRAINT "holidays_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "holidays" ADD CONSTRAINT "holidays_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_days" ADD CONSTRAINT "attendance_days_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_days" ADD CONSTRAINT "attendance_days_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_days" ADD CONSTRAINT "attendance_days_holiday_id_fkey" FOREIGN KEY ("holiday_id") REFERENCES "holidays"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_attendance_day_id_fkey" FOREIGN KEY ("attendance_day_id") REFERENCES "attendance_days"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "attendance_correction_requests_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "attendance_correction_requests_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "attendance_correction_requests_attendance_day_id_fkey" FOREIGN KEY ("attendance_day_id") REFERENCES "attendance_days"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "attendance_correction_requests_attendance_session_id_fkey" FOREIGN KEY ("attendance_session_id") REFERENCES "attendance_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "attendance_correction_requests_submitted_by_membership_id_fkey" FOREIGN KEY ("submitted_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "attendance_correction_requests_approved_by_membership_id_fkey" FOREIGN KEY ("approved_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "attendance_correction_requests_rejected_by_membership_id_fkey" FOREIGN KEY ("rejected_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_breaks" ADD CONSTRAINT "attendance_breaks_attendance_session_id_fkey" FOREIGN KEY ("attendance_session_id") REFERENCES "attendance_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_break_skip_logs" ADD CONSTRAINT "attendance_break_skip_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_break_skip_logs" ADD CONSTRAINT "attendance_break_skip_logs_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_break_skip_logs" ADD CONSTRAINT "attendance_break_skip_logs_attendance_day_id_fkey" FOREIGN KEY ("attendance_day_id") REFERENCES "attendance_days"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_break_skip_logs" ADD CONSTRAINT "attendance_break_skip_logs_attendance_session_id_fkey" FOREIGN KEY ("attendance_session_id") REFERENCES "attendance_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_periods" ADD CONSTRAINT "attendance_report_periods_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_periods" ADD CONSTRAINT "attendance_report_periods_last_synced_by_membership_id_fkey" FOREIGN KEY ("last_synced_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_periods" ADD CONSTRAINT "attendance_report_periods_finalized_by_membership_id_fkey" FOREIGN KEY ("finalized_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_periods" ADD CONSTRAINT "attendance_report_periods_reopened_by_membership_id_fkey" FOREIGN KEY ("reopened_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_days" ADD CONSTRAINT "attendance_report_days_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_days" ADD CONSTRAINT "attendance_report_days_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "attendance_report_periods"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_days" ADD CONSTRAINT "attendance_report_days_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_adjustments" ADD CONSTRAINT "attendance_report_adjustments_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_adjustments" ADD CONSTRAINT "attendance_report_adjustments_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_adjustments" ADD CONSTRAINT "attendance_report_adjustments_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_adjustments" ADD CONSTRAINT "attendance_report_adjustments_revoked_by_membership_id_fkey" FOREIGN KEY ("revoked_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_day_history" ADD CONSTRAINT "attendance_report_day_history_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_day_history" ADD CONSTRAINT "attendance_report_day_history_period_id_fkey" FOREIGN KEY ("period_id") REFERENCES "attendance_report_periods"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_day_history" ADD CONSTRAINT "attendance_report_day_history_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_report_day_history" ADD CONSTRAINT "attendance_report_day_history_changed_by_membership_id_fkey" FOREIGN KEY ("changed_by_membership_id") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_clients" ADD CONSTRAINT "workspace_clients_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_clients" ADD CONSTRAINT "workspace_clients_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_client_contacts" ADD CONSTRAINT "workspace_client_contacts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_client_contacts" ADD CONSTRAINT "workspace_client_contacts_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "workspace_clients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_client_contacts" ADD CONSTRAINT "workspace_client_contacts_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_projects" ADD CONSTRAINT "workspace_projects_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_projects" ADD CONSTRAINT "workspace_projects_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "workspace_clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_projects" ADD CONSTRAINT "workspace_projects_manager_employee_id_fkey" FOREIGN KEY ("manager_employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_projects" ADD CONSTRAINT "workspace_projects_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_project_members" ADD CONSTRAINT "workspace_project_members_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_project_members" ADD CONSTRAINT "workspace_project_members_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "workspace_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_project_members" ADD CONSTRAINT "workspace_project_members_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_project_members" ADD CONSTRAINT "workspace_project_members_added_by_membership_id_fkey" FOREIGN KEY ("added_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workspace_project_members" ADD CONSTRAINT "workspace_project_members_removed_by_membership_id_fkey" FOREIGN KEY ("removed_by_membership_id") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
