namespace IUShare.API.DTOs;

public sealed record DatabaseHealthResponseDto(
    string Status,
    string Service,
    string Database,
    string Message,
    DateTime TimestampUtc);
