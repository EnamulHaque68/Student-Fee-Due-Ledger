using FluentAssertions;
using StudentFeeDueLedger.Domain.Time;

namespace StudentFeeDueLedger.UnitTests;

public sealed class DhakaTimeTests
{
    [Fact]
    public void GetDhakaDayRangeUtc_ReturnsExactUtcPlusSixHalfOpenWindow()
    {
        var dhakaDate = new DateOnly(2026, 12, 11);

        var (startUtc, endUtc) = DhakaTime.GetDhakaDayRangeUtc(dhakaDate);

        startUtc.Should().Be(new DateTimeOffset(2026, 12, 10, 18, 0, 0, TimeSpan.Zero));
        endUtc.Should().Be(new DateTimeOffset(2026, 12, 11, 18, 0, 0, TimeSpan.Zero));
    }

    [Fact]
    public void ToDhakaDate_HandlesUtcMidnightRolloverIntoNextDhakaDay()
    {
        var utc = new DateTimeOffset(2026, 12, 10, 18, 0, 0, TimeSpan.Zero);

        var dhakaDate = DhakaTime.ToDhakaDate(utc);

        dhakaDate.Should().Be(new DateOnly(2026, 12, 11));
    }
}
