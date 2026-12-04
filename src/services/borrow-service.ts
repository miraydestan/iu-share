import { apiClient } from '@/services/api-client';
import type {
  BorrowApprovalResultDto,
  BorrowRequestDto,
  BorrowTransactionDto,
} from '@/types/api';

export const borrowService = {
  getRequestById(requestId: string): Promise<BorrowRequestDto> {
    return apiClient.get<BorrowRequestDto>(`/api/borrow-requests/${requestId}`);
  },

  approveRequest(requestId: string): Promise<BorrowApprovalResultDto> {
    return apiClient.post<BorrowApprovalResultDto>(`/api/borrow-requests/${requestId}/approve`, {});
  },

  rejectRequest(requestId: string): Promise<BorrowRequestDto> {
    return apiClient.post<BorrowRequestDto>(`/api/borrow-requests/${requestId}/reject`, {});
  },

  cancelRequest(requestId: string): Promise<BorrowRequestDto> {
    return apiClient.post<BorrowRequestDto>(`/api/borrow-requests/${requestId}/cancel`);
  },

  getTransactionById(transactionId: string): Promise<BorrowTransactionDto> {
    return apiClient.get<BorrowTransactionDto>(`/api/borrow-transactions/${transactionId}`);
  },

  recordHandover(transactionId: string): Promise<BorrowTransactionDto> {
    return apiClient.post<BorrowTransactionDto>(
      `/api/borrow-transactions/${transactionId}/handover`,
      {}
    );
  },

  confirmReceipt(transactionId: string): Promise<BorrowTransactionDto> {
    return apiClient.post<BorrowTransactionDto>(
      `/api/borrow-transactions/${transactionId}/confirm-receipt`
    );
  },

  requestReturn(transactionId: string): Promise<BorrowTransactionDto> {
    return apiClient.post<BorrowTransactionDto>(
      `/api/borrow-transactions/${transactionId}/request-return`
    );
  },

  confirmReturn(transactionId: string): Promise<BorrowTransactionDto> {
    return apiClient.post<BorrowTransactionDto>(
      `/api/borrow-transactions/${transactionId}/confirm-return`,
      {}
    );
  },

  cancelTransaction(transactionId: string): Promise<BorrowTransactionDto> {
    return apiClient.post<BorrowTransactionDto>(`/api/borrow-transactions/${transactionId}/cancel`);
  },
};
