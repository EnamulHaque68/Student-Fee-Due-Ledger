using FluentAssertions;
using Npgsql;
using StudentFeeDueLedger.Infrastructure.Configuration;

namespace StudentFeeDueLedger.IntegrationTests;

public sealed class CloudConnectionStringParserTests
{
    [Fact]
    public void NormalizePostgresConnectionString_ParsesNeonStyleUriWithEncodedPassword()
    {
        const string uri = "postgresql://ledger_user:p%40ss%23word@ep-cool-river-123.us-east-2.aws.neon.tech:5432/student_fee_ledger?sslmode=require";

        var normalized = CloudConnectionStringParser.NormalizePostgresConnectionString(uri);
        var builder = new NpgsqlConnectionStringBuilder(normalized);

        builder.Host.Should().Be("ep-cool-river-123.us-east-2.aws.neon.tech");
        builder.Port.Should().Be(5432);
        builder.Database.Should().Be("student_fee_ledger");
        builder.Username.Should().Be("ledger_user");
        builder.Password.Should().Be("p@ss#word");
        builder.SslMode.Should().Be(SslMode.Require);
    }

    [Fact]
    public void NormalizePostgresConnectionString_PassesThroughStandardConnectionString()
    {
        const string raw = "Host=localhost;Port=5432;Database=student_fee_ledger;Username=ledger_user;Password=dev";

        var normalized = CloudConnectionStringParser.NormalizePostgresConnectionString(raw);

        normalized.Should().Be(raw);
    }

    [Fact]
    public void ParseRedisConfiguration_ParsesUpstashTlsUriCleanly()
    {
        const string uri = "rediss://default:AX%2Btoken@flying-mammal-12345.upstash.io:6379";

        var options = CloudConnectionStringParser.ParseRedisConfiguration(uri);

        options.Ssl.Should().BeTrue();
        options.User.Should().Be("default");
        options.Password.Should().Be("AX+token");
        options.AbortOnConnectFail.Should().BeFalse();
        options.EndPoints.Should().ContainSingle();
    }

    [Fact]
    public void ParseRedisConfiguration_ParsesStandardHostPortString()
    {
        var options = CloudConnectionStringParser.ParseRedisConfiguration("localhost:6379,abortConnect=false");

        options.Ssl.Should().BeFalse();
        options.AbortOnConnectFail.Should().BeFalse();
        options.EndPoints.Should().ContainSingle();
    }
}
