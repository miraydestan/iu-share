namespace IUShare.API.Models.Enums;

public enum PushOutboxStatus
{
    Pending,
    Completed,
    Skipped,
    Failed
}

public enum PushDeliveryStatus
{
    Ticketed,
    Delivered,
    TokenInvalid,
    Failed,
    Expired
}

public enum FanoutJobStatus
{
    Pending,
    Completed,
    Failed,
    Cancelled
}
