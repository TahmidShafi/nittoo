// ==============================================================================
// Nittoo Account Settings Page
// Quiet, document-style settings for managing identity, security, data export,
// and account deletion in a calm, trustworthy surface (640-760px).
// ==============================================================================

import React, { useState } from 'react';
import { AlertCircle, Check, Download, Upload, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { usePageMeta } from '../hooks/usePageMeta';
import { ChangeEmailModal } from '../components/ChangeEmailModal';
import { ChangePasswordModal } from '../components/ChangePasswordModal';
import { SignOutAllSessionsModal } from '../components/SignOutAllSessionsModal';
import { DeleteAccountModal } from '../components/DeleteAccountModal';
import { ExportDataModal } from '../components/ExportDataModal';
import { RestoreDataModal } from '../components/RestoreDataModal';
import { exportUserDataAs } from '../lib/export';
import { db } from '../lib/dataSource';

export const AccountPage: React.FC = () => {
  usePageMeta({ title: 'Account Settings', noindex: true });

  const { user } = useAuth();

  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isSessionsModalOpen, setIsSessionsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isRestoreModalOpen, setIsRestoreModalOpen] = useState(false);
  const [isDownloadingBackup, setIsDownloadingBackup] = useState(false);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleDownloadBackup = async () => {
    if (!user) return;
    setIsDownloadingBackup(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const { filename } = await exportUserDataAs('json', user.id, user.email, db);
      setSuccessMessage(`Backup ready. Downloaded ${filename}`);
    } catch (err: unknown) {
      console.error('Backup download failed:', err);
      setErrorMessage("Couldn't generate the JSON backup. Please try again.");
    } finally {
      setIsDownloadingBackup(false);
    }
  };

  return (
    <div className="w-full max-w-[700px] mx-auto py-4 sm:py-6 space-y-6">
      {/* 1. Page Header */}
      <div>
        <span className="text-xs font-medium text-brand-primary block mb-1">
          Account settings
        </span>
        <h1 className="text-2xl sm:text-[30px] font-medium tracking-[-0.02em] text-text-primary leading-tight">
          Account
        </h1>
        <p className="text-[13px] sm:text-sm text-text-secondary mt-1.5">
          Manage your account, security, and Nittoo data.
        </p>
      </div>

      {/* Action Notification Alert Messages */}
      {successMessage && (
        <div
          className="p-4 rounded-xl bg-status-healthy-bg border border-status-healthy-border text-xs text-status-healthy-text font-normal flex items-center justify-between gap-3 animate-page-in"
          role="status"
        >
          <div className="flex items-center gap-2">
            <Check size={16} strokeWidth={1.5} className="shrink-0" aria-hidden="true" />
            <span className="leading-relaxed font-medium">{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="text-status-healthy-text hover:opacity-75 cursor-pointer p-1 transition-opacity"
            aria-label="Dismiss message"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div
          className="p-4 rounded-xl bg-status-critical-bg border border-status-critical-border text-xs text-status-critical-text font-normal flex items-center justify-between gap-3 animate-page-in"
          role="alert"
        >
          <div className="flex items-center gap-2">
            <AlertCircle size={16} strokeWidth={1.5} className="shrink-0" aria-hidden="true" />
            <span className="leading-relaxed">{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-status-critical-text hover:opacity-75 cursor-pointer p-1 transition-opacity"
            aria-label="Dismiss message"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Main Settings Document Surface */}
      <div className="bg-surface-card border border-surface-border rounded-2xl divide-y divide-surface-border shadow-[0_1px_2px_rgba(26,29,26,0.04)] overflow-hidden">
        {/* 2. ACCOUNT IDENTITY */}
        <div className="p-6 space-y-3">
          <h2 className="text-xs font-medium text-text-muted block">
            Account
          </h2>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
            <div className="space-y-0.5">
              <span className="text-base sm:text-lg font-medium text-text-primary break-all">
                {user?.email || '—'}
              </span>
              <p className="text-xs text-text-secondary">Personal Nittoo account</p>
            </div>
            <button
              type="button"
              onClick={() => setIsEmailModalOpen(true)}
              className="btn-press h-10 px-4 rounded-lg bg-surface-card border border-surface-border hover:bg-surface-subtle text-text-primary text-xs font-medium transition-colors self-start sm:self-auto cursor-pointer shrink-0"
            >
              Change email
            </button>
          </div>
        </div>

        {/* 4 & 5. SECURITY SECTION (Password & Active Sessions) */}
        <div className="p-6 space-y-5">
          <h2 className="text-xs font-medium text-text-muted block">
            Security
          </h2>

          {/* Password */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-medium text-text-primary">Password</h3>
              <p className="text-xs text-text-secondary mt-0.5">
                Keep your account secure with a strong password.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsPasswordModalOpen(true)}
              className="btn-press h-10 px-4 rounded-lg bg-surface-card border border-surface-border hover:bg-surface-subtle text-text-primary text-xs font-medium transition-colors self-start sm:self-auto cursor-pointer shrink-0"
            >
              Change password
            </button>
          </div>

          {/* Active Sessions */}
          <div className="pt-5 border-t border-surface-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-medium text-text-primary">Active Sessions</h3>
              <p className="text-xs text-text-secondary mt-0.5">
                Manage where you're signed in.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsSessionsModalOpen(true)}
              className="btn-press h-10 px-4 rounded-lg bg-surface-card border border-surface-border hover:bg-surface-subtle text-text-primary text-xs font-medium transition-colors self-start sm:self-auto cursor-pointer shrink-0"
            >
              Sign out all sessions
            </button>
          </div>
        </div>

        {/* 6. DATA SECTION */}
        <div className="p-6 space-y-5">
          <div className="space-y-3">
            <h2 className="text-xs font-medium text-text-muted block">
              Data
            </h2>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
              <div>
                <h3 className="text-sm font-medium text-text-primary">Export your Nittoo data</h3>
                <p className="text-xs text-text-secondary mt-0.5 max-w-md leading-relaxed">
                  Download your Nittoo data as a spreadsheet, report, or backup.
                </p>
                <span className="text-xs text-text-muted font-mono block mt-1.5">
                  Available formats: Excel · CSV · PDF · JSON
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsExportModalOpen(true)}
                className="btn-press h-10 px-4 rounded-lg bg-surface-card border border-surface-border hover:bg-surface-subtle text-text-primary text-xs font-medium transition-colors self-start sm:self-auto cursor-pointer inline-flex items-center gap-1.5 shrink-0"
              >
                Export data
              </button>
            </div>
          </div>

          <div className="pt-5 border-t border-surface-border-subtle space-y-3">
            <span className="text-xs font-medium text-text-muted block">
              Backup & restore
            </span>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
              <div>
                <h3 className="text-sm font-medium text-text-primary">Backup & Restore</h3>
                <p className="text-xs text-text-secondary mt-0.5 max-w-md leading-relaxed">
                  Keep a copy of your Nittoo data and restore it when needed.
                </p>
                <span className="text-xs text-text-muted font-mono block mt-1.5">
                  Restore format: JSON Backup (.json)
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 self-stretch sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  disabled={isDownloadingBackup}
                  className="btn-press h-10 px-4 rounded-lg bg-surface-card border border-surface-border hover:bg-surface-subtle text-text-primary text-xs font-medium transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
                >
                  <Download size={16} strokeWidth={1.5} className="text-text-muted" aria-hidden="true" />
                  <span>{isDownloadingBackup ? 'Preparing...' : 'Download Backup'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsRestoreModalOpen(true)}
                  className="btn-press h-10 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-medium transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
                  aria-label="Restore Backup"
                >
                  <Upload size={16} strokeWidth={1.5} aria-hidden="true" />
                  <span>Restore Backup</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 7. DELETE ACCOUNT (DANGER ZONE) */}
        <div className="p-6 space-y-3 bg-surface-card">
          <h2 className="text-xs font-medium text-status-critical-text block">
            Delete account
          </h2>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
            <div>
              <h3 className="text-sm font-medium text-text-primary">Delete Account</h3>
              <p className="text-xs text-text-secondary mt-0.5 max-w-md leading-relaxed">
                Permanently remove your account and associated Nittoo data.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsDeleteModalOpen(true)}
              className="btn-press h-10 px-4 rounded-lg border border-status-critical-border bg-surface-card hover:bg-status-critical-bg text-status-critical-text text-xs font-medium transition-colors self-start sm:self-auto cursor-pointer shrink-0"
            >
              Delete Account
            </button>
          </div>
        </div>
      </div>

      {/* Dialog Modals */}
      <ExportDataModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
      />

      <RestoreDataModal
        isOpen={isRestoreModalOpen}
        onClose={() => setIsRestoreModalOpen(false)}
        onSuccess={() => setSuccessMessage('Backup restored successfully.')}
      />

      <ChangeEmailModal
        isOpen={isEmailModalOpen}
        onClose={() => setIsEmailModalOpen(false)}
        onSuccess={(msg) => setSuccessMessage(msg)}
      />

      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        onSuccess={(msg) => setSuccessMessage(msg)}
      />

      <SignOutAllSessionsModal
        isOpen={isSessionsModalOpen}
        onClose={() => setIsSessionsModalOpen(false)}
      />

      <DeleteAccountModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
      />
    </div>
  );
};
