namespace IUShare.API.Models.Enums;

public enum NotificationType
{
    NewMessage,
    BorrowRequestReceived,
    BorrowRequestApproved,
    BorrowRequestRejected,
    BorrowRequestCancelled,
    BorrowHandedOver,
    BorrowReturnRequested,
    BorrowReturned,
    BorrowOverdue,
    ListingFavorited,
    System
}
