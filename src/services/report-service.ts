import { apiClient } from '@/services/api-client';
import type { CreateReportRequest, ReportCreatedDto } from '@/types/api';

export const reportService = {
  createReport(payload: CreateReportRequest): Promise<ReportCreatedDto> {
    return apiClient.post<ReportCreatedDto>('/api/reports', payload);
  },
};
