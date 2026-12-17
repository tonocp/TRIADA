import { clearDatabase, exportDatabase, importDatabase } from '@/data/repositories';
import type { BudgetDatabaseSnapshot } from '@/data/repositories/BudgetRepository.snapshot';
import { markBackedUp, resetBackupReminder } from './useBackupReminder';

export type ExportVia = 'shared' | 'file';

export type ExportResult =
  | { status: 'exported'; via: ExportVia; fileName: string }
  | { status: 'cancelled' }
  | { status: 'error' };

export type ImportResult = { status: 'imported' } | { status: 'error'; reason: string };

export type ClearResult = { status: 'cleared' } | { status: 'error' };

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function backupFileName(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `triada-backup-${year}-${month}-${day}.json`;
}

function triggerDownload(payload: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([payload], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function sendBackup(payload: string, fileName: string): Promise<ExportResult> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({
        files: [new File([payload], fileName, { type: 'application/json' })],
      });
      return { status: 'exported', via: 'shared', fileName };
    } catch (error) {
      if (isAbort(error)) {
        return { status: 'cancelled' };
      }
    }
  }

  triggerDownload(payload, fileName);
  return { status: 'exported', via: 'file', fileName };
}

async function runExport(): Promise<ExportResult> {
  let payload: string;
  try {
    payload = JSON.stringify(await exportDatabase());
  } catch {
    return { status: 'error' };
  }

  const result = await sendBackup(payload, backupFileName());
  if (result.status === 'exported') {
    markBackedUp();
  }
  return result;
}

async function runImport(file: File): Promise<ImportResult> {
  try {
    const parsed = JSON.parse(await file.text()) as unknown;
    await importDatabase(parsed);
    const exportedAt = Date.parse((parsed as BudgetDatabaseSnapshot).meta.exportedAt);
    if (Number.isFinite(exportedAt)) {
      markBackedUp(exportedAt);
    }
    return { status: 'imported' };
  } catch (error) {
    return { status: 'error', reason: error instanceof Error ? error.message : 'unknown' };
  }
}

async function runClear(): Promise<ClearResult> {
  try {
    await clearDatabase();
    resetBackupReminder();
    return { status: 'cleared' };
  } catch (error) {
    console.error('Failed to clear all data', { error });
    return { status: 'error' };
  }
}

export function useDatabaseBackup() {
  return { exportBackup: runExport, importBackup: runImport, clearData: runClear };
}
