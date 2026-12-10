// components/StatusCell.tsx
import { useMemo } from 'react';
import { useStatusSettings } from '../../../../../hooks/useStatusSettings';
import { useLocale } from '../../../../../context/LocaleContext';
import { statusLabel, useStatusLabels } from '../../../../../utils/statusLabel';

interface StatusCellProps {
  status: string;
  applicant?: any;
  companyId?: string | null;
  allCompanies?: any[];
  selectedCompanyFilter?: string[] | null;
  showTooltip?: boolean;
  className?: string;
  onClick?: (status: string, applicant: any) => void;
}

export function StatusCell({
  status,
  applicant,
  companyId,
  allCompanies = [],
  selectedCompanyFilter,
  showTooltip = true,
  className = '',
  onClick,
}: StatusCellProps) {
  const { t } = useLocale();
  // Determine which company to use for status settings
  const effectiveCompany = useMemo(() => {
    // Priority 1: If a single company is selected in the filter (for Super Admin)
    if (selectedCompanyFilter && selectedCompanyFilter.length === 1) {
      const found = allCompanies.find(
        (c: any) => c._id === selectedCompanyFilter[0]
      );
      if (found) {
        return found;
      }
    }

    // Priority 2: Use provided companyId
    if (companyId) {
      const found = allCompanies.find((c: any) => c._id === companyId);
      if (found) {
        return found;
      }
    }

    // Priority 3: Try to extract company from applicant
    if (applicant) {
      const rawCompany =
        applicant?.companyId || applicant?.company || applicant?.companyObj;
      if (rawCompany) {
        const companyIdValue =
          typeof rawCompany === 'string'
            ? rawCompany
            : rawCompany?._id || rawCompany?.id;
        if (companyIdValue) {
          const found = allCompanies.find((c: any) => c._id === companyIdValue);
          if (found) {
            return found;
          }
        }
      }
    }

    return null;
  }, [selectedCompanyFilter, companyId, applicant, allCompanies]);

  // Get status settings for the effective company
  const { getColor, getTextColor, getDescription, statusOptions } =
    useStatusSettings(effectiveCompany);

  // Get status colors
  const colors = useMemo(() => {
    if (!status) {
      return { bg: '#F3F4F6', color: '#1F2937' };
    }

    // Try to get colors from company settings
    const bgColor = getColor(status);
    const textColor = getTextColor(status);

    // If we got valid colors from company settings, use them
    if (bgColor && textColor) {
      return { bg: bgColor, color: textColor };
    }

    // Fallback - try to find the status in statusOptions
    const statusOption = statusOptions.find((opt) => opt.value === status);
    if (statusOption && statusOption.color) {
      return {
        bg: statusOption.color,
        color: statusOption.textColor || '#FFFFFF',
      };
    }

    // Ultimate fallback
    return { bg: '#F3F4F6', color: '#1F2937' };
  }, [status, getColor, getTextColor, statusOptions]);

  // Get status description/tooltip text
  const statusNames = useStatusLabels();
  const companyKey = effectiveCompany ?? companyId ?? undefined;
  const tooltip = useMemo(() => {
    void statusNames; // re-run when companies' status names load or change
    const description = getDescription(status);
    return description || `${t('status', 'applicants')}: ${statusLabel(status, companyKey)}`;
  }, [status, getDescription, t, companyKey, statusNames]);

  // Format status label for display
  const label = useMemo(() => {
    void statusNames;
    if (!status) return '-';
    return statusLabel(status, companyKey);
  }, [status, companyKey, statusNames]);

  const handleClick = () => {
    if (onClick) {
      onClick(status, applicant);
    }
  };

  return (
    <span
      onClick={handleClick}
      title={showTooltip ? tooltip : undefined}
      className={`inline-flex items-center justify-center rounded-full px-3 py-1 text-xs font-semibold transition-all duration-200 hover:opacity-80 ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
      style={{
        backgroundColor: colors.bg,
        color: colors.color,
      }}
    >
      <span>{label}</span>
    </span>
  );
}

export default StatusCell;
