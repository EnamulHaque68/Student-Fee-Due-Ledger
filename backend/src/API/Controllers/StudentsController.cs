using Microsoft.AspNetCore.Mvc;
using StudentFeeDueLedger.Application.Payments;
using StudentFeeDueLedger.Application.Students;

namespace StudentFeeDueLedger.API.Controllers;

[ApiController]
[Route("students")]
public sealed class StudentsController : ControllerBase
{
    private readonly IAdmitStudentHandler _admitStudentHandler;
    private readonly IGetStudentsHandler _getStudentsHandler;
    private readonly IGetStudentDetailsHandler _getStudentDetailsHandler;
    private readonly IRecordPaymentHandler _recordPaymentHandler;

    public StudentsController(
        IAdmitStudentHandler admitStudentHandler,
        IGetStudentsHandler getStudentsHandler,
        IGetStudentDetailsHandler getStudentDetailsHandler,
        IRecordPaymentHandler recordPaymentHandler)
    {
        _admitStudentHandler = admitStudentHandler;
        _getStudentsHandler = getStudentsHandler;
        _getStudentDetailsHandler = getStudentDetailsHandler;
        _recordPaymentHandler = recordPaymentHandler;
    }

    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<StudentListItemDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<StudentListItemDto>>> GetAll(
        [FromQuery] string? search,
        CancellationToken cancellationToken)
    {
        var students = await _getStudentsHandler.HandleAsync(search, cancellationToken);
        return Ok(students);
    }

    [HttpPost]
    [ProducesResponseType(typeof(StudentAdmissionDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<StudentAdmissionDto>> Admit(
        [FromBody] AdmitStudentRequest request,
        CancellationToken cancellationToken)
    {
        var admitted = await _admitStudentHandler.HandleAsync(request, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, admitted);
    }

    [HttpGet("{studentId:guid}")]
    [ProducesResponseType(typeof(StudentDetailsDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<StudentDetailsDto>> GetDetails(
        [FromRoute] Guid studentId,
        CancellationToken cancellationToken)
    {
        var details = await _getStudentDetailsHandler.HandleAsync(studentId, cancellationToken);
        return Ok(details);
    }

    [HttpPost("{studentId:guid}/payments")]
    [ProducesResponseType(typeof(PaymentReceiptDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status422UnprocessableEntity)]
    public async Task<ActionResult<PaymentReceiptDto>> RecordPayment(
        [FromRoute] Guid studentId,
        [FromBody] RecordPaymentRequest request,
        [FromHeader(Name = "Idempotency-Key")] string? idempotencyKey,
        CancellationToken cancellationToken)
    {
        var receipt = await _recordPaymentHandler.HandleAsync(
            studentId,
            request,
            idempotencyKey,
            cancellationToken);
        return StatusCode(StatusCodes.Status201Created, receipt);
    }
}
