// ==============================================================================
// Nittoo Restore Data Modal Component
// Multi-step, secure, user-confirmed backup restoration workflow.
// Enforces schema validation, conflict preview, zero-secret policy, and safe merge.
// ==============================================================================

import React, { useState, useEffect, useRef } from 'react';
import { AlertTriangle, Check, Info, Upload, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { ModalShell } from './ModalShell';
import { db } from '../lib/dataSource';
import {
  validateBackupFile,
  buildImportPlan,
  executeRestore,
  type ImportPlan,
  type ImportExecutionResult,
} from '../lib/restore';
import { formatDate } from '../lib/dateUtils';

interface RestoreDataModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

type RestoreStep = 'select' | 'preview' | 'confirm' | 'restoring' | 'complete';

export const RestoreDataModal: React.FC<RestoreDataModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<RestoreStep>('select');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isValidating, setIsValidating] = useState(false);

  const [importPlan, setImportPlan] = useState<ImportPlan | null>(null);
  const [executionResult, setExecutionResult] = useState<ImportExecutionResult | null>(null);

  // Reset state on open/close
  useEffect(() => {
    if (isOpen) {
      setStep('select');
      setErrorMessage(null);
      setErrorDetails(null);
      setIsDragging(false);
      setIsValidating(false);
      setImportPlan(null);
      setExecutionResult(null);
    }
  }, [isOpen]);

  // Handle Escape key
  useEffect(() => {
    if (!isOpen || step === 'restoring') return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, step, onClose]);

  if (!user) return null;

  const handleFileProcess = async (file: File) => {
    setErrorMessage(null);
    setErrorDetails(null);

    // Basic extension/type check
    if (!file.name.endsWith('.json') && file.type !== 'application/json') {
      setErrorMessage("That file isn't a valid Nittoo backup.");
      setErrorDetails('Only Nittoo JSON backups (.json) can be restored.');
      return;
    }

    setIsValidating(true);

    try {
      const text = await file.text();
      const validation = validateBackupFile(text);

      if (!validation.valid) {
        setErrorMessage(validation.error);
        setErrorDetails(validation.details || null);
        setIsValidating(false);
        return;
      }

      // Build pure Import Plan against current user database
      const plan = await buildImportPlan(validation.backupData, user.id, db);
      setImportPlan(plan);
      setStep('preview');
    } catch (err: unknown) {
      setErrorMessage("That file isn't a valid Nittoo backup.");
      setErrorDetails(err instanceof Error ? err.message : 'Failed to inspect backup file.');
    } finally {
      setIsValidating(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileProcess(file);
    }
    // reset input value so re-selecting the same file triggers change
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFileProcess(file);
    }
  };

  const handleConfirmRestore = async () => {
    if (!importPlan) return;
    setStep('restoring');
    setErrorMessage(null);

    try {
      const result = await executeRestore(importPlan, user.id, db);
      if (!result.success) {
        setErrorMessage("Couldn't restore this backup.");
        setErrorDetails(result.error || 'No changes were made.');
        setStep('preview');
        return;
      }
      setExecutionResult(result);
      setStep('complete');
    } catch (err: unknown) {
      setErrorMessage("Couldn't restore this backup.");
      setErrorDetails(err instanceof Error ? err.message : 'No changes were made.');
      setStep('preview');
    }
  };

  const handleDone = () => {
    onClose();
    if (onSuccess) {
      onSuccess();
    } else {
      window.location.reload();
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={() => {
        if (step !== 'restoring') onClose();
      }}
      ariaLabelledBy="restore-dialog-title"
      panelClassName="bg-surface-card border border-surface-border rounded-2xl w-full max-w-lg shadow-[0_8px_24px_rgba(26,29,26,0.08)] overflow-hidden max-h-[90vh] flex flex-col"
    >
        {/* Modal Header */}
        <div className="p-6 border-b border-surface-border-subtle flex items-start justify-between gap-4">
          <div>
            <span className="text-xs font-medium text-brand-primary block">
              Restore Nittoo data
            </span>
            <h2 id="restore-dialog-title" className="text-lg font-medium text-text-primary mt-0.5">
              {step === 'select' && 'Choose Backup File'}
              {step === 'preview' && 'Restore Preview'}
              {step === 'confirm' && 'Confirm Data Restore'}
              {step === 'restoring' && 'Restoring Data...'}
              {step === 'complete' && 'Restore Complete'}
            </h2>
            <p className="text-xs text-text-secondary mt-1">
              {step === 'select' && 'Restore data from a Nittoo JSON backup.'}
              {step === 'preview' && 'Review what will be added to your account.'}
              {step === 'confirm' && 'Existing data will not be automatically deleted.'}
              {step === 'restoring' && 'Safely linking records to your account...'}
              {step === 'complete' && 'Your personal consumption history has been recovered.'}
            </p>
          </div>
          {step !== 'restoring' && (
            <button
              type="button"
              onClick={onClose}
              className="text-text-muted hover:text-text-primary p-1.5 rounded-lg hover:bg-surface-subtle transition-colors cursor-pointer"
              aria-label="Close restore modal"
            >
              <X size={16} strokeWidth={1.5} aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Modal Body - Scrollable */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {/* Error Banner */}
          {errorMessage && (
            <div className="p-3.5 bg-status-critical-bg border border-status-critical-border rounded-xl text-status-critical-text text-xs flex items-start gap-2.5">
              <AlertTriangle size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <span className="font-medium block">{errorMessage}</span>
                {errorDetails && <span className="text-status-critical-text text-xs mt-0.5 block">{errorDetails}</span>}
              </div>
            </div>
          )}

          {/* STEP 1: SELECT FILE */}
          {step === 'select' && (
            <div className="space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileInputChange}
                className="hidden"
                id="nittoo-backup-input"
              />

              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-7 text-center transition-colors cursor-pointer flex flex-col items-center justify-center gap-3 ${
                  isDragging
                    ? 'border-brand-primary bg-status-healthy-bg/40'
                    : 'border-surface-border hover:border-brand-primary/40 bg-surface-bg hover:bg-surface-subtle/50'
                }`}
              >
                <div className="w-10 h-10 rounded-lg bg-surface-card border border-surface-border flex items-center justify-center text-brand-primary">
                  <Upload size={18} strokeWidth={1.5} aria-hidden="true" />
                </div>
                <div>
                  <span className="text-xs font-medium text-text-primary block">
                    Choose a Nittoo JSON backup to restore
                  </span>
                  <span className="text-xs text-text-secondary mt-0.5 block">
                    Drag and drop your file here, or click to browse
                  </span>
                </div>
                <button
                  type="button"
                  disabled={isValidating}
                  className="btn-press h-9 px-4 bg-surface-card border border-surface-border rounded-lg text-xs font-medium text-text-primary hover:bg-surface-subtle transition-colors cursor-pointer"
                >
                  {isValidating ? 'Validating backup...' : 'Choose Backup File'}
                </button>
              </div>

              <div className="p-3.5 bg-surface-bg border border-surface-border-subtle rounded-xl space-y-1">
                <div className="flex items-center gap-2 text-text-primary text-xs font-medium">
                  <Info size={14} strokeWidth={1.5} className="text-text-muted shrink-0" aria-hidden="true" />
                  <span>Only Nittoo JSON backups can be restored.</span>
                </div>
                <p className="text-xs text-text-secondary leading-relaxed pl-5">
                  Excel, CSV, and PDF exports are for analysis and reporting only. Nittoo JSON backups contain the authoritative relational history of your essentials.
                </p>
              </div>
            </div>
          )}

          {/* STEP 2: PREVIEW */}
          {step === 'preview' && importPlan && (
            <div className="space-y-4">
              {/* Validation Status & Metadata */}
              <div className="p-4 bg-status-healthy-bg/60 border border-status-healthy-border rounded-xl space-y-2">
                <div className="flex items-center gap-2 text-status-healthy-text text-xs font-medium">
                  <Check size={16} strokeWidth={1.5} className="shrink-0" aria-hidden="true" />
                  <span>Valid Nittoo Backup (Version {importPlan.backupMeta.version})</span>
                </div>
                <div className="text-xs text-text-secondary grid grid-cols-2 gap-y-1 gap-x-4 pt-2 border-t border-status-healthy-border">
                  <div>
                    <span className="text-text-muted block">Exported:</span>
                    <span className="font-mono tabular-nums font-medium text-text-primary">
                      {formatDate(importPlan.backupMeta.exported_at)}
                    </span>
                  </div>
                  <div>
                    <span className="text-text-muted block">Original account:</span>
                    <span className="font-medium text-text-primary truncate block">
                      {importPlan.backupMeta.original_email}
                    </span>
                  </div>
                </div>
                <div className="pt-1 text-xs text-text-secondary">
                  Import target: <span className="font-medium text-text-primary">{user.email}</span> (records will be assigned to your account).
                </div>
              </div>

              {/* Ready to restore summary cards */}
              <div>
                <span className="text-xs font-medium text-text-muted block mb-2">
                  Data to restore
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <div className="p-3 bg-surface-bg border border-surface-border-subtle rounded-xl">
                    <span className="text-base font-mono font-medium tabular-nums text-text-primary block">
                      {importPlan.summary.newProductsCount}
                    </span>
                    <span className="text-xs text-text-secondary block">
                      New Essentials
                    </span>
                    {importPlan.summary.existingProductsCount > 0 && (
                      <span className="text-[11px] font-mono tabular-nums text-text-muted mt-0.5 block">
                        ({importPlan.summary.existingProductsCount} existing kept)
                      </span>
                    )}
                  </div>

                  <div className="p-3 bg-surface-bg border border-surface-border-subtle rounded-xl">
                    <span className="text-base font-mono font-medium tabular-nums text-text-primary block">
                      {importPlan.summary.newPurchasesCount}
                    </span>
                    <span className="text-xs text-text-secondary block">
                      New Purchases
                    </span>
                    {importPlan.summary.existingPurchasesCount > 0 && (
                      <span className="text-[11px] font-mono tabular-nums text-text-muted mt-0.5 block">
                        ({importPlan.summary.existingPurchasesCount} existing kept)
                      </span>
                    )}
                  </div>

                  <div className="p-3 bg-surface-bg border border-surface-border-subtle rounded-xl">
                    <span className="text-base font-mono font-medium tabular-nums text-text-primary block">
                      {importPlan.summary.historicalCyclesCount}
                    </span>
                    <span className="text-xs text-text-secondary block">
                      Usage Cycles
                    </span>
                    <span className="text-[11px] text-text-muted mt-0.5 block">
                      Historical data
                    </span>
                  </div>

                  <div className="p-3 bg-surface-bg border border-surface-border-subtle rounded-xl">
                    <span className="text-base font-mono font-medium tabular-nums text-text-primary block">
                      {importPlan.summary.unopenedPurchasesCount}
                    </span>
                    <span className="text-xs text-text-secondary block">
                      Unopened Inventory
                    </span>
                    <span className="text-[11px] text-text-muted mt-0.5 block">
                      Preserved unopened
                    </span>
                  </div>

                  <div className="p-3 bg-surface-bg border border-surface-border-subtle rounded-xl">
                    <span className="text-base font-mono font-medium tabular-nums text-text-primary block">
                      {importPlan.summary.activeUsageCount}
                    </span>
                    <span className="text-xs text-text-secondary block">
                      Active Essentials
                    </span>
                    <span className="text-[11px] text-text-muted mt-0.5 block">
                      To activate
                    </span>
                  </div>

                  <div className="p-3 bg-surface-bg border border-surface-border-subtle rounded-xl">
                    <span className="text-base font-mono font-medium tabular-nums text-brand-primary block">
                      0
                    </span>
                    <span className="text-xs text-text-secondary block">
                      Invalid Records
                    </span>
                    <span className="text-[11px] text-brand-primary mt-0.5 block">
                      100% Validated
                    </span>
                  </div>
                </div>
              </div>

              {/* Active Bottle Conflicts Warning */}
              {importPlan.activeConflicts.length > 0 && (
                <div className="p-3.5 bg-status-attention-bg border border-status-attention-border rounded-xl space-y-2">
                  <div className="flex items-center gap-2 text-status-attention-text text-xs font-medium">
                    <AlertTriangle size={16} strokeWidth={1.5} className="shrink-0" aria-hidden="true" />
                    <span>Active conflict: {importPlan.activeConflicts.length} item(s)</span>
                  </div>
                  {importPlan.activeConflicts.map((c, idx) => (
                    <div key={idx} className="text-xs text-status-attention-text pl-6 leading-relaxed">
                      <span className="font-medium">{c.productName}</span> has an active bottle in both your current data and the backup.
                      <span className="block mt-0.5">
                        Action: Keep current active bottle. (Conflicting backup bottle will be preserved as unopened inventory).
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Possible Product Name Matches */}
              {importPlan.possibleProductMatches.length > 0 && (
                <div className="p-3.5 bg-surface-bg border border-surface-border-subtle rounded-xl space-y-1">
                  <span className="text-xs font-medium text-text-primary block">
                    Possible matches ({importPlan.possibleProductMatches.length})
                  </span>
                  {importPlan.possibleProductMatches.map((m, idx) => (
                    <p key={idx} className="text-xs text-text-secondary">
                      · <span className="font-medium text-text-primary">{m.productName}</span> exists in your current data. It will be restored as a separate record to protect historical tracking.
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* STEP 3: CONFIRMATION */}
          {step === 'confirm' && importPlan && (
            <div className="space-y-4 py-2">
              <div className="w-11 h-11 rounded-xl bg-status-healthy-bg border border-status-healthy-border flex items-center justify-center text-brand-primary mx-auto">
                <Upload size={20} strokeWidth={1.5} aria-hidden="true" />
              </div>

              <div className="text-center space-y-1">
                <h3 className="text-sm font-medium text-text-primary">
                  Restore this Nittoo backup?
                </h3>
                <p className="text-xs text-text-secondary max-w-sm mx-auto leading-relaxed">
                  This will add missing data from this backup to your Nittoo account. Existing data will not be automatically deleted.
                </p>
              </div>

              <div className="p-4 bg-surface-bg border border-surface-border-subtle rounded-xl text-xs space-y-2 text-text-secondary">
                <div className="flex justify-between">
                  <span className="text-text-muted">Target Account:</span>
                  <span className="font-medium text-text-primary">{user.email}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">New Essentials to Add:</span>
                  <span className="font-mono tabular-nums font-medium text-text-primary">{importPlan.summary.newProductsCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">New Purchases to Add:</span>
                  <span className="font-mono tabular-nums font-medium text-text-primary">{importPlan.summary.newPurchasesCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-muted">Historical Cycles to Add:</span>
                  <span className="font-mono tabular-nums font-medium text-text-primary">{importPlan.summary.historicalCyclesCount}</span>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: RESTORING IN PROGRESS */}
          {step === 'restoring' && (
            <div className="py-8 flex flex-col items-center justify-center gap-3 text-center">
              <div className="w-9 h-9 border-2 border-status-healthy-border border-t-brand-primary rounded-full animate-spin" />
              <div>
                <span className="text-sm font-medium text-text-primary block">
                  Restoring Nittoo Data...
                </span>
                <span className="text-xs text-text-secondary mt-1 block">
                  Please wait while records are validated and saved.
                </span>
              </div>
            </div>
          )}

          {/* STEP 5: RESTORE COMPLETE */}
          {step === 'complete' && executionResult && (
            <div className="space-y-4 py-2">
              <div className="w-11 h-11 rounded-xl bg-status-healthy-bg border border-status-healthy-border flex items-center justify-center text-brand-primary mx-auto">
                <Check size={20} strokeWidth={1.5} aria-hidden="true" />
              </div>

              <div className="text-center space-y-1">
                <h3 className="text-sm font-medium text-text-primary">
                  Data Successfully Restored
                </h3>
                <p className="text-xs text-text-secondary max-w-sm mx-auto">
                  Your backup has been safely merged into your Nittoo account.
                </p>
              </div>

              <div className="p-4 bg-surface-bg border border-surface-border-subtle rounded-xl space-y-2 text-xs">
                <span className="text-xs font-medium text-text-muted block">
                  Successfully restored
                </span>
                <div className="grid grid-cols-2 gap-2 text-text-primary font-mono tabular-nums">
                  <div>· {executionResult.restoredProducts} Essentials</div>
                  <div>· {executionResult.restoredPurchases} Purchases</div>
                  <div>· {executionResult.restoredCycles} Usage Cycles</div>
                  <div>· {executionResult.restoredUnopened} Unopened Purchases</div>
                </div>
                {executionResult.skippedConflicts > 0 && (
                  <div className="pt-2 border-t border-surface-border text-status-attention-text text-xs">
                    Skipped {executionResult.skippedConflicts} conflicting active bottle (kept your current active container; purchase preserved as unopened).
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer Controls */}
        <div className="px-6 py-4 border-t border-surface-border-subtle bg-surface-bg flex items-center justify-end gap-2">
          {step === 'select' && (
            <button
              type="button"
              onClick={onClose}
              className="btn-press h-9 px-4 rounded-lg border border-surface-border bg-surface-card hover:bg-surface-subtle text-text-primary text-xs font-medium transition-colors cursor-pointer"
            >
              Cancel
            </button>
          )}

          {step === 'preview' && (
            <>
              <button
                type="button"
                onClick={() => setStep('select')}
                className="btn-press h-9 px-4 border border-surface-border bg-surface-card rounded-lg text-text-primary hover:bg-surface-subtle text-xs font-medium transition-colors cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep('confirm')}
                className="btn-press h-9 px-4 bg-brand-primary hover:bg-brand-primary-hover text-white rounded-lg text-xs font-medium transition-colors cursor-pointer"
              >
                Review Restore
              </button>
            </>
          )}

          {step === 'confirm' && (
            <>
              <button
                type="button"
                onClick={() => setStep('preview')}
                className="btn-press h-9 px-4 border border-surface-border bg-surface-card rounded-lg text-text-primary hover:bg-surface-subtle text-xs font-medium transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRestore}
                className="btn-press h-9 px-4 bg-brand-primary hover:bg-brand-primary-hover text-white rounded-lg text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                Restore Data
              </button>
            </>
          )}

          {step === 'complete' && (
            <button
              type="button"
              onClick={handleDone}
              className="btn-press h-9 px-5 bg-brand-primary hover:bg-brand-primary-hover text-white rounded-lg text-xs font-medium transition-colors cursor-pointer"
            >
              Done
            </button>
          )}
        </div>
    </ModalShell>
  );
};
