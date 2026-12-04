using System.Globalization;
using IUShare.API.Models.Enums;

namespace IUShare.API.Services.Implementations;

public readonly record struct NotificationText(string Title, string Body);

public static class NotificationTemplates
{
    public const int MaxTitleLength = 160;
    public const int MaxBodyLength = 500;

    private static readonly CultureInfo TurkishCulture = CultureInfo.GetCultureInfo("tr-TR");

    public static NotificationText NewMessage(string? senderFullName)
    {
        var firstName = ExtractDisplayFirstName(senderFullName);
        return Create(
            "Yeni mesajın var",
            $"{firstName} sana yeni bir mesaj gönderdi.");
    }

    public static NotificationText NewListing() =>
        Create(
            "Vefalaş'ta yeni ilanlar var!",
            "Yeni paylaşımları keşfetmek için hemen göz at.");

    public static NotificationText BorrowNeedCreated(string? ownerFullName)
    {
        var firstName = ExtractDisplayFirstName(ownerFullName);
        var possessive = FormatTurkishGenitive(firstName);
        return Create(
            "Yeni ödünç talebi",
            $"{possessive} bir ödünç talebi var.");
    }

    public static NotificationText BorrowRequestReceived(ListingType listingType, string listingTitle, string? actorFullName)
    {
        var firstName = ExtractDisplayFirstName(actorFullName);
        return listingType == ListingType.Rent
            ? Create(
                "Yeni kiralama talebi",
                $"{firstName}, \"{listingTitle}\" ilanın için kiralama talebi gönderdi.")
            : Create(
                "Yeni ödünç verme teklifi",
                $"{firstName}, \"{listingTitle}\" ödünç talebine yardım teklifi gönderdi.");
    }

    public static NotificationText BorrowRequestApproved(string listingTitle) =>
        Create(
            "Talebin onaylandı",
            $"\"{listingTitle}\" için yaptığın talep onaylandı.");

    public static NotificationText BorrowRequestRejected(string listingTitle) =>
        Create(
            "Talebin reddedildi",
            $"\"{listingTitle}\" için yaptığın talep reddedildi.");

    public static NotificationText BorrowRequestRejectedCompeting(string listingTitle) =>
        Create(
            "Talep seçilmedi",
            $"\"{listingTitle}\" için başka bir talep onaylandığından talebin otomatik olarak reddedildi.");

    public static NotificationText BorrowRequestRejectedListingClosed(string listingTitle) =>
        Create(
            "Talep kapatıldı",
            $"\"{listingTitle}\" ilanı artık aktif olmadığı için bekleyen talebin kapatıldı.");

    public static NotificationText BorrowRequestCancelled(string listingTitle) =>
        Create(
            "Talep iptal edildi",
            $"\"{listingTitle}\" için bekleyen talep iptal edildi.");

    public static NotificationText BorrowTransactionCancelled(string listingTitle) =>
        Create(
            "İşlem iptal edildi",
            $"\"{listingTitle}\" için onaylanmış işlem teslim öncesinde iptal edildi.");

    public static NotificationText BorrowHandedOver(string listingTitle) =>
        Create(
            "Ürün teslim edildi",
            $"\"{listingTitle}\" için teslim kaydı oluşturuldu.");

    public static NotificationText BorrowReturnRequested(string listingTitle) =>
        Create(
            "İade talebi oluşturuldu",
            $"Ödünç alan kişi \"{listingTitle}\" için iade başlattı.");

    public static NotificationText BorrowReturned(string listingTitle) =>
        Create(
            "İade onaylandı",
            $"\"{listingTitle}\" ürününün iadesi onaylandı.");

    public static NotificationText BorrowOverdue(string listingTitle) =>
        Create(
            "İade süresi geçti",
            $"Ödünç aldığın \"{listingTitle}\" ürünü gecikmiş olarak işaretlendi.");

    public static NotificationText BorrowDisputed(string listingTitle) =>
        Create(
            "Anlaşmazlık bildirildi",
            $"\"{listingTitle}\" işlemi için anlaşmazlık durumu açıldı.");

    public static NotificationText BorrowDisputeResolvedReturned(string listingTitle) =>
        Create(
            "Anlaşmazlık çözüldü — İade onaylandı",
            $"\"{listingTitle}\" için açılan anlaşmazlık çözüldü ve ürün iade edildi olarak işaretlendi.");

    public static NotificationText BorrowDisputeResolvedCancelled(string listingTitle) =>
        Create(
            "Anlaşmazlık çözüldü — İşlem iptal edildi",
            $"\"{listingTitle}\" için açılan anlaşmazlık çözüldü ve işlem iptal edildi.");

    public static NotificationText ListingFavorited(string listingTitle) =>
        Create(
            "İlanın favorilere eklendi",
            $"Bir öğrenci \"{listingTitle}\" ilanını favorilerine ekledi.");

    public static string ExtractDisplayFirstName(string? fullName)
    {
        if (string.IsNullOrWhiteSpace(fullName))
        {
            return "Bir öğrenci";
        }

        var parts = fullName.Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries);
        return parts.Length > 0 ? parts[0] : "Bir öğrenci";
    }

    public static string FormatTurkishGenitive(string name)
    {
        var trimmed = string.IsNullOrWhiteSpace(name) ? "Bir öğrenci" : name.Trim();
        var lower = trimmed.ToLower(TurkishCulture);

        char? lastVowel = null;
        var endsWithVowel = false;

        for (var i = 0; i < lower.Length; i++)
        {
            var normalized = NormalizeTurkishVowel(lower[i]);
            if (normalized is not null)
            {
                lastVowel = normalized;
                if (i == lower.Length - 1)
                {
                    endsWithVowel = true;
                }
            }
        }

        var suffix = lastVowel switch
        {
            'a' or 'ı' => endsWithVowel ? "nın" : "ın",
            'e' or 'i' => endsWithVowel ? "nin" : "in",
            'o' or 'u' => endsWithVowel ? "nun" : "un",
            'ö' or 'ü' => endsWithVowel ? "nün" : "ün",
            _ => "in"
        };

        return $"{trimmed}'{suffix}";
    }

    private static char? NormalizeTurkishVowel(char ch) => ch switch
    {
        'a' or 'â' => 'a',
        'e' => 'e',
        'ı' => 'ı',
        'i' or 'î' => 'i',
        'o' => 'o',
        'ö' => 'ö',
        'u' or 'û' => 'u',
        'ü' => 'ü',
        _ => null
    };

    private static NotificationText Create(string title, string body) =>
        new(Truncate(title, MaxTitleLength), Truncate(body, MaxBodyLength));

    public static string Truncate(string value, int maxLength) =>
        value.Length <= maxLength ? value : value[..(maxLength - 3)] + "...";
}
