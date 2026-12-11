using Microsoft.AspNetCore.Mvc;
using StudentFeeDueLedger.Application.Students;

namespace StudentFeeDueLedger.API.Controllers;

[ApiController]
[Route("students")]
public sealed class StudentsController : ControllerBase
{
    private readonly IAdmitStudentHandler _admitStudentHandler;

    public StudentsController(IAdmitStudentHandler admitStudentHandler)
    {
        _admitStudentHandler = admitStudentHandler;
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
}
