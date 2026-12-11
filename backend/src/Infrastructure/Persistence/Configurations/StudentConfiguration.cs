using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentFeeDueLedger.Domain.Entities;

namespace StudentFeeDueLedger.Infrastructure.Persistence.Configurations;

public sealed class StudentConfiguration : IEntityTypeConfiguration<Student>
{
    public void Configure(EntityTypeBuilder<Student> builder)
    {
        builder.ToTable("Students", t =>
        {
            t.HasCheckConstraint(
                "CK_Students_DiscountPercent_Range",
                "\"DiscountPercent\" >= 0 AND \"DiscountPercent\" <= 100");
            t.HasCheckConstraint(
                "CK_Students_TotalFee_Positive",
                "\"TotalFee\" > 0");
            t.HasCheckConstraint(
                "CK_Students_TotalDiscount_Bounds",
                "\"TotalDiscount\" >= 0 AND \"TotalDiscount\" <= \"TotalFee\"");
            t.HasCheckConstraint(
                "CK_Students_TotalPayable_Formula",
                "\"TotalPayable\" = \"TotalFee\" - \"TotalDiscount\"");
        });

        builder.HasKey(s => s.Id);

        builder.Property(s => s.Name)
            .HasMaxLength(150)
            .IsRequired();

        builder.Property(s => s.Mobile)
            .HasMaxLength(30)
            .IsRequired();

        builder.Property(s => s.DiscountPercent)
            .HasPrecision(5, 2)
            .IsRequired();

        builder.Property(s => s.TotalFee)
            .IsRequired();

        builder.Property(s => s.TotalDiscount)
            .IsRequired();

        builder.Property(s => s.TotalPayable)
            .IsRequired();

        builder.Property(s => s.AdmittedAt)
            .IsRequired();

        builder.HasOne(s => s.AdmissionBranch)
            .WithMany()
            .HasForeignKey(s => s.AdmissionBranchId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(s => s.Program)
            .WithMany()
            .HasForeignKey(s => s.ProgramId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(s => new { s.AdmissionBranchId, s.ProgramId })
            .HasDatabaseName("IX_Students_AdmissionBranchId_ProgramId");

        builder.HasIndex(s => s.AdmittedAt)
            .IsDescending()
            .HasDatabaseName("IX_Students_AdmittedAt");

        builder.HasIndex(s => s.Mobile)
            .HasDatabaseName("IX_Students_Mobile");

        builder.Navigation(s => s.Courses)
            .UsePropertyAccessMode(PropertyAccessMode.Field);

        builder.Navigation(s => s.Payments)
            .UsePropertyAccessMode(PropertyAccessMode.Field);
    }
}
