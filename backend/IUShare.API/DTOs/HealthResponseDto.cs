namespace IUShare.API.DTOs;

public sealed record HealthResponseDto(
    string Status,
    string Service,
    string Environment,
    DateTime TimestampUtc);
