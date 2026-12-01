namespace IUShare.API.DTOs.Common;

public record PaginationQuery
{
    public const int DefaultPage = 1;
    public const int DefaultPageSize = 20;
    public const int MaxPageSize = 50;

    public int Page { get; init; } = DefaultPage;

    public int PageSize { get; init; } = DefaultPageSize;

    public (int Page, int PageSize) Normalize()
    {
        var normalizedPage = Page < 1 ? DefaultPage : Page;
        var normalizedSize = PageSize switch
        {
            < 1 => DefaultPageSize,
            > MaxPageSize => MaxPageSize,
            _ => PageSize
        };

        return (normalizedPage, normalizedSize);
    }
}
