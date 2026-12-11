using FluentValidation;
using Microsoft.Extensions.Logging;
using StudentFeeDueLedger.Application.Common.Interfaces;

namespace StudentFeeDueLedger.Application.Students;

public interface IAdmitStudentHandler
{
    Task<StudentAdmissionDto> HandleAsync(AdmitStudentRequest request, CancellationToken cancellationToken = default);
}

public sealed class AdmitStudentHandler : IAdmitStudentHandler
{
    private readonly IStudentAdmissionRepository _studentAdmissionRepository;
    private readonly IValidator<AdmitStudentRequest> _validator;
    private readonly IDateTimeProvider _dateTimeProvider;
    private readonly ILogger<AdmitStudentHandler> _logger;

    public AdmitStudentHandler(
        IStudentAdmissionRepository studentAdmissionRepository,
        IValidator<AdmitStudentRequest> validator,
        IDateTimeProvider dateTimeProvider,
        ILogger<AdmitStudentHandler> logger)
    {
        _studentAdmissionRepository = studentAdmissionRepository;
        _validator = validator;
        _dateTimeProvider = dateTimeProvider;
        _logger = logger;
    }

    public async Task<StudentAdmissionDto> HandleAsync(
        AdmitStudentRequest request,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(request);

        var validationResult = await _validator.ValidateAsync(request, cancellationToken);
        if (!validationResult.IsValid)
        {
            throw new ValidationException(validationResult.Errors);
        }

        var normalizedRequest = request with
        {
            Name = request.Name.Trim(),
            Mobile = request.Mobile.Trim()
        };

        var admitted = await _studentAdmissionRepository.AdmitStudentAsync(
            normalizedRequest,
            _dateTimeProvider.UtcNow,
            cancellationToken);

        _logger.LogInformation(
            "Admitted student {StudentId} into program {ProgramId} at branch {BranchId} (TotalFee={TotalFee}, Discount={TotalDiscount}, Payable={TotalPayable}).",
            admitted.Id, admitted.ProgramId, admitted.BranchId,
            admitted.TotalFee, admitted.TotalDiscount, admitted.TotalPayable);

        return admitted;
    }
}
