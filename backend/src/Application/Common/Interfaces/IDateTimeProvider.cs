namespace StudentFeeDueLedger.Application.Common.Interfaces;

public interface IDateTimeProvider
{
    DateTimeOffset UtcNow { get; }
    DateOnly TodayDhakaDate { get; }
}
