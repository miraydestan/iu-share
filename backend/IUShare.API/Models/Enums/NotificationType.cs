namespace IUShare.API.Models.Enums;

public enum NotificationType
{
    NewMessage,
    NewListing,
    BorrowNeedCreated,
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
