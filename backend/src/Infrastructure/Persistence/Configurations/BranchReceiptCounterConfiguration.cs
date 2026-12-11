using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentFeeDueLedger.Domain.Entities;

namespace StudentFeeDueLedger.Infrastructure.Persistence.Configurations;

public sealed class BranchReceiptCounterConfiguration : IEntityTypeConfiguration<BranchReceiptCounter>
{
    public void Configure(EntityTypeBuilder<BranchReceiptCounter> builder)
    {
        builder.ToTable("BranchReceiptCounters", t =>
        {
            t.HasCheckConstraint(
                "CK_BranchReceiptCounters_LastSequence_Bounds",
                "\"LastSequence\" >= 0 AND \"LastSequence\" <= 99999999");
        });

        builder.HasKey(c => c.BranchId);

        builder.Property(c => c.LastSequence)
            .IsRequired();

        builder.Property(c => c.UpdatedAt)
            .IsRequired();
    }
}
