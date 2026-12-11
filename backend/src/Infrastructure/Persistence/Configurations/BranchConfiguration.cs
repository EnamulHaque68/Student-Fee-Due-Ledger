using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentFeeDueLedger.Domain.Entities;

namespace StudentFeeDueLedger.Infrastructure.Persistence.Configurations;

public sealed class BranchConfiguration : IEntityTypeConfiguration<Branch>
{
    public void Configure(EntityTypeBuilder<Branch> builder)
    {
        builder.ToTable("Branches", t =>
        {
            t.HasCheckConstraint(
                "CK_Branches_Code_Format",
                "\"Code\" ~ '^[0-9]{3}$' AND \"Code\" <> '000'");
        });

        builder.HasKey(b => b.Id);

        builder.Property(b => b.Code)
            .HasMaxLength(3)
            .IsRequired();

        builder.Property(b => b.Name)
            .HasMaxLength(120)
            .IsRequired();

        builder.Property(b => b.CreatedAt)
            .IsRequired();

        builder.HasIndex(b => b.Code)
            .IsUnique()
            .HasDatabaseName("UX_Branches_Code");

        builder.HasOne(b => b.ReceiptCounter)
            .WithOne(c => c.Branch)
            .HasForeignKey<BranchReceiptCounter>(c => c.BranchId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
