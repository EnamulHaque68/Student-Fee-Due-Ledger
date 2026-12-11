using FluentAssertions;
using StudentFeeDueLedger.Application.Students;

namespace StudentFeeDueLedger.UnitTests.Students;

public sealed class GetStudentsHandlerTests
{
    private sealed class CapturingStudentListRepository : IStudentListRepository
    {
        public string? LastSearch { get; private set; }

        public Task<IReadOnlyList<StudentListItemDto>> SearchAsync(
            string? search,
            CancellationToken cancellationToken = default)
        {
            LastSearch = search;
            return Task.FromResult<IReadOnlyList<StudentListItemDto>>([]);
        }
    }

    [Theory]
    [InlineData(null, null)]
    [InlineData("   ", null)]
    [InlineData("  01711  ", "01711")]
    [InlineData("  Enamul ", "Enamul")]
    public async Task HandleAsync_NormalizesSearchQuery(string? input, string? expected)
    {
        var repo = new CapturingStudentListRepository();
        var handler = new GetStudentsHandler(repo);

        await handler.HandleAsync(input);

        repo.LastSearch.Should().Be(expected);
    }
}
