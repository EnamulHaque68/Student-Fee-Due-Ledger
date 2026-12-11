using Npgsql;
using StackExchange.Redis;

namespace StudentFeeDueLedger.Infrastructure.Configuration;

/// <summary>
/// Normalizes standard ADO.NET/StackExchange connection strings as well as
/// cloud URI formats (postgres://, postgresql://, redis://, rediss://) provided by
/// free-tier hosts like Neon, Render, and Upstash.
/// </summary>
public static class CloudConnectionStringParser
{
    public static string NormalizePostgresConnectionString(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return raw;
        }

        var trimmed = raw.Trim();
        if (!trimmed.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) &&
            !trimmed.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
        {
            return trimmed;
        }

        var uri = new Uri(trimmed);
        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = uri.Host,
            Port = uri.Port > 0 ? uri.Port : 5432,
            Database = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/')),
            SslMode = SslMode.Require,
        };

        if (!string.IsNullOrEmpty(uri.UserInfo))
        {
            var separatorIndex = uri.UserInfo.IndexOf(':');
            if (separatorIndex >= 0)
            {
                builder.Username = Uri.UnescapeDataString(uri.UserInfo[..separatorIndex]);
                builder.Password = Uri.UnescapeDataString(uri.UserInfo[(separatorIndex + 1)..]);
            }
            else
            {
                builder.Username = Uri.UnescapeDataString(uri.UserInfo);
            }
        }

        if (!string.IsNullOrEmpty(uri.Query))
        {
            foreach (var pair in uri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries))
            {
                var eqIndex = pair.IndexOf('=');
                if (eqIndex <= 0) continue;

                var key = Uri.UnescapeDataString(pair[..eqIndex]).Trim().ToLowerInvariant();
                var value = Uri.UnescapeDataString(pair[(eqIndex + 1)..]).Trim();

                if (key == "sslmode" && Enum.TryParse<SslMode>(value.Replace("-", ""), ignoreCase: true, out var sslMode))
                {
                    builder.SslMode = sslMode;
                }
            }
        }

        return builder.ConnectionString;
    }

    public static ConfigurationOptions ParseRedisConfiguration(string raw)
    {
        var trimmed = string.IsNullOrWhiteSpace(raw) ? "localhost:6379,abortConnect=false" : raw.Trim();

        ConfigurationOptions options;
        if (trimmed.StartsWith("redis://", StringComparison.OrdinalIgnoreCase) ||
            trimmed.StartsWith("rediss://", StringComparison.OrdinalIgnoreCase))
        {
            var uri = new Uri(trimmed);
            options = new ConfigurationOptions
            {
                Ssl = uri.Scheme.Equals("rediss", StringComparison.OrdinalIgnoreCase),
            };
            options.EndPoints.Add(uri.Host, uri.Port > 0 ? uri.Port : 6379);

            if (!string.IsNullOrEmpty(uri.UserInfo))
            {
                var separatorIndex = uri.UserInfo.IndexOf(':');
                if (separatorIndex >= 0)
                {
                    var user = Uri.UnescapeDataString(uri.UserInfo[..separatorIndex]);
                    if (!string.IsNullOrWhiteSpace(user))
                    {
                        options.User = user;
                    }
                    options.Password = Uri.UnescapeDataString(uri.UserInfo[(separatorIndex + 1)..]);
                }
                else
                {
                    options.Password = Uri.UnescapeDataString(uri.UserInfo);
                }
            }

            var dbSegment = uri.AbsolutePath.Trim('/');
            if (int.TryParse(dbSegment, out var dbIndex) && dbIndex >= 0)
            {
                options.DefaultDatabase = dbIndex;
            }
        }
        else
        {
            options = ConfigurationOptions.Parse(trimmed, ignoreUnknown: true);
        }

        options.AbortOnConnectFail = false;
        options.ConnectTimeout = 2000;
        options.SyncTimeout = 2000;
        return options;
    }
}
