using FluentAssertions;
using FluentValidation;
using Microsoft.Extensions.Logging.Abstractions;
using StudentFeeDueLedger.Application.Common.Interfaces;
using StudentFeeDueLedger.Application.Programs;
using StudentFeeDueLedger.Domain.Entities;
using StudentFeeDueLedger.Domain.Exceptions;
using StudentFeeDueLedger.Domain.Services;
using DomainProgram = StudentFeeDueLedger.Domain.Entities.Program;

namespace StudentFeeDueLedger.UnitTests.Programs;

public sealed class ProgramAndCourseHandlersTests
{
    private sealed class FakeClock : IDateTimeProvider
    {
        public DateTimeOffset UtcNow { get; set; } = new(2026, 12, 11, 3, 0, 0, TimeSpan.Zero);
        public DateOnly TodayDhakaDate => new(2026, 12, 11);
    }

    private sealed class FakeCacheService : ICacheService
    {
        public Dictionary<string, object?> Store { get; } = new();
        public List<string> RemovedKeys { get; } = [];
        public bool ThrowOnGet { get; set; }

        public Task<T?> GetAsync<T>(string key, CancellationToken cancellationToken = default)
        {
            if (ThrowOnGet)
            {
                return Task.FromResult<T?>(default);
            }

            return Task.FromResult(Store.TryGetValue(key, out var val) ? (T?)val : default);
        }

        public Task SetAsync<T>(string key, T value, TimeSpan ttl, CancellationToken cancellationToken = default)
        {
            Store[key] = value;
            return Task.CompletedTask;
        }

        public Task RemoveAsync(string key, CancellationToken cancellationToken = default)
        {
            RemovedKeys.Add(key);
            Store.Remove(key);
            return Task.CompletedTask;
        }
    }

    private sealed class InMemoryProgramRepository : IProgramRepository
    {
        public List<(DomainProgram Program, List<Course> Courses)> Data { get; } = [];
        public int GetAllCalls { get; private set; }

        public Task<IReadOnlyList<ProgramDto>> GetAllWithCoursesAsync(CancellationToken cancellationToken = default)
        {
            GetAllCalls++;
            IReadOnlyList<ProgramDto> result = Data.Select(x => new ProgramDto(
                x.Program.Id,
                x.Program.Name,
                x.Program.CreatedAt,
                x.Courses.Select(c => new CourseDto(c.Id, c.Name, c.CurrentFee, c.UpdatedAt)).ToList()))
                .ToList();
            return Task.FromResult(result);
        }

        public Task<ProgramDto> CreateProgramWithCoursesAsync(
            string programName,
            IReadOnlyList<CreateProgramCourseItem> courses,
            DateTimeOffset timestamp,
            CancellationToken cancellationToken = default)
        {
            if (Data.Any(d => d.Program.Name.Equals(programName, StringComparison.OrdinalIgnoreCase)))
            {
                throw new ConflictException($"Program '{programName}' already exists.", "DUPLICATE_PROGRAM_NAME");
            }

            var program = DomainProgram.Create(programName, timestamp);
            var createdCourses = courses.Select(c =>
            {
                var course = Course.Create(c.Name, c.Fee, timestamp);
                program.AddCourse(course);
                return course;
            }).ToList();

            Data.Add((program, createdCourses));

            return Task.FromResult(new ProgramDto(
                program.Id,
                program.Name,
                program.CreatedAt,
                createdCourses.Select(c => new CourseDto(c.Id, c.Name, c.CurrentFee, c.UpdatedAt)).ToList()));
        }

        public Task<CourseDto> UpdateCourseFeeAsync(
            Guid courseId,
            long newFee,
            DateTimeOffset updatedAt,
            CancellationToken cancellationToken = default)
        {
            var course = Data.SelectMany(d => d.Courses).SingleOrDefault(c => c.Id == courseId)
                ?? throw new EntityNotFoundException("Course", courseId);

            course.UpdateFee(newFee, updatedAt);
            return Task.FromResult(new CourseDto(course.Id, course.Name, course.CurrentFee, course.UpdatedAt));
        }
    }

    [Fact]
    public async Task CreateProgramHandler_ValidMultiCourseWithBatch_PersistsAndInvalidatesCache()
    {
        var repo = new InMemoryProgramRepository();
        var cache = new FakeCacheService();
        cache.Store[ProgramCacheKeys.AllPrograms] = new List<ProgramDto>();

        var handler = new CreateProgramHandler(
            repo,
            new CreateProgramRequestValidator(),
            cache,
            new FakeClock(),
            NullLogger<CreateProgramHandler>.Instance);

        var created = await handler.HandleAsync(new CreateProgramRequest(
            "Web Development",
            [
                new CreateProgramCourseItem("Frontend", 12000),
                new CreateProgramCourseItem("Backend", 15000),
                new CreateProgramCourseItem("Database", 8000)
            ],
            "Spring 2027 Batch"));

        created.Name.Should().Be("Web Development - Spring 2027 Batch");
        created.Courses.Should().HaveCount(3);
        cache.RemovedKeys.Should().Contain(ProgramCacheKeys.AllPrograms);
        cache.Store.Should().NotContainKey(ProgramCacheKeys.AllPrograms);
    }

    [Fact]
    public async Task CreateProgramHandler_RejectsInvalidFeesEmptyCoursesAndDuplicateCourseNames()
    {
        var repo = new InMemoryProgramRepository();
        var handler = new CreateProgramHandler(
            repo,
            new CreateProgramRequestValidator(),
            new FakeCacheService(),
            new FakeClock(),
            NullLogger<CreateProgramHandler>.Instance);

        var emptyCoursesAct = () => handler.HandleAsync(new CreateProgramRequest("P1", []));
        await emptyCoursesAct.Should().ThrowAsync<ValidationException>();

        var zeroFeeAct = () => handler.HandleAsync(new CreateProgramRequest(
            "P2", [new CreateProgramCourseItem("Frontend", 0)]));
        await zeroFeeAct.Should().ThrowAsync<ValidationException>();

        var dupCourseAct = () => handler.HandleAsync(new CreateProgramRequest(
            "P3",
            [
                new CreateProgramCourseItem("Frontend", 10000),
                new CreateProgramCourseItem("frontend", 12000)
            ]));
        await dupCourseAct.Should().ThrowAsync<ValidationException>();
    }

    [Fact]
    public async Task CreateProgramHandler_DuplicateProgramName_ThrowsConflict()
    {
        var repo = new InMemoryProgramRepository();
        var handler = new CreateProgramHandler(
            repo,
            new CreateProgramRequestValidator(),
            new FakeCacheService(),
            new FakeClock(),
            NullLogger<CreateProgramHandler>.Instance);

        await handler.HandleAsync(new CreateProgramRequest(
            "Data Engineering", [new CreateProgramCourseItem("Python", 10000)]));

        var dupAct = () => handler.HandleAsync(new CreateProgramRequest(
            "data engineering", [new CreateProgramCourseItem("SQL", 8000)]));

        await dupAct.Should().ThrowAsync<ConflictException>();
    }

    [Fact]
    public async Task GetProgramsHandler_UsesCacheHitAndPopulatesOnMiss()
    {
        var repo = new InMemoryProgramRepository();
        var cache = new FakeCacheService();
        var clock = new FakeClock();

        await repo.CreateProgramWithCoursesAsync(
            "Fullstack", [new CreateProgramCourseItem("API", 15000)], clock.UtcNow);

        var handler = new GetProgramsHandler(repo, cache, NullLogger<GetProgramsHandler>.Instance);

        var first = await handler.HandleAsync();
        first.Should().ContainSingle();
        repo.GetAllCalls.Should().Be(1);
        cache.Store.Should().ContainKey(ProgramCacheKeys.AllPrograms);

        var second = await handler.HandleAsync();
        second.Should().ContainSingle();
        repo.GetAllCalls.Should().Be(1);
    }

    [Fact]
    public async Task UpdateCourseFeeHandler_UpdatesFeeAndInvalidatesCache_WithoutChangingHistoricalStudentSnapshots()
    {
        var repo = new InMemoryProgramRepository();
        var cache = new FakeCacheService();
        var clock = new FakeClock();

        var program = await repo.CreateProgramWithCoursesAsync(
            "Backend Track",
            [new CreateProgramCourseItem("C#", 15000)],
            clock.UtcNow);
        var course = program.Courses.Single();

        // Simulate previously admitted student snapshot
        var student = Student.Admit(
            Guid.NewGuid(),
            program.Id,
            "Admitted Earlier",
            "01711111111",
            [new CourseFeeInput(course.Id, course.Name, course.Fee)],
            10m,
            clock.UtcNow);

        cache.Store[ProgramCacheKeys.AllPrograms] = new List<ProgramDto> { program };

        var updateHandler = new UpdateCourseFeeHandler(
            repo,
            new UpdateCourseFeeRequestValidator(),
            cache,
            clock,
            NullLogger<UpdateCourseFeeHandler>.Instance);

        var updated = await updateHandler.HandleAsync(course.Id, new UpdateCourseFeeRequest(20000));

        updated.Fee.Should().Be(20000);
        cache.RemovedKeys.Should().Contain(ProgramCacheKeys.AllPrograms);

        // Historical student snapshot remains completely unchanged
        student.TotalFee.Should().Be(15000);
        student.TotalDiscount.Should().Be(1500);
        student.TotalPayable.Should().Be(13500);
        student.Courses.Single().FeeSnapshot.Should().Be(15000);

        // Missing course -> 404 EntityNotFoundException
        var missingAct = () => updateHandler.HandleAsync(Guid.NewGuid(), new UpdateCourseFeeRequest(20000));
        await missingAct.Should().ThrowAsync<EntityNotFoundException>();
    }
}
