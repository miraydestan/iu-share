using IUShare.API.Data;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Options;
using IUShare.API.Services.Interfaces;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IUShare.API.Services.Implementations;

/// <summary>
/// Durable push delivery from the transactional outbox. Rows are claimed with a lease
/// (<c>FOR UPDATE SKIP LOCKED</c>) so several instances cooperate without duplicate sends; per-device
/// <see cref="PushDelivery"/> rows make retries idempotent for devices Expo already accepted. Delivery is
/// at-least-once: the only unavoidable duplicate window is a crash between Expo accepting a batch and the ticket
/// bookkeeping commit. Failures here never touch the business transaction that created the notification.
/// </summary>
public sealed class PushOutboxProcessor(
    IServiceScopeFactory scopeFactory,
    TimeProvider timeProvider,
    IOptions<NotificationDeliveryOptions> deliveryOptions,
    IOptions<ExpoPushOptions> expoOptions,
    ILogger<PushOutboxProcessor> logger)
{
    private const string DeviceNotRegistered = "DeviceNotRegistered";

    private sealed class MessageState
    {
        public int Outstanding { get; set; }

        public int Ticketed { get; set; }

        public bool HadPriorTicket { get; set; }

        public string? RetryError { get; set; }

        public bool Permanent { get; set; }
    }

    private sealed record SendItem(PushOutboxMessage Message, UserPushToken Token, ExpoPushMessage Payload);

    /// <summary>Claims and delivers one batch of due outbox messages. Returns the number of claimed messages.</summary>
    public async Task<int> ProcessBatchAsync(CancellationToken cancellationToken = default)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var client = scope.ServiceProvider.GetRequiredService<IExpoPushClient>();
        var cfg = deliveryOptions.Value;
        var expo = expoOptions.Value;
        var now = timeProvider.GetUtcNow().UtcDateTime;

        var claimed = await ClaimAsync(db, cfg, now, cancellationToken);
        if (claimed.Count == 0)
        {
            return 0;
        }

        var notificationIds = claimed.Select(m => m.NotificationId).ToList();
        var userIds = claimed.Select(m => m.UserId).Distinct().ToList();
        var outboxIds = claimed.Select(m => m.Id).ToList();

        var notifications = await db.Notifications.AsNoTracking()
            .Where(n => notificationIds.Contains(n.Id))
            .ToDictionaryAsync(n => n.Id, cancellationToken);

        var preferences = await db.UserNotificationPreferences.AsNoTracking()
            .Where(p => userIds.Contains(p.UserId))
            .ToDictionaryAsync(p => p.UserId, cancellationToken);

        var tokensByUser = (await db.UserPushTokens.AsNoTracking()
                .Where(t => t.IsActive && userIds.Contains(t.UserId))
                .ToListAsync(cancellationToken))
            .ToLookup(t => t.UserId);

        var priorDeliveries = await db.PushDeliveries.AsNoTracking()
            .Where(d => outboxIds.Contains(d.OutboxMessageId))
            .Select(d => new { d.OutboxMessageId, d.ExpoPushToken, d.Status })
            .ToListAsync(cancellationToken);

        var maxAge = TimeSpan.FromHours(cfg.MaxPushAgeHours);
        var items = new List<SendItem>();
        var states = new Dictionary<Guid, MessageState>();

        foreach (var message in claimed)
        {
            if (now - message.CreatedAtUtc > maxAge)
            {
                Close(message, PushOutboxStatus.Skipped, "expired", now);
                continue;
            }

            if (!notifications.TryGetValue(message.NotificationId, out var notification))
            {
                Close(message, PushOutboxStatus.Skipped, "notification_missing", now);
                continue;
            }

            if (notification.IsRead)
            {
                Close(message, PushOutboxStatus.Skipped, "already_read", now);
                continue;
            }

            preferences.TryGetValue(message.UserId, out var preference);
            if (!NotificationRules.IsPushEnabled(preference) ||
                !NotificationRules.IsCategoryEnabled(notification.Type, preference))
            {
                Close(message, PushOutboxStatus.Skipped, "preferences_disabled", now);
                continue;
            }

            var served = priorDeliveries
                .Where(d => d.OutboxMessageId == message.Id)
                .ToList();
            var servedTokens = served.Select(d => d.ExpoPushToken).ToHashSet(StringComparer.Ordinal);
            var targets = tokensByUser[message.UserId]
                .Where(t => !servedTokens.Contains(t.ExpoPushToken))
                .ToList();

            var state = new MessageState
            {
                HadPriorTicket = served.Any(d => d.Status is PushDeliveryStatus.Ticketed or PushDeliveryStatus.Delivered)
            };

            if (targets.Count == 0)
            {
                if (served.Count > 0)
                {
                    Close(message, PushOutboxStatus.Completed, null, now);
                    if (state.HadPriorTicket)
                    {
                        states[message.Id] = state;
                    }
                }
                else
                {
                    Close(message, PushOutboxStatus.Skipped, "no_active_tokens", now);
                }

                continue;
            }

            states[message.Id] = state;
            foreach (var token in targets)
            {
                items.Add(new SendItem(message, token, BuildPayload(notification, token, cfg)));
                state.Outstanding++;
            }
        }

        var invalidTokenIds = new HashSet<Guid>();
        var usedTokenIds = new HashSet<Guid>();
        var cancelled = false;

        try
        {
            foreach (var chunk in items.Chunk(expo.SendBatchSize))
            {
                IReadOnlyList<ExpoPushTicket> tickets;
                try
                {
                    tickets = await client.SendAsync(chunk.Select(i => i.Payload).ToList(), cancellationToken);
                    if (tickets.Count != chunk.Length)
                    {
                        throw new ExpoPushException("Expo returned an unexpected number of tickets.", isRetryable: true);
                    }
                }
                catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
                {
                    throw;
                }
                catch (Exception ex)
                {
                    var permanent = ex is ExpoPushException { IsRetryable: false };
                    var description = NotificationTemplates.Truncate(
                        ex is ExpoPushException ? ex.Message : "unexpected_send_error", 450);
                    logger.LogWarning(ex, "Expo push send failed for a batch of {Count} messages.", chunk.Length);

                    foreach (var item in chunk)
                    {
                        var st = states[item.Message.Id];
                        st.Outstanding--;
                        st.RetryError = description;
                        st.Permanent |= permanent;
                    }

                    continue;
                }

                for (var i = 0; i < chunk.Length; i++)
                {
                    ApplyTicket(db, chunk[i], tickets[i], states[chunk[i].Message.Id], now, cfg, invalidTokenIds, usedTokenIds);
                }
            }
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            cancelled = true;
        }

        var notificationsWithPush = new List<Guid>();
        foreach (var message in claimed.Where(m => m.Status == PushOutboxStatus.Pending))
        {
            message.LockedUntilUtc = null;

            if (!states.TryGetValue(message.Id, out var state) || state.Outstanding > 0)
            {
                // Not attempted (shutdown mid-batch): release the lease untouched so another worker retries promptly.
                continue;
            }

            if (state.RetryError is not null)
            {
                message.AttemptCount++;
                message.LastError = state.RetryError;
                if (state.Permanent || message.AttemptCount >= cfg.MaxAttempts)
                {
                    message.Status = PushOutboxStatus.Failed;
                    message.ProcessedAtUtc = now;
                }
                else
                {
                    message.NextAttemptAtUtc = now + NotificationRules.ComputeRetryDelay(
                        message.AttemptCount, cfg.RetryBaseSeconds, cfg.RetryMaxSeconds);
                }
            }
            else
            {
                message.Status = PushOutboxStatus.Completed;
                message.LastError = null;
                message.ProcessedAtUtc = now;
            }
        }

        foreach (var message in claimed.Where(m => m.Status == PushOutboxStatus.Completed))
        {
            if (states.TryGetValue(message.Id, out var state) && (state.Ticketed > 0 || state.HadPriorTicket))
            {
                notificationsWithPush.Add(message.NotificationId);
            }
        }

        try
        {
            // Persist with CancellationToken.None: tickets Expo already accepted must be recorded even during shutdown.
            await db.SaveChangesAsync(CancellationToken.None);
        }
        catch (DbUpdateException ex)
        {
            logger.LogWarning(
                ex,
                "Could not persist push delivery results (rows were likely deleted concurrently); affected messages will be retried after lease expiry.");
            return claimed.Count;
        }

        await DeactivateTokensAsync(db, invalidTokenIds, DeviceNotRegistered, now);
        await TouchTokensAsync(db, usedTokenIds, now);

        if (notificationsWithPush.Count > 0)
        {
            await db.Notifications
                .Where(n => notificationsWithPush.Contains(n.Id) && n.PushSentAtUtc == null)
                .ExecuteUpdateAsync(s => s.SetProperty(n => n.PushSentAtUtc, now), CancellationToken.None);
        }

        if (cancelled)
        {
            cancellationToken.ThrowIfCancellationRequested();
        }

        return claimed.Count;
    }

    /// <summary>Checks Expo receipts for accepted tickets; deactivates DeviceNotRegistered tokens.</summary>
    public async Task<int> ProcessReceiptsAsync(CancellationToken cancellationToken = default)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var client = scope.ServiceProvider.GetRequiredService<IExpoPushClient>();
        var cfg = deliveryOptions.Value;
        var expo = expoOptions.Value;
        var now = timeProvider.GetUtcNow().UtcDateTime;

        List<PushDelivery> claimed;
        await using (var tx = await db.Database.BeginTransactionAsync(cancellationToken))
        {
            claimed = await db.PushDeliveries
                .FromSql($"SELECT * FROM push_deliveries WHERE status = 'Ticketed' AND receipt_check_after_utc <= {now} ORDER BY receipt_check_after_utc, id LIMIT {expo.ReceiptBatchSize} FOR UPDATE SKIP LOCKED")
                .ToListAsync(cancellationToken);

            if (claimed.Count == 0)
            {
                return 0;
            }

            var lease = now.AddSeconds(cfg.LeaseSeconds);
            foreach (var delivery in claimed)
            {
                delivery.ReceiptCheckAfterUtc = lease;
            }

            await db.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);
        }

        var retryDelay = TimeSpan.FromMinutes(cfg.ReceiptRetryMinutes);
        var maxAge = TimeSpan.FromHours(cfg.ReceiptMaxAgeHours);

        IReadOnlyDictionary<string, ExpoPushReceipt> receipts;
        try
        {
            receipts = await client.GetReceiptsAsync(
                claimed.Select(d => d.TicketId!).ToList(),
                cancellationToken);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Expo receipt lookup failed for {Count} tickets; will retry.", claimed.Count);
            foreach (var delivery in claimed)
            {
                delivery.ReceiptAttemptCount++;
                delivery.ReceiptCheckAfterUtc = now + retryDelay;
            }

            await db.SaveChangesAsync(CancellationToken.None);
            return 0;
        }

        var invalidTokens = new Dictionary<string, DateTime>(StringComparer.Ordinal);

        foreach (var delivery in claimed)
        {
            if (delivery.TicketId is not null && receipts.TryGetValue(delivery.TicketId, out var receipt))
            {
                if (receipt.IsOk)
                {
                    delivery.Status = PushDeliveryStatus.Delivered;
                    delivery.ReceiptCheckAfterUtc = null;
                }
                else if (string.Equals(receipt.ErrorCode, DeviceNotRegistered, StringComparison.Ordinal))
                {
                    delivery.Status = PushDeliveryStatus.TokenInvalid;
                    delivery.ErrorCode = receipt.ErrorCode;
                    delivery.ErrorMessage = NotificationTemplates.Truncate(receipt.Message ?? string.Empty, 500);
                    delivery.ReceiptCheckAfterUtc = null;
                    invalidTokens[delivery.ExpoPushToken] = invalidTokens.TryGetValue(delivery.ExpoPushToken, out var seen)
                        ? (seen > delivery.CreatedAtUtc ? seen : delivery.CreatedAtUtc)
                        : delivery.CreatedAtUtc;
                }
                else
                {
                    delivery.Status = PushDeliveryStatus.Failed;
                    delivery.ErrorCode = receipt.ErrorCode;
                    delivery.ErrorMessage = NotificationTemplates.Truncate(receipt.Message ?? string.Empty, 500);
                    delivery.ReceiptCheckAfterUtc = null;
                }
            }
            else if (now - delivery.CreatedAtUtc > maxAge)
            {
                delivery.Status = PushDeliveryStatus.Expired;
                delivery.ReceiptCheckAfterUtc = null;
            }
            else
            {
                delivery.ReceiptAttemptCount++;
                delivery.ReceiptCheckAfterUtc = now + retryDelay;
            }
        }

        await db.SaveChangesAsync(CancellationToken.None);

        foreach (var (tokenValue, sentAt) in invalidTokens)
        {
            // Skip tokens that were re-registered after the push was sent: the device may be valid again.
            await db.UserPushTokens
                .Where(t => t.ExpoPushToken == tokenValue && t.IsActive && t.UpdatedAtUtc <= sentAt)
                .ExecuteUpdateAsync(
                    s => s
                        .SetProperty(t => t.IsActive, false)
                        .SetProperty(t => t.InvalidatedAtUtc, now)
                        .SetProperty(t => t.LastFailureReason, DeviceNotRegistered)
                        .SetProperty(t => t.FailureCount, t => t.FailureCount + 1)
                        .SetProperty(t => t.UpdatedAtUtc, now),
                    CancellationToken.None);
        }

        return claimed.Count;
    }

    /// <summary>Removes finished outbox rows (deliveries cascade) and fan-out jobs older than the retention window.</summary>
    public async Task<int> PurgeAsync(CancellationToken cancellationToken = default)
    {
        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var cutoff = timeProvider.GetUtcNow().UtcDateTime.AddDays(-deliveryOptions.Value.RetentionDays);

        var outbox = await db.PushOutbox
            .Where(m => m.Status != PushOutboxStatus.Pending && m.ProcessedAtUtc != null && m.ProcessedAtUtc < cutoff)
            .ExecuteDeleteAsync(cancellationToken);

        var jobs = await db.NotificationFanoutJobs
            .Where(j => j.Status != FanoutJobStatus.Pending && j.CompletedAtUtc != null && j.CompletedAtUtc < cutoff)
            .ExecuteDeleteAsync(cancellationToken);

        return outbox + jobs;
    }

    private static async Task<List<PushOutboxMessage>> ClaimAsync(
        ApplicationDbContext db,
        NotificationDeliveryOptions cfg,
        DateTime now,
        CancellationToken cancellationToken)
    {
        await using var tx = await db.Database.BeginTransactionAsync(cancellationToken);

        var claimed = await db.PushOutbox
            .FromSql($"SELECT * FROM push_outbox WHERE status = 'Pending' AND next_attempt_at_utc <= {now} AND (locked_until_utc IS NULL OR locked_until_utc < {now}) ORDER BY next_attempt_at_utc, id LIMIT {cfg.OutboxBatchSize} FOR UPDATE SKIP LOCKED")
            .ToListAsync(cancellationToken);

        if (claimed.Count == 0)
        {
            return claimed;
        }

        var lease = now.AddSeconds(cfg.LeaseSeconds);
        foreach (var message in claimed)
        {
            message.LockedUntilUtc = lease;
        }

        await db.SaveChangesAsync(cancellationToken);
        await tx.CommitAsync(cancellationToken);
        return claimed;
    }

    private static void Close(PushOutboxMessage message, PushOutboxStatus status, string? reason, DateTime now)
    {
        message.Status = status;
        message.LastError = reason;
        message.ProcessedAtUtc = now;
        message.LockedUntilUtc = null;
    }

    private static ExpoPushMessage BuildPayload(Notification notification, UserPushToken token, NotificationDeliveryOptions cfg)
    {
        var data = new Dictionary<string, string?>
        {
            ["notificationId"] = notification.Id.ToString(),
            ["type"] = notification.Type.ToString()
        };

        if (!string.IsNullOrEmpty(notification.ReferenceType))
        {
            data["referenceType"] = notification.ReferenceType;
        }

        if (notification.ReferenceId.HasValue)
        {
            data["referenceId"] = notification.ReferenceId.Value.ToString();
        }

        var (pushTitle, pushBody) = BuildMinimizedPushText(notification);

        return new ExpoPushMessage
        {
            To = token.ExpoPushToken,
            Title = pushTitle,
            Body = pushBody,
            Data = data,
            ChannelId = NotificationRules.ResolveChannelId(notification.Type),
            TtlSeconds = cfg.MaxPushAgeHours * 3600
        };
    }

    /// <summary>
    /// Minimizes personal data sent to external push relays (Expo/APNs/FCM) by omitting
    /// actor names, listing titles, and message contents while preserving deep-link metadata.
    /// </summary>
    internal static (string Title, string Body) BuildMinimizedPushText(Notification notification) =>
        notification.Type switch
        {
            NotificationType.NewMessage => ("Yeni mesajın var", "Uygulamada yeni bir mesajın var."),
            NotificationType.NewListing => ("Yeni ilan", "Kampüste yeni bir ilan paylaşıldı."),
            NotificationType.BorrowNeedCreated => ("Yeni ödünç talebi", "Yeni bir ödünç talebi oluşturuldu."),
            NotificationType.BorrowRequestReceived => ("Yeni talep", "İlanın için yeni bir talep aldın."),
            NotificationType.BorrowRequestApproved => ("Talebin onaylandı", "Gönderdiğin talep onaylandı."),
            NotificationType.BorrowRequestRejected => ("Talep güncellendi", "Gönderdiğin talebin durumu güncellendi."),
            NotificationType.BorrowHandedOver => ("İşlem güncellendi", "Ödünç işlemin için teslim kaydı oluşturuldu."),
            NotificationType.BorrowReturnRequested => ("İade talebi", "Ödünç işlemin için iade talebi oluşturuldu."),
            NotificationType.BorrowReturned => ("İade onaylandı", "Ödünç işleminin iadesi tamamlandı."),
            NotificationType.BorrowOverdue => ("İade hatırlatması", "Bir ödünç işleminin iade süresi geçti."),
            NotificationType.ListingFavorited => ("İlan etkileşimi", "İlanın favorilere eklendi."),
            NotificationType.System => ("Vefalaş", "Yeni bir sistem bildirimin var."),
            _ => ("Vefalaş", "Yeni bir bildirimin var.")
        };

    private static void ApplyTicket(
        ApplicationDbContext db,
        SendItem item,
        ExpoPushTicket ticket,
        MessageState state,
        DateTime now,
        NotificationDeliveryOptions cfg,
        HashSet<Guid> invalidTokenIds,
        HashSet<Guid> usedTokenIds)
    {
        state.Outstanding--;

        if (ticket.IsOk && !string.IsNullOrEmpty(ticket.Id))
        {
            db.PushDeliveries.Add(new PushDelivery
            {
                OutboxMessageId = item.Message.Id,
                UserPushTokenId = item.Token.Id,
                ExpoPushToken = item.Token.ExpoPushToken,
                Status = PushDeliveryStatus.Ticketed,
                TicketId = ticket.Id,
                ReceiptCheckAfterUtc = now.AddMinutes(cfg.ReceiptDelayMinutes)
            });
            state.Ticketed++;
            usedTokenIds.Add(item.Token.Id);
            return;
        }

        if (string.Equals(ticket.ErrorCode, DeviceNotRegistered, StringComparison.Ordinal))
        {
            db.PushDeliveries.Add(NewFailedDelivery(item, PushDeliveryStatus.TokenInvalid, ticket));
            invalidTokenIds.Add(item.Token.Id);
            return;
        }

        if (ticket.ErrorCode is "MessageTooBig" or "InvalidCredentials" or "MismatchSenderId")
        {
            // Permanent for this device: retrying the same payload cannot succeed.
            db.PushDeliveries.Add(NewFailedDelivery(item, PushDeliveryStatus.Failed, ticket));
            return;
        }

        // MessageRateExceeded and anything unknown: transient, retry this device later.
        state.RetryError = NotificationTemplates.Truncate(
            $"ticket_error:{ticket.ErrorCode ?? ticket.Status}", 450);
    }

    private static PushDelivery NewFailedDelivery(SendItem item, PushDeliveryStatus status, ExpoPushTicket ticket) =>
        new()
        {
            OutboxMessageId = item.Message.Id,
            UserPushTokenId = item.Token.Id,
            ExpoPushToken = item.Token.ExpoPushToken,
            Status = status,
            ErrorCode = ticket.ErrorCode,
            ErrorMessage = NotificationTemplates.Truncate(ticket.Message ?? string.Empty, 500)
        };

    private static async Task DeactivateTokensAsync(
        ApplicationDbContext db,
        HashSet<Guid> tokenIds,
        string reason,
        DateTime now)
    {
        if (tokenIds.Count == 0)
        {
            return;
        }

        var ids = tokenIds.ToList();
        await db.UserPushTokens
            .Where(t => ids.Contains(t.Id) && t.IsActive && t.UpdatedAtUtc <= now)
            .ExecuteUpdateAsync(
                s => s
                    .SetProperty(t => t.IsActive, false)
                    .SetProperty(t => t.InvalidatedAtUtc, now)
                    .SetProperty(t => t.LastFailureReason, reason)
                    .SetProperty(t => t.FailureCount, t => t.FailureCount + 1)
                    .SetProperty(t => t.UpdatedAtUtc, now),
                CancellationToken.None);
    }

    private static async Task TouchTokensAsync(ApplicationDbContext db, HashSet<Guid> tokenIds, DateTime now)
    {
        if (tokenIds.Count == 0)
        {
            return;
        }

        var ids = tokenIds.ToList();
        await db.UserPushTokens
            .Where(t => ids.Contains(t.Id))
            .ExecuteUpdateAsync(
                s => s
                    .SetProperty(t => t.LastUsedAtUtc, now)
                    .SetProperty(t => t.FailureCount, 0),
                CancellationToken.None);
    }
}
