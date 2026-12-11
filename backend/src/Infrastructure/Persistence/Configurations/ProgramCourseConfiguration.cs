using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentFeeDueLedger.Domain.Entities;

namespace StudentFeeDueLedger.Infrastructure.Persistence.Configurations;

public sealed class ProgramCourseConfiguration : IEntityTypeConfiguration<ProgramCourse>
{
    public void Configure(EntityTypeBuilder<ProgramCourse> builder)
    {
        builder.ToTable("ProgramCourses");

        builder.HasKey(pc => new { pc.ProgramId, pc.CourseId });

        builder.HasOne(pc => pc.Program)
            .WithMany(p => p.ProgramCourses)
            .HasForeignKey(pc => pc.ProgramId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(pc => pc.Course)
            .WithMany(c => c.ProgramCourses)
            .HasForeignKey(pc => pc.CourseId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(pc => pc.CourseId)
            .HasDatabaseName("IX_ProgramCourses_CourseId");
    }
}
