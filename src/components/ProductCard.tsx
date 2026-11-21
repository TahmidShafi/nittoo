// ==============================================================================
// Nittoo Product Card Component
// Displays active essential metrics, urgency badge, refined progress, and finish action
// High visual hierarchy with tactile interaction states
// ==============================================================================

import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { usePrediction } from '../hooks/usePrediction';
import { calculateConfidence } from '../lib/confidence';
import { formatRunOutRange, getEffectiveSize } from '../lib/prediction';
import { calculateExpectedFinishDate } from '../lib/restock';
import { LifespanBar } from './LifespanBar';
import type { ProductWithDetails } from '../types';

interface ProductCardProps {
  product: ProductWithDetails;
  onMarkFinished: (product: ProductWithDetails) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onMarkFinished,
}) => {
  const {
    daysUsed,
    averageLifespan,
    predictedRemainingDays,
    runOutRange,
    validCompletedCycles,
    costPerDay,
    pricePerUnit,
    isOverdue,
    overdueDays,
    urgencyState,
  } = usePrediction(product);

  const activePurchase = product.active_purchase ?? product.latest_purchase;
  const confidence = calculateConfidence(validCompletedCycles);
  const expectedFinishDate =
    product.active_usage && averageLifespan !== null && averageLifespan > 0
      ? calculateExpectedFinishDate(product.active_usage.opened_date, averageLifespan)
      : null;

  return (
    <div className="h-full bg-surface-card border border-surface-border rounded-2xl p-5 shadow-[0_1px_2px_rgba(26,29,26,0.04)] card-interactive flex flex-col justify-between group">
      <div>
        {/* Card Header: Category & Status */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="text-xs font-normal text-text-muted">
            {product.category}
          </span>

          {urgencyState === 'overdue' ? (
            <span className="text-xs font-medium text-status-critical-text bg-status-critical-bg border border-status-critical-border px-2 py-0.5 rounded-md inline-flex items-center gap-1.5 font-mono tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-status-critical-fill" aria-hidden="true" />
              <span>Overdue by {overdueDays}d</span>
            </span>
          ) : urgencyState === 'running_soon' ? (
            <span
              className={`text-xs font-medium px-2 py-0.5 rounded-md border inline-flex items-center gap-1.5 font-mono tabular-nums ${
                predictedRemainingDays !== null && predictedRemainingDays < 14
                  ? 'text-status-attention-text bg-status-attention-bg border-status-attention-border'
                  : 'text-status-healthy-text bg-status-healthy-bg border-status-healthy-border'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  predictedRemainingDays !== null && predictedRemainingDays < 14
                    ? 'bg-status-attention-fill'
                    : 'bg-status-healthy-fill'
                }`}
                aria-hidden="true"
              />
              <span>{predictedRemainingDays}d left</span>
            </span>
          ) : (
            <span className="text-xs font-normal text-status-learning-text bg-status-learning-bg border border-status-learning-border px-2 py-0.5 rounded-md">
              First cycle · Learning
            </span>
          )}
        </div>

        {/* Product Identity */}
        <div>
          <h3 className="font-medium text-text-primary text-base group-hover:text-brand-primary transition-colors line-clamp-1">
            {product.name}
          </h3>
          <p className="text-xs text-text-secondary mt-1 flex items-center gap-1.5 flex-wrap">
            {product.brand && (
              <span className="font-medium text-text-primary">{product.brand}</span>
            )}
            {(() => {
              const eff = getEffectiveSize(activePurchase, product);
              return (
                <>
                  {product.brand && (eff.size_value || activePurchase) && (
                    <span className="text-surface-border" aria-hidden="true">·</span>
                  )}
                  {eff.size_value && (
                    <span className="font-mono tabular-nums">
                      {eff.size_value} {eff.size_unit}
                    </span>
                  )}
                </>
              );
            })()}
            {activePurchase && (
              <>
                <span className="text-surface-border" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">৳{activePurchase.price}</span>
              </>
            )}
            {Boolean(product.unopened_count && product.unopened_count > 0) && (
              <>
                <span className="text-surface-border" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums text-text-muted">
                  {product.unopened_count} backup{product.unopened_count! > 1 ? 's' : ''}
                </span>
              </>
            )}
          </p>
        </div>

        {/* Calibrated Lifespan Ruler */}
        <div className="mt-4 pt-3 border-t border-surface-border-subtle space-y-2">
          <div className="flex justify-between items-center text-xs text-text-secondary gap-2">
            <span>
              Day <strong className="font-mono font-medium tabular-nums text-text-primary">{daysUsed}</strong> in use
            </span>
            {averageLifespan !== null ? (
              <span
                className="text-text-muted font-mono tabular-nums text-xs cursor-help"
                title={`${confidence.label} · ${confidence.supportingText}`}
              >
                ~{Math.round(averageLifespan)}-day expected · {validCompletedCycles} {validCompletedCycles === 1 ? 'cycle' : 'cycles'}
              </span>
            ) : (
              <span className="text-text-muted text-xs">No history yet</span>
            )}
          </div>

          {runOutRange && (
            <p className="text-xs text-text-muted">
              {formatRunOutRange(runOutRange, { expectedFinishDate, isOverdue })}
            </p>
          )}

          <LifespanBar
            daysUsed={daysUsed}
            expectedLifespan={averageLifespan}
            runOutRange={runOutRange}
            isOverdue={isOverdue}
            predictedRemainingDays={predictedRemainingDays}
            heightClass="h-1.5"
          />
        </div>

        {/* Daily Cost & Unit Rate */}
        <div className="mt-4 pt-3 border-t border-surface-border-subtle flex items-baseline justify-between gap-4">
          <div>
            <span className="text-xs font-normal text-text-muted block mb-1">
              Cost per day
            </span>
            {costPerDay !== null ? (
              <div className="flex items-baseline gap-1">
                <span className="text-lg font-mono font-medium tabular-nums text-text-primary">
                  ৳{costPerDay}
                </span>
                <span className="text-xs text-text-muted">/ day</span>
              </div>
            ) : (
              <span className="text-xs text-text-muted">Calculating...</span>
            )}
          </div>

          {pricePerUnit !== null && (
            <div className="text-right">
              <span className="text-xs font-normal text-text-muted block mb-1">
                Unit rate
              </span>
              <span className="text-xs font-mono tabular-nums text-text-secondary">
                ৳{pricePerUnit} / {getEffectiveSize(product.active_purchase ?? product.latest_purchase, product).size_unit}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Card Actions */}
      <div className="mt-5 pt-3 border-t border-surface-border-subtle flex items-center justify-between gap-2">
        <Link
          to={`/product/${product.id}`}
          className="btn-press text-xs font-medium text-brand-primary hover:text-brand-primary-hover inline-flex items-center gap-1 transition-colors"
        >
          <span>View Report</span>
          <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" />
        </Link>
        <button
          type="button"
          onClick={() => onMarkFinished(product)}
          className="btn-press h-8 px-3 rounded-lg bg-surface-card border border-surface-border hover:bg-surface-subtle text-text-primary text-xs font-medium transition-colors cursor-pointer"
        >
          Mark Finished
        </button>
      </div>
    </div>
  );
};
