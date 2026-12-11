using Microsoft.AspNetCore.Mvc;
using StudentFeeDueLedger.Application.Programs;

namespace StudentFeeDueLedger.API.Controllers;

[ApiController]
[Route("programs")]
public sealed class ProgramsController : ControllerBase
{
    private readonly ICreateProgramHandler _createProgramHandler;
    private readonly IGetProgramsHandler _getProgramsHandler;

    public ProgramsController(
        ICreateProgramHandler createProgramHandler,
        IGetProgramsHandler getProgramsHandler)
    {
        _createProgramHandler = createProgramHandler;
        _getProgramsHandler = getProgramsHandler;
    }

    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<ProgramDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<ProgramDto>>> GetAll(CancellationToken cancellationToken)
    {
        var programs = await _getProgramsHandler.HandleAsync(cancellationToken);
        return Ok(programs);
    }

    [HttpPost]
    [ProducesResponseType(typeof(ProgramDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<ProgramDto>> Create(
        [FromBody] CreateProgramRequest request,
        CancellationToken cancellationToken)
    {
        var created = await _createProgramHandler.HandleAsync(request, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, created);
    }
}
