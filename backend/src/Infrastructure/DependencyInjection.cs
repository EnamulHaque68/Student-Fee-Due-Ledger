using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using StackExchange.Redis;
using StudentFeeDueLedger.Application.Branches;
using StudentFeeDueLedger.Application.Collections;
using StudentFeeDueLedger.Application.Common.Interfaces;
using StudentFeeDueLedger.Application.Payments;
using StudentFeeDueLedger.Application.Programs;
using StudentFeeDueLedger.Application.Students;
using StudentFeeDueLedger.Infrastructure.Caching;
using StudentFeeDueLedger.Infrastructure.Configuration;
using StudentFeeDueLedger.Infrastructure.HealthChecks;
using StudentFeeDueLedger.Infrastructure.Persistence;
using StudentFeeDueLedger.Infrastructure.Persistence.Repositories;
using StudentFeeDueLedger.Infrastructure.Time;

namespace StudentFeeDueLedger.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var rawPostgresConnectionString = configuration.GetConnectionString("PostgreSQL");
        if (string.IsNullOrWhiteSpace(rawPostgresConnectionString))
        {
            throw new InvalidOperationException(
                "ConnectionStrings:PostgreSQL must be configured via environment variable or appsettings.");
        }

        var postgresConnectionString = CloudConnectionStringParser.NormalizePostgresConnectionString(rawPostgresConnectionString);

        services.AddDbContext<AppDbContext>(options =>
            options.UseNpgsql(postgresConnectionString, npgsql =>
                npgsql.MigrationsAssembly(typeof(AppDbContext).Assembly.FullName)));

        var redisConnectionString = configuration.GetConnectionString("Redis") ?? "localhost:6379,abortConnect=false";
        var redisOptions = CloudConnectionStringParser.ParseRedisConfiguration(redisConnectionString);

        services.AddSingleton<IConnectionMultiplexer>(_ => ConnectionMultiplexer.Connect(redisOptions));
        services.AddSingleton<ICacheService, RedisCacheService>();
        services.AddSingleton<IDateTimeProvider, BangladeshDateTimeProvider>();
        services.AddScoped<IBranchRepository, BranchRepository>();
        services.AddScoped<IProgramRepository, ProgramRepository>();
        services.AddScoped<IStudentAdmissionRepository, StudentAdmissionRepository>();
        services.AddScoped<IStudentListRepository, StudentListRepository>();
        services.AddScoped<IStudentDetailsRepository, StudentDetailsRepository>();
        services.AddScoped<IPaymentRepository, PaymentRepository>();
        services.AddScoped<IReversalRepository, ReversalRepository>();
        services.AddScoped<ICollectionRepository, CollectionRepository>();

        services.AddHealthChecks()
            .AddCheck<PostgreSqlHealthCheck>("postgresql", failureStatus: HealthStatus.Unhealthy, tags: new[] { "ready", "db" })
            .AddCheck<RedisHealthCheck>("redis", failureStatus: HealthStatus.Unhealthy, tags: new[] { "ready", "cache" });

        return services;
    }
}
