// ==============================================================================
// Nittoo Plan Restock Modal (Stage 21)
// Restrained, accessible modal for scheduling restock reminders relative to
// predicted container lifespan or on a chosen custom date.
// ==============================================================================

import React, { useState, useEffect } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { db } from '../lib/dataSource';
import { getTodayLocal, formatDisplayDate } from '../lib/dateUtils';
import {
  calculatePredictedLifespan,
  getValidFinishedPeriods,
} from '../lib/prediction';
import { calculateConfidence, getConfidenceBadgeStyles } from '../lib/confidence';
import { ModalShell } from './ModalShell';
import {
  calculateExpectedFinishDate,
  calculateRelativeReminderDate,
  isValidISODate,
  RELATIVE_REMINDER_OPTIONS,
  type RelativeReminderDays,
} from '../lib/restock';
import {
  isBrowserNotificationSupported,
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  type NotificationPermissionState,
} from '../lib/notifications';
import type { ProductWithDetails, RestockPlan } from '../types';

interface PlanRestockModalProps {
  product: ProductWithDetails | null;
  existingPlan?: RestockPlan | null;
  isOpen: boolean;
  onClose: () => void;
  onSaved: (plan: RestockPlan) => void;
}

export const PlanRestockModal: React.FC<PlanRestockModalProps> = ({
  product,
  existingPlan,
  isOpen,
  onClose,
  onSaved,
}) => {
  const { user } = useAuth();
  const today = getTodayLocal();

  // Prediction calculations from canonical engine
  const activeUsage = product?.active_usage || null;
  const finishedPeriods = product?.finished_periods || [];
  const validCompletedCycles = getValidFinishedPeriods(finishedPeriods).length;
  const averageLifespan = product
    ? calculatePredictedLifespan({
        usagePeriods: finishedPeriods,
        product,
        purchases: product.purchases || [],
        activePurchase: product.active_purchase ?? product.latest_purchase,
      })
    : null;
  const hasPrediction = averageLifespan !== null && averageLifespan > 0 && !!activeUsage;
  const expectedFinishDate =
    hasPrediction && activeUsage
      ? calculateExpectedFinishDate(activeUsage.opened_date, averageLifespan)
      : null;

  const confidence = calculateConfidence(validCompletedCycles);
  const badgeStyles = getConfidenceBadgeStyles(confidence.state);

  // Form State
  const [mode, setMode] = useState<'relative' | 'custom'>('relative');
  const [selectedDays, setSelectedDays] = useState<RelativeReminderDays>(14);
  const [customDate, setCustomDate] = useState<string>(today);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Browser Notification opt-in state
  const [notifPermission, setNotifPermission] = useState<NotificationPermissionState>('unsupported');

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setNotifPermission(getBrowserNotificationPermission());

      if (existingPlan) {
        setMode(existingPlan.mode);
        if (existingPlan.mode === 'relative' && existingPlan.days_before_finish !== null) {
          setSelectedDays(existingPlan.days_before_finish as RelativeReminderDays);
        } else {
          setCustomDate(existingPlan.reminder_date);
        }
      } else {
        if (hasPrediction) {
          setMode('relative');
          setSelectedDays(14);
        } else {
          setMode('custom');
          setCustomDate(today);
        }
      }
    }
  }, [isOpen, existingPlan, hasPrediction, today]);

  if (!product || !activeUsage) return null;

  // Deterministic reminder date preview calculation
  let calculatedReminderDate = '';
  if (mode === 'relative' && expectedFinishDate) {
    calculatedReminderDate = calculateRelativeReminderDate(expectedFinishDate, selectedDays);
  } else {
    calculatedReminderDate = customDate;
  }

  const handleEnableNotifications = async () => {
    const res = await requestBrowserNotificationPermission();
    setNotifPermission(res);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);

    if (mode === 'relative') {
      if (!expectedFinishDate) {
        setError('Cannot schedule relative reminder without an estimated finish date.');
        return;
      }
      if (!calculatedReminderDate || !isValidISODate(calculatedReminderDate)) {
        setError('Calculated reminder date is invalid.');
        return;
      }
    } else {
      if (!customDate || !isValidISODate(customDate)) {
        setError('Please enter a valid calendar date (YYYY-MM-DD).');
        return;
      }
    }

    setSubmitting(true);
    try {
      let saved: RestockPlan;
      if (existingPlan) {
        saved = await db.updateRestockPlan(user.id, existingPlan.id, {
          mode,
          days_before_finish: mode === 'relative' ? selectedDays : null,
          reminder_date: calculatedReminderDate,
          status: 'planned',
        });
      } else {
        saved = await db.createRestockPlan(user.id, {
          product_id: product.id,
          usage_period_id: activeUsage.id,
          mode,
          days_before_finish: mode === 'relative' ? selectedDays : null,
          reminder_date: calculatedReminderDate,
        });
      }
      onSaved(saved);
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save restock plan';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen && !!product}
      onClose={onClose}
      ariaLabelledBy="plan-restock-title"
      panelClassName="w-full max-w-md bg-surface-card rounded-2xl border border-surface-border shadow-[0_8px_24px_rgba(26,29,26,0.08)] p-6 space-y-5 max-h-[90vh] overflow-y-auto"
    >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-xs font-normal text-text-muted block mb-1">
              {existingPlan ? 'Edit Restock Plan' : 'Plan Restock'}
            </span>
            <h3 id="plan-restock-title" className="text-lg font-medium text-text-primary">
              {product.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-text-muted hover:text-text-primary p-1.5 rounded-lg hover:bg-surface-subtle transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-status-critical-bg border border-status-critical-border text-status-critical-text text-xs font-normal flex items-start gap-2">
            <AlertCircle size={16} strokeWidth={1.5} className="shrink-0 mt-0.5" aria-hidden="true" />
            <span className="flex-1 leading-relaxed">{error}</span>
          </div>
        )}

        {/* Prediction Context Card */}
        {hasPrediction && expectedFinishDate ? (
          <div className="bg-surface-bg rounded-xl p-4 border border-surface-border-subtle space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-text-secondary font-normal">Estimated finish</span>
              <span className="font-mono font-medium tabular-nums text-text-primary text-sm">
                {formatDisplayDate(expectedFinishDate)}
              </span>
            </div>
            <div className="flex justify-between items-center pt-2 border-t border-surface-border-subtle">
              <span className="text-text-muted font-mono tabular-nums">
                {Math.round(averageLifespan)}d average · {finishedPeriods.length} cycle
                {finishedPeriods.length === 1 ? '' : 's'}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium ${badgeStyles.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${badgeStyles.dotClass}`} aria-hidden="true" />
                {confidence.label}
              </span>
            </div>
          </div>
        ) : (
          <div className="bg-status-attention-bg rounded-xl p-4 border border-status-attention-border text-xs space-y-1">
            <p className="font-medium text-text-primary">
              Not enough history to estimate when this product will finish.
            </p>
            <p className="text-text-secondary leading-relaxed">
              Restock planning relative to estimated finish will become available once Nittoo has completed usage cycles. You can still set a custom calendar reminder below.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Options */}
          <div>
            <label className="block text-[13px] font-medium text-text-primary mb-2">
              Remind me:
            </label>

            <div className="space-y-2 text-xs">
              {hasPrediction &&
                RELATIVE_REMINDER_OPTIONS.map((days) => (
                  <label
                    key={days}
                    className={`flex items-center justify-between p-3 rounded-lg border transition-colors cursor-pointer ${
                      mode === 'relative' && selectedDays === days
                        ? 'border-brand-primary bg-status-healthy-bg/50 text-text-primary font-medium'
                        : 'border-surface-border hover:bg-surface-bg text-text-secondary'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="restock-option"
                        checked={mode === 'relative' && selectedDays === days}
                        onChange={() => {
                          setMode('relative');
                          setSelectedDays(days);
                        }}
                        className="accent-brand-primary"
                      />
                      <span>{days === 0 ? 'On expected finish' : `${days} days before`}</span>
                    </div>
                    {expectedFinishDate && (
                      <span className="text-[11px] font-mono tabular-nums font-normal text-text-muted">
                        {formatDisplayDate(
                          calculateRelativeReminderDate(expectedFinishDate, days)
                        )}
                      </span>
                    )}
                  </label>
                ))}

              {/* Custom Date Option */}
              <label
                className={`flex flex-col gap-2 p-3 rounded-lg border transition-colors cursor-pointer ${
                  mode === 'custom'
                    ? 'border-brand-primary bg-status-healthy-bg/50 text-text-primary'
                    : 'border-surface-border hover:bg-surface-bg text-text-secondary'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="radio"
                    name="restock-option"
                    checked={mode === 'custom'}
                    onChange={() => setMode('custom')}
                    className="accent-brand-primary"
                  />
                  <span className="font-medium">Custom date</span>
                </div>

                {mode === 'custom' && (
                  <div className="mt-1 pl-6">
                    <input
                      type="date"
                      required
                      value={customDate}
                      onChange={(e) => setCustomDate(e.target.value)}
                      disabled={submitting}
                      className="w-full h-9 px-3 rounded-lg border border-surface-border text-xs focus:outline-none focus:border-brand-primary bg-surface-card text-text-primary"
                    />
                  </div>
                )}
              </label>
            </div>
          </div>

          {/* Reminder Date Summary Callout */}
          {calculatedReminderDate && isValidISODate(calculatedReminderDate) && (
            <div className="p-3.5 rounded-xl bg-surface-bg border border-surface-border-subtle flex justify-between items-center text-xs">
              <span className="text-text-secondary font-normal">Reminder date:</span>
              <span className="font-mono font-medium tabular-nums text-text-primary text-sm">
                {formatDisplayDate(calculatedReminderDate)}
              </span>
            </div>
          )}

          {/* Optional Browser Notification Permission Opt-In */}
          {isBrowserNotificationSupported() && notifPermission === 'default' && (
            <div className="p-3 rounded-lg bg-surface-bg border border-surface-border-subtle flex items-center justify-between text-xs">
              <span className="text-text-secondary">Get browser reminders?</span>
              <button
                type="button"
                onClick={handleEnableNotifications}
                className="text-brand-primary hover:text-brand-primary-hover font-medium text-xs underline cursor-pointer"
              >
                Enable browser reminders
              </button>
            </div>
          )}

          <p className="text-xs text-text-muted leading-relaxed">
            Restock reminders do not change your predicted finish date or automatically create purchases. Nittoo surfaces in-app alerts when your reminder arrives.
          </p>

          {/* Actions */}
          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="btn-press h-9 px-4 rounded-lg border border-surface-border bg-surface-card hover:bg-surface-subtle text-text-primary text-xs font-medium transition-colors disabled:opacity-60 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-press h-9 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-medium transition-colors disabled:opacity-60 flex items-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <span className="flex items-center gap-2">
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Saving...</span>
                </span>
              ) : existingPlan ? (
                'Update Restock Plan'
              ) : (
                'Plan Restock'
              )}
            </button>
          </div>
        </form>
    </ModalShell>
  );
};
