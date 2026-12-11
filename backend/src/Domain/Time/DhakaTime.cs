namespace StudentFeeDueLedger.Domain.Time;

/// <summary>
/// Cross-platform Bangladesh Standard Time (Asia/Dhaka, UTC+6) utilities.
/// </summary>
public static class DhakaTime
{
    public static readonly TimeSpan UtcOffset = TimeSpan.FromHours(6);

    public static readonly TimeZoneInfo TimeZone = ResolveDhakaTimeZone();

    private static TimeZoneInfo ResolveDhakaTimeZone()
    {
        foreach (var id in new[] { "Asia/Dhaka", "Bangladesh Standard Time" })
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (TimeZoneNotFoundException)
            {
            }
            catch (InvalidTimeZoneException)
            {
            }
        }

        return TimeZoneInfo.CreateCustomTimeZone(
            "Asia/Dhaka",
            UtcOffset,
            "Bangladesh Standard Time",
            "Bangladesh Standard Time");
    }

    public static DateTimeOffset ToDhakaOffset(DateTimeOffset utcTimestamp) =>
        TimeZoneInfo.ConvertTime(utcTimestamp, TimeZone);

    public static DateOnly ToDhakaDate(DateTimeOffset utcTimestamp) =>
        DateOnly.FromDateTime(ToDhakaOffset(utcTimestamp).DateTime);

    /// <summary>
    /// Returns the half-open UTC range [StartUtc, EndUtc) corresponding to a Bangladesh business date.
    /// </summary>
    public static (DateTimeOffset StartUtc, DateTimeOffset EndUtc) GetDhakaDayRangeUtc(DateOnly dhakaDate)
    {
        var dhakaStart = new DateTimeOffset(dhakaDate.Year, dhakaDate.Month, dhakaDate.Day, 0, 0, 0, UtcOffset);
        var startUtc = dhakaStart.ToUniversalTime();
        var endUtc = dhakaStart.AddDays(1).ToUniversalTime();
        return (startUtc, endUtc);
    }
}
