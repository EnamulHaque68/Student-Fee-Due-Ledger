using Microsoft.EntityFrameworkCore;

namespace StudentFeeDueLedger.Infrastructure.Persistence;

/// <summary>
/// Entity Framework Core database context for Student Fee &amp; Due Ledger.
/// Business entity DbSets and configurations are added in Phases 04–06.
/// </summary>
public sealed class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options)
        : base(options)
    {
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);
    }
}
