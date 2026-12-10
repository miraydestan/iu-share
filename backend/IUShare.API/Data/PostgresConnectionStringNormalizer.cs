using Npgsql;

namespace IUShare.API.Data;

/// <summary>
/// Normalizes PostgreSQL connection strings so both standard Npgsql key-value strings and
/// URI-style connection strings (such as Neon <c>postgresql://...</c> URLs) work seamlessly.
/// </summary>
public static class PostgresConnectionStringNormalizer
{
    public static string? Normalize(string? connectionString)
    {
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            return connectionString;
        }

        var trimmed = connectionString.Trim();
        if (!trimmed.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase) &&
            !trimmed.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase))
        {
            return trimmed;
        }

        if (!Uri.TryCreate(trimmed, UriKind.Absolute, out var uri) ||
            string.IsNullOrWhiteSpace(uri.Host))
        {
            throw new InvalidOperationException("Database connection string URI is invalid.");
        }

        var database = Uri.UnescapeDataString(uri.AbsolutePath.Trim('/'));
        if (string.IsNullOrWhiteSpace(database))
        {
            throw new InvalidOperationException("Database name is missing in the PostgreSQL connection string URI.");
        }

        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = database,
            SslMode = SslMode.Require
        };

        if (!string.IsNullOrEmpty(uri.UserInfo))
        {
            var colonIndex = uri.UserInfo.IndexOf(':');
            if (colonIndex >= 0)
            {
                var rawUser = uri.UserInfo[..colonIndex];
                var rawPassword = uri.UserInfo[(colonIndex + 1)..];
                if (!string.IsNullOrEmpty(rawUser))
                {
                    builder.Username = Uri.UnescapeDataString(rawUser);
                }

                builder.Password = Uri.UnescapeDataString(rawPassword);
            }
            else
            {
                builder.Username = Uri.UnescapeDataString(uri.UserInfo);
            }
        }

        ApplyQueryParameters(uri.Query, builder);

        return builder.ConnectionString;
    }

    private static void ApplyQueryParameters(string query, NpgsqlConnectionStringBuilder builder)
    {
        if (string.IsNullOrWhiteSpace(query))
        {
            return;
        }

        var span = query.AsSpan();
        if (span[0] == '?')
        {
            span = span[1..];
        }

        foreach (var part in span.ToString().Split('&', StringSplitOptions.RemoveEmptyEntries))
        {
            var eqIndex = part.IndexOf('=');
            var key = (eqIndex >= 0 ? part[..eqIndex] : part).Trim();
            var value = eqIndex >= 0 ? Uri.UnescapeDataString(part[(eqIndex + 1)..].Trim()) : string.Empty;

            if (string.IsNullOrEmpty(key))
            {
                continue;
            }

            if (key.Equals("sslmode", StringComparison.OrdinalIgnoreCase))
            {
                builder.SslMode = value.ToLowerInvariant() switch
                {
                    "disable" => SslMode.Disable,
                    "allow" => SslMode.Allow,
                    "prefer" => SslMode.Prefer,
                    "require" => SslMode.Require,
                    "verify-ca" => SslMode.VerifyCA,
                    "verify-full" => SslMode.VerifyFull,
                    _ => builder.SslMode
                };
            }
            else if (key.Equals("channel_binding", StringComparison.OrdinalIgnoreCase))
            {
                builder.ChannelBinding = value.ToLowerInvariant() switch
                {
                    "disable" => ChannelBinding.Disable,
                    "prefer" => ChannelBinding.Prefer,
                    "require" => ChannelBinding.Require,
                    _ => builder.ChannelBinding
                };
            }
            else if (key.Equals("pooling", StringComparison.OrdinalIgnoreCase) &&
                     bool.TryParse(value, out var pooling))
            {
                builder.Pooling = pooling;
            }
            else if ((key.Equals("timeout", StringComparison.OrdinalIgnoreCase) ||
                      key.Equals("connect_timeout", StringComparison.OrdinalIgnoreCase)) &&
                     int.TryParse(value, out var timeout) &&
                     timeout >= 0)
            {
                builder.Timeout = timeout;
            }
            else if (key.Equals("command_timeout", StringComparison.OrdinalIgnoreCase) &&
                     int.TryParse(value, out var cmdTimeout) &&
                     cmdTimeout >= 0)
            {
                builder.CommandTimeout = cmdTimeout;
            }
        }
    }
}
