using FluentValidation;
using Microsoft.Extensions.DependencyInjection;
using StudentFeeDueLedger.Application.Branches;

namespace StudentFeeDueLedger.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddValidatorsFromAssembly(typeof(DependencyInjection).Assembly);

        services.AddScoped<ICreateBranchHandler, CreateBranchHandler>();
        services.AddScoped<IGetBranchesHandler, GetBranchesHandler>();

        return services;
    }
}
