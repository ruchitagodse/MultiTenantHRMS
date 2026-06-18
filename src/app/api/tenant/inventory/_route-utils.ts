import { InventoryTransactionType } from '@prisma/client';
import { ValidationError } from '@/shared/errors';

const inventoryTransactionTypes = new Set<InventoryTransactionType>([
  'opening_balance',
  'stock_in',
  'stock_out',
  'adjustment_in',
  'adjustment_out',
  'damaged',
  'returned'
]);

export const parseBooleanFlag = (value: string | null) =>
  value === '1' || value === 'true' || value === 'yes';

export const parseNullableString = (value: unknown): string | null | undefined => {
  if (typeof value !== 'string') {
    return value === null || value === undefined ? undefined : null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

export const parseOptionalNumberLike = (value: unknown): number | undefined => {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return undefined;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return undefined;
    }

    const parsed = Number(trimmed.replace(/[, ]/g, ''));
    if (!Number.isFinite(parsed)) {
      throw new ValidationError('Invalid numeric value');
    }

    return parsed;
  }

  throw new ValidationError('Invalid numeric value');
};

export const parseNullableNumberLike = (value: unknown): number | null | undefined => {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return null;
    }

    const parsed = Number(trimmed.replace(/[, ]/g, ''));
    if (!Number.isFinite(parsed)) {
      throw new ValidationError('Invalid numeric value');
    }

    return parsed;
  }

  throw new ValidationError('Invalid numeric value');
};

export const parseOptionalDateLike = (value: unknown): Date | undefined => {
  if (value === undefined) {
    return undefined;
  }

  if (value === null) {
    return undefined;
  }

  if (value instanceof Date) {
    return value;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return undefined;
    }

    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      throw new ValidationError('Invalid date value');
    }

    return parsed;
  }

  throw new ValidationError('Invalid date value');
};

export const parseInventoryTransactionType = (
  value: unknown
): InventoryTransactionType | undefined => {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return undefined;
  }

  const normalized = value.trim() as InventoryTransactionType;
  if (!inventoryTransactionTypes.has(normalized)) {
    throw new ValidationError('Invalid transaction type');
  }

  return normalized;
};
