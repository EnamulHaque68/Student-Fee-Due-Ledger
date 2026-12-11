using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentFeeDueLedger.Domain.Entities;

namespace StudentFeeDueLedger.Infrastructure.Persistence.Configurations;

public sealed class StudentCourseConfiguration : IEntityTypeConfiguration<StudentCourse>
{
    public void Configure(EntityTypeBuilder<StudentCourse> builder)
    {
        builder.ToTable("StudentCourses", t =>
        {
            t.HasCheckConstraint(
                "CK_StudentCourses_FeeSnapshot_Positive",
                "\"FeeSnapshot\" > 0");
            t.HasCheckConstraint(
                "CK_StudentCourses_DiscountAllocated_Bounds",
                "\"DiscountAllocated\" >= 0 AND \"DiscountAllocated\" <= \"FeeSnapshot\"");
            t.HasCheckConstraint(
                "CK_StudentCourses_PayableAmount_Formula",
                "\"PayableAmount\" = \"FeeSnapshot\" - \"DiscountAllocated\"");
        });

        builder.HasKey(sc => sc.Id);

        builder.Property(sc => sc.CourseNameSnapshot)
            .HasMaxLength(150)
            .IsRequired();

        builder.Property(sc => sc.FeeSnapshot)
            .IsRequired();

        builder.Property(sc => sc.DiscountAllocated)
            .IsRequired();

        builder.Property(sc => sc.PayableAmount)
            .IsRequired();

        builder.HasOne(sc => sc.Student)
            .WithMany(s => s.Courses)
            .HasForeignKey(sc => sc.StudentId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(sc => sc.ProgramCourse)
            .WithMany()
            .HasForeignKey(sc => new { sc.ProgramId, sc.CourseId })
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(sc => new { sc.StudentId, sc.CourseId })
            .IsUnique()
            .HasDatabaseName("UX_StudentCourses_StudentId_CourseId");
    }
}
