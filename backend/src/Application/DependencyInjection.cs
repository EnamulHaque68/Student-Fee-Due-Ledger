using FluentValidation;
using Microsoft.Extensions.DependencyInjection;
using StudentFeeDueLedger.Application.Branches;
using StudentFeeDueLedger.Application.Payments;
using StudentFeeDueLedger.Application.Programs;
using StudentFeeDueLedger.Application.Students;

namespace StudentFeeDueLedger.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddValidatorsFromAssembly(typeof(DependencyInjection).Assembly);

        services.AddScoped<ICreateBranchHandler, CreateBranchHandler>();
        services.AddScoped<IGetBranchesHandler, GetBranchesHandler>();

        services.AddScoped<ICreateProgramHandler, CreateProgramHandler>();
        services.AddScoped<IGetProgramsHandler, GetProgramsHandler>();
        services.AddScoped<IUpdateCourseFeeHandler, UpdateCourseFeeHandler>();

        services.AddScoped<IAdmitStudentHandler, AdmitStudentHandler>();
        services.AddScoped<IGetStudentDetailsHandler, GetStudentDetailsHandler>();
        services.AddScoped<IRecordPaymentHandler, RecordPaymentHandler>();
        services.AddScoped<IReversePaymentHandler, ReversePaymentHandler>();

        return services;
    }
}
