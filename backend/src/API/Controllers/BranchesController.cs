using Microsoft.AspNetCore.Mvc;
using StudentFeeDueLedger.Application.Branches;

namespace StudentFeeDueLedger.API.Controllers;

[ApiController]
[Route("branches")]
public sealed class BranchesController : ControllerBase
{
    private readonly ICreateBranchHandler _createBranchHandler;
    private readonly IGetBranchesHandler _getBranchesHandler;

    public BranchesController(
        ICreateBranchHandler createBranchHandler,
        IGetBranchesHandler getBranchesHandler)
    {
        _createBranchHandler = createBranchHandler;
        _getBranchesHandler = getBranchesHandler;
    }

    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<BranchDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<BranchDto>>> GetAll(CancellationToken cancellationToken)
    {
        var branches = await _getBranchesHandler.HandleAsync(cancellationToken);
        return Ok(branches);
    }

    [HttpPost]
    [ProducesResponseType(typeof(BranchDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status422UnprocessableEntity)]
    public async Task<ActionResult<BranchDto>> Create(
        [FromBody] CreateBranchRequest request,
        CancellationToken cancellationToken)
    {
        var created = await _createBranchHandler.HandleAsync(request, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, created);
    }
}
