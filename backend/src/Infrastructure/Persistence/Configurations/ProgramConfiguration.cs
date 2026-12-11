using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentFeeDueLedger.Domain.Entities;

namespace StudentFeeDueLedger.Infrastructure.Persistence.Configurations;

public sealed class ProgramConfiguration : IEntityTypeConfiguration<Program>
{
    public void Configure(EntityTypeBuilder<Program> builder)
    {
        builder.ToTable("Programs");

        builder.HasKey(p => p.Id);

        builder.Property(p => p.Name)
            .HasMaxLength(150)
            .IsRequired();

        builder.Property(p => p.CreatedAt)
            .IsRequired();

        builder.Navigation(p => p.ProgramCourses)
            .UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}
