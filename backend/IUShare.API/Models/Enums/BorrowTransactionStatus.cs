namespace IUShare.API.Models.Enums;

public enum BorrowTransactionStatus
{
    AwaitingHandover,
    Borrowed,
    ReturnRequested,
    Returned,
    Overdue,
    Disputed,
    Cancelled
}
