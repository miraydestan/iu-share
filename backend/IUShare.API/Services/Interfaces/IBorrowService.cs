using IUShare.API.DTOs.Borrowing;
using IUShare.API.DTOs.Common;

namespace IUShare.API.Services.Interfaces;

public interface IBorrowService
{
    Task<BorrowRequestDto> CreateRequestAsync(
        CreateBorrowRequestRequest request,
        CancellationToken cancellationToken = default);

    Task<BorrowRequestDto> GetRequestByIdAsync(
        Guid requestId,
        CancellationToken cancellationToken = default);

    Task<PagedResponse<BorrowRequestDto>> GetRequestsForListingAsync(
        Guid listingId,
        BorrowRequestFilterQuery query,
        CancellationToken cancellationToken = default);

    Task<PagedResponse<BorrowRequestDto>> GetRequestsAsBorrowerAsync(
        BorrowRequestFilterQuery query,
        CancellationToken cancellationToken = default);

    Task<PagedResponse<BorrowRequestDto>> GetRequestsAsLenderAsync(
        BorrowRequestFilterQuery query,
        CancellationToken cancellationToken = default);

    Task<BorrowApprovalResultDto> ApproveRequestAsync(
        Guid requestId,
        ApproveBorrowRequestRequest? request,
        CancellationToken cancellationToken = default);

    Task<BorrowRequestDto> RejectRequestAsync(
        Guid requestId,
        RejectBorrowRequestRequest? request,
        CancellationToken cancellationToken = default);

    Task<BorrowRequestDto> CancelRequestAsync(
        Guid requestId,
        CancellationToken cancellationToken = default);

    Task<BorrowTransactionDto> GetTransactionByIdAsync(
        Guid transactionId,
        CancellationToken cancellationToken = default);

    Task<PagedResponse<BorrowTransactionDto>> GetTransactionHistoryAsync(
        BorrowTransactionFilterQuery query,
        CancellationToken cancellationToken = default);

    Task<BorrowTransactionDto> RecordHandoverAsync(
        Guid transactionId,
        RecordHandoverRequest? request,
        CancellationToken cancellationToken = default);

    Task<BorrowTransactionDto> ConfirmReceiptAsync(
        Guid transactionId,
        CancellationToken cancellationToken = default);

    Task<BorrowTransactionDto> RequestReturnAsync(
        Guid transactionId,
        CancellationToken cancellationToken = default);

    Task<BorrowTransactionDto> ConfirmReturnAsync(
        Guid transactionId,
        ConfirmReturnRequest? request,
        CancellationToken cancellationToken = default);

    Task<BorrowTransactionDto> CancelTransactionAsync(
        Guid transactionId,
        CancellationToken cancellationToken = default);

    Task<BorrowTransactionDto> UpdateTransactionStatusAsync(
        Guid transactionId,
        UpdateBorrowTransactionStatusRequest request,
        CancellationToken cancellationToken = default);

    Task<BorrowTransactionDto> ResolveDisputeAsync(
        Guid transactionId,
        ResolveBorrowDisputeRequest request,
        CancellationToken cancellationToken = default);
}
