using StudentFeeDueLedger.Application.Common.Interfaces;
using StudentFeeDueLedger.Domain.Time;

namespace StudentFeeDueLedger.Infrastructure.Time;

public sealed class BangladeshDateTimeProvider : IDateTimeProvider
{
    public DateTimeOffset UtcNow => DateTimeOffset.UtcNow;

    public DateOnly TodayDhakaDate => DhakaTime.ToDhakaDate(UtcNow);
}
