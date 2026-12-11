using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentFeeDueLedger.Domain.Entities;

namespace StudentFeeDueLedger.Infrastructure.Persistence.Configurations;

public sealed class PaymentReversalConfiguration : IEntityTypeConfiguration<PaymentReversal>
{
    public void Configure(EntityTypeBuilder<PaymentReversal> builder)
    {
        builder.ToTable("PaymentReversals", t =>
        {
            t.HasCheckConstraint(
                "CK_PaymentReversals_Reason_NonBlank",
                "LENGTH(BTRIM(\"Reason\")) > 0");
        });

        builder.HasKey(r => r.Id);

        builder.Property(r => r.Reason)
            .HasMaxLength(500)
            .IsRequired();

        builder.Property(r => r.ReversedAt)
            .IsRequired();

        builder.HasIndex(r => r.PaymentId)
            .IsUnique()
            .HasDatabaseName("UX_PaymentReversals_PaymentId");

        builder.HasIndex(r => r.ReversedAt)
            .HasDatabaseName("IX_PaymentReversals_ReversedAt");
    }
}
