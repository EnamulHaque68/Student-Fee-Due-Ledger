using FluentAssertions;
using FluentValidation;
using Microsoft.Extensions.Logging.Abstractions;
using StudentFeeDueLedger.Application.Common.Interfaces;
using StudentFeeDueLedger.Application.Students;
using StudentFeeDueLedger.Domain.Entities;
using StudentFeeDueLedger.Domain.Exceptions;
using StudentFeeDueLedger.Domain.Services;

namespace StudentFeeDueLedger.UnitTests.Students;

public sealed class AdmitStudentHandlerTests
{
    private sealed class FakeClock : IDateTimeProvider
    {
        public DateTimeOffset UtcNow { get; set; } = new(2026, 12, 11, 4, 0, 0, TimeSpan.Zero);
        public DateOnly TodayDhakaDate => new(2026, 12, 11);
    }

    private sealed class FakeAdmissionRepository : IStudentAdmissionRepository
    {
        public Dictionary<Guid, string> Branches { get; } = new();
        public Dictionary<Guid, string> Programs { get; } = new();
        public Dictionary<Guid, List<CourseFeeInput>> ProgramCourses { get; } = new();
        public List<Student> SavedStudents { get; } = [];

        public Task<StudentAdmissionDto> AdmitStudentAsync(
            AdmitStudentRequest request,
            DateTimeOffset admittedAt,
            CancellationToken cancellationToken = default)
        {
            if (!Branches.TryGetValue(request.BranchId, out var branchName))
            {
                throw new EntityNotFoundException("Branch", request.BranchId);
            }

            if (!Programs.TryGetValue(request.ProgramId, out var programName))
            {
                throw new EntityNotFoundException("Program", request.ProgramId);
            }

            var available = ProgramCourses.GetValueOrDefault(request.ProgramId) ?? [];
            var selected = available.Where(c => request.CourseIds.Contains(c.CourseId)).ToList();
            if (selected.Count != request.CourseIds.Count)
            {
                throw new ValidationDomainException(
                    "Selected courses do not belong to the program.",
                    "INVALID_COURSE_PROGRAM_COMBINATION");
            }

            var student = Student.Admit(
                request.BranchId,
                request.ProgramId,
                request.Name,
                request.Mobile,
                selected,
                request.DiscountPercent,
                admittedAt);

            SavedStudents.Add(student);

            return Task.FromResult(new StudentAdmissionDto(
                student.Id,
                request.BranchId,
                branchName,
                request.ProgramId,
                programName,
                student.Name,
                student.Mobile,
                student.DiscountPercent,
                student.TotalFee,
                student.TotalDiscount,
                student.TotalPayable,
                0,
                student.TotalPayable,
                student.AdmittedAt,
                student.Courses.Select(c => new AdmittedCourseDto(
                    c.CourseId, c.CourseNameSnapshot, c.FeeSnapshot, c.DiscountAllocated, c.PayableAmount)).ToList()));
        }
    }

    [Fact]
    public async Task AdmitStudentHandler_ZeroAndHundredPercentDiscount_WorksCorrectly()
    {
        var repo = new FakeAdmissionRepository();
        var branchId = Guid.NewGuid();
        var programId = Guid.NewGuid();
        var course1 = new CourseFeeInput(Guid.NewGuid(), "Frontend", 12000);
        var course2 = new CourseFeeInput(Guid.NewGuid(), "Backend", 15000);

        repo.Branches[branchId] = "Dhaka Main";
        repo.Programs[programId] = "Web Dev";
        repo.ProgramCourses[programId] = [course1, course2];

        var handler = new AdmitStudentHandler(
            repo,
            new AdmitStudentRequestValidator(),
            new FakeClock(),
            NullLogger<AdmitStudentHandler>.Instance);

        var zeroDiscount = await handler.HandleAsync(new AdmitStudentRequest(
            branchId, "Amina", "01710000001", programId, [course1.CourseId, course2.CourseId], 0m));

        zeroDiscount.TotalFee.Should().Be(27000);
        zeroDiscount.TotalDiscount.Should().Be(0);
        zeroDiscount.TotalPayable.Should().Be(27000);
        zeroDiscount.Due.Should().Be(27000);

        var fullDiscount = await handler.HandleAsync(new AdmitStudentRequest(
            branchId, "Rahim", "01710000002", programId, [course1.CourseId, course2.CourseId], 100m));

        fullDiscount.TotalFee.Should().Be(27000);
        fullDiscount.TotalDiscount.Should().Be(27000);
        fullDiscount.TotalPayable.Should().Be(0);
        fullDiscount.Due.Should().Be(0);
        fullDiscount.Courses.Sum(c => c.Discount).Should().Be(27000);
        fullDiscount.Courses.Sum(c => c.Payable).Should().Be(0);
    }

    [Theory]
    [InlineData(-0.01)]
    [InlineData(100.01)]
    [InlineData(15.125)]
    public async Task AdmitStudentHandler_InvalidDiscountOrExcessPrecision_ThrowsValidationException(decimal discount)
    {
        var repo = new FakeAdmissionRepository();
        var handler = new AdmitStudentHandler(
            repo,
            new AdmitStudentRequestValidator(),
            new FakeClock(),
            NullLogger<AdmitStudentHandler>.Instance);

        var act = () => handler.HandleAsync(new AdmitStudentRequest(
            Guid.NewGuid(), "Test", "01711111111", Guid.NewGuid(), [Guid.NewGuid()], discount));

        await act.Should().ThrowAsync<ValidationException>();
        repo.SavedStudents.Should().BeEmpty();
    }

    [Fact]
    public async Task AdmitStudentHandler_DuplicateCourseSelection_ThrowsValidationException()
    {
        var repo = new FakeAdmissionRepository();
        var dupCourseId = Guid.NewGuid();
        var handler = new AdmitStudentHandler(
            repo,
            new AdmitStudentRequestValidator(),
            new FakeClock(),
            NullLogger<AdmitStudentHandler>.Instance);

        var act = () => handler.HandleAsync(new AdmitStudentRequest(
            Guid.NewGuid(), "Test", "01711111111", Guid.NewGuid(), [dupCourseId, dupCourseId], 10m));

        await act.Should().ThrowAsync<ValidationException>();
    }
}
