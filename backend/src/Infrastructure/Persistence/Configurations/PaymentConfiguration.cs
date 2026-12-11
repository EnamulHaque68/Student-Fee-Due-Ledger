using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StudentFeeDueLedger.Domain.Entities;

namespace StudentFeeDueLedger.Infrastructure.Persistence.Configurations;

public sealed class PaymentConfiguration : IEntityTypeConfiguration<Payment>
{
    public void Configure(EntityTypeBuilder<Payment> builder)
    {
        builder.ToTable("Payments", t =>
        {
            t.HasCheckConstraint(
                "CK_Payments_ReceiptNumber_Format",
                "\"ReceiptNumber\" ~ '^[0-9]{10}$'");
            t.HasCheckConstraint(
                "CK_Payments_Amount_Positive",
                "\"Amount\" > 0");
            t.HasCheckConstraint(
                "CK_Payments_ReceivedAt_NotFuture",
                "\"ReceivedAt\" <= \"CreatedAt\"");
        });

        builder.HasKey(p => p.Id);

        builder.Property(p => p.ReceiptNumber)
            .HasColumnType("char(10)")
            .HasMaxLength(10)
            .IsFixedLength()
            .IsRequired();

        builder.Property(p => p.Amount)
            .IsRequired();

        builder.Property(p => p.ReceivedAt)
            .IsRequired();

        builder.Property(p => p.CreatedAt)
            .IsRequired();

        builder.HasOne(p => p.Student)
            .WithMany(s => s.Payments)
            .HasForeignKey(p => p.StudentId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(p => p.Branch)
            .WithMany()
            .HasForeignKey(p => p.BranchId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(p => p.Reversal)
            .WithOne(r => r.Payment)
            .HasForeignKey<PaymentReversal>(r => r.PaymentId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(p => p.ReceiptNumber)
            .IsUnique()
            .HasDatabaseName("UX_Payments_ReceiptNumber");

        builder.HasIndex(p => new { p.StudentId, p.ReceivedAt })
            .HasDatabaseName("IX_Payments_StudentId_ReceivedAt");

        builder.HasIndex(p => new { p.BranchId, p.ReceivedAt })
            .HasDatabaseName("IX_Payments_BranchId_ReceivedAt");
    }
}
