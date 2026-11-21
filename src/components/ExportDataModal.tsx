// ==============================================================================
// Nittoo Export Data Modal Component
// Allows user to choose between 4 distinct data export formats:
// 1. Excel (.xlsx) — Primary / Recommended
// 2. CSV Archive (.zip) — Portable universal spreadsheet tables
// 3. PDF Report (.pdf) — Human-readable personal consumption report
// 4. JSON Backup (.json) — Machine-readable technical backup
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { AlertCircle, Check, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { ModalShell } from './ModalShell';
import { db } from '../lib/dataSource';
import { exportUserDataAs, type ExportFormat } from '../lib/export';

interface ExportDataModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ExportDataModal: React.FC<ExportDataModalProps> = ({ isOpen, onClose }) => {
  const { user } = useAuth();

  const [activeFormat, setActiveFormat] = useState<ExportFormat | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Reset state whenever modal opens or closes
  useEffect(() => {
    if (isOpen) {
      setActiveFormat(null);
      setSuccessMessage(null);
      setErrorMessage(null);
    }
  }, [isOpen]);

  // Handle keyboard Escape
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!user) return null;

  const handleExport = async (format: ExportFormat) => {
    setActiveFormat(format);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const { filename } = await exportUserDataAs(format, user.id, user.email, db);
      const formatNames: Record<ExportFormat, string> = {
        excel: 'Excel workbook',
        csv: 'CSV archive',
        pdf: 'PDF report',
        json: 'JSON backup',
      };
      setSuccessMessage(`${formatNames[format]} ready. Downloaded ${filename}`);
    } catch (err: unknown) {
      console.error(`Export error for ${format}:`, err);
      const formatNames: Record<ExportFormat, string> = {
        excel: 'Excel export',
        csv: 'CSV export',
        pdf: 'PDF report',
        json: 'JSON backup',
      };
      setErrorMessage(`Couldn't generate the ${formatNames[format]}. Please try again.`);
    } finally {
      setActiveFormat(null);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy="export-dialog-title"
      panelClassName="bg-surface-card border border-surface-border rounded-2xl w-full max-w-lg shadow-[0_8px_24px_rgba(26,29,26,0.08)] overflow-hidden"
    >
        {/* Header */}
        <div className="p-6 border-b border-surface-border-subtle flex items-start justify-between gap-3">
          <div>
            <span className="text-xs font-medium text-brand-primary block mb-1">
              Export your data
            </span>
            <h2 id="export-dialog-title" className="text-lg font-medium text-text-primary">
              Choose a format
            </h2>
            <p className="text-xs text-text-secondary mt-1">
              Select how you would like to inspect, share, or preserve your Nittoo data.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export dialog"
            className="text-text-muted hover:text-text-primary p-1.5 rounded-lg hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        {/* Feedback notices */}
        {successMessage && (
          <div className="mx-6 mt-4 p-3 bg-status-healthy-bg border border-status-healthy-border rounded-lg text-xs text-status-healthy-text flex items-center gap-2">
            <Check size={16} strokeWidth={1.5} className="shrink-0" aria-hidden="true" />
            <span className="font-medium">{successMessage}</span>
          </div>
        )}

        {errorMessage && (
          <div className="mx-6 mt-4 p-3 bg-status-critical-bg border border-status-critical-border rounded-lg text-xs text-status-critical-text flex items-center gap-2">
            <AlertCircle size={16} strokeWidth={1.5} className="shrink-0" aria-hidden="true" />
            <span className="font-normal">{errorMessage}</span>
          </div>
        )}

        {/* Format Options */}
        <div className="p-6 space-y-3 max-h-[60vh] overflow-y-auto">
          {/* 1. EXCEL (.xlsx) — PRIMARY / RECOMMENDED */}
          <div className="p-4 rounded-xl border border-brand-primary/50 bg-status-healthy-bg/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-text-primary">Excel (.xlsx)</span>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-brand-primary text-white">
                  Recommended
                </span>
              </div>
              <p className="text-xs text-text-secondary">
                Best for analyzing your data in a spreadsheet. Includes Summary, Products, Purchases, Usage History, Inventory, and Analytics sheets.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleExport('excel')}
              disabled={activeFormat !== null}
              className="btn-press h-9 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-medium transition-colors shrink-0 cursor-pointer disabled:opacity-60 inline-flex items-center justify-center"
            >
              {activeFormat === 'excel' ? 'Generating Excel...' : 'Export Excel'}
            </button>
          </div>

          {/* 2. CSV (.csv zip) — UNIVERSAL SPREADSHEET */}
          <div className="p-4 rounded-xl border border-surface-border bg-surface-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <span className="text-sm font-medium text-text-primary">CSV Archive (.zip)</span>
              <p className="text-xs text-text-secondary">
                Simple, portable spreadsheet tables. Exports products, purchases, history, inventory, and analytics as separate UTF-8 CSV files.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleExport('csv')}
              disabled={activeFormat !== null}
              className="btn-press h-9 px-4 rounded-lg border border-surface-border bg-surface-card hover:bg-surface-subtle text-text-primary text-xs font-medium transition-colors shrink-0 cursor-pointer disabled:opacity-60 inline-flex items-center justify-center"
            >
              {activeFormat === 'csv' ? 'Generating CSV...' : 'Export CSV'}
            </button>
          </div>

          {/* 3. PDF REPORT (.pdf) — HUMAN-READABLE */}
          <div className="p-4 rounded-xl border border-surface-border bg-surface-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <span className="text-sm font-medium text-text-primary">PDF Report (.pdf)</span>
              <p className="text-xs text-text-secondary">
                Readable summary for viewing or printing. Editorial personal report showing category consumption, observed lifespans, and restock horizons.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleExport('pdf')}
              disabled={activeFormat !== null}
              className="btn-press h-9 px-4 rounded-lg border border-surface-border bg-surface-card hover:bg-surface-subtle text-text-primary text-xs font-medium transition-colors shrink-0 cursor-pointer disabled:opacity-60 inline-flex items-center justify-center"
            >
              {activeFormat === 'pdf' ? 'Generating PDF...' : 'Export PDF'}
            </button>
          </div>

          {/* 4. JSON BACKUP (.json) — MACHINE-READABLE BACKUP */}
          <div className="p-4 rounded-xl border border-dashed border-surface-border bg-surface-bg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <span className="text-sm font-medium text-text-primary">JSON Backup (.json)</span>
              <p className="text-xs text-text-muted">
                Complete machine-readable copy of your Nittoo data for technical backup, migration, or future import.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleExport('json')}
              disabled={activeFormat !== null}
              className="btn-press h-9 px-4 rounded-lg border border-surface-border bg-surface-card hover:bg-surface-subtle text-text-primary text-xs font-medium transition-colors shrink-0 cursor-pointer disabled:opacity-60 inline-flex items-center justify-center"
            >
              {activeFormat === 'json' ? 'Generating JSON...' : 'Export JSON'}
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-surface-border-subtle bg-surface-bg flex items-center justify-between gap-3">
          <span className="text-xs text-text-muted">
            Exporting is read-only and never modifies your data.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="btn-press h-9 px-4 rounded-lg border border-surface-border bg-surface-card hover:bg-surface-subtle text-text-primary text-xs font-medium transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
    </ModalShell>
  );
};
