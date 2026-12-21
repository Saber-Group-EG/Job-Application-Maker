import { useQuery } from '@tanstack/react-query';
import { hrService } from '../../services/hrService';
import type { AnalyticsFilters, DrillQuery } from '../../types/hr';

// The server caches each answer for ten minutes and clears a company's
// numbers after any HR change, so coming back to the tab asks again.
const opts = { staleTime: 60 * 1000, retry: false, refetchOnWindowFocus: true } as const;
const k = (name: string, c: string | null, f: AnalyticsFilters) => ['hr', 'analytics', name, c, f.from, f.to, f.departmentId ?? null] as const;
export const useWorkforceAnalytics = (c: string | null, f: AnalyticsFilters, enabled = true) => useQuery({ queryKey: k('workforce', c, f), queryFn: () => hrService.analyticsWorkforce(c!, f), enabled: !!c && enabled, ...opts });
export const useAttendanceAnalytics = (c: string | null, f: AnalyticsFilters, enabled = true) => useQuery({ queryKey: k('attendance', c, f), queryFn: () => hrService.analyticsAttendance(c!, f), enabled: !!c && enabled, ...opts });
export const usePayrollAnalytics = (c: string | null, f: AnalyticsFilters, enabled = true) => useQuery({ queryKey: k('payroll', c, f), queryFn: () => hrService.analyticsPayroll(c!, f), enabled: !!c && enabled, ...opts });
export const useLiabilityAnalytics = (c: string | null, f: AnalyticsFilters, enabled = true) => useQuery({ queryKey: k('liability', c, f), queryFn: () => hrService.analyticsLiability(c!, f), enabled: !!c && enabled, ...opts });
export const useAnalyticsDrill = (c: string | null, f: AnalyticsFilters, q: DrillQuery | null) =>
  useQuery({ queryKey: [...k('drill', c, f), q?.kind, q?.key, q?.dep ?? null], queryFn: () => hrService.analyticsDrill(c!, f, q!), enabled: !!c && !!q, ...opts });
