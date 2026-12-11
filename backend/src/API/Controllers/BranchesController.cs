using Microsoft.AspNetCore.Mvc;
using StudentFeeDueLedger.Application.Branches;
using StudentFeeDueLedger.Application.Collections;

namespace StudentFeeDueLedger.API.Controllers;

[ApiController]
[Route("branches")]
public sealed class BranchesController : ControllerBase
{
    private readonly ICreateBranchHandler _createBranchHandler;
    private readonly IGetBranchesHandler _getBranchesHandler;
    private readonly IGetDailyCollectionHandler _getDailyCollectionHandler;

    public BranchesController(
        ICreateBranchHandler createBranchHandler,
        IGetBranchesHandler getBranchesHandler,
        IGetDailyCollectionHandler getDailyCollectionHandler)
    {
        _createBranchHandler = createBranchHandler;
        _getBranchesHandler = getBranchesHandler;
        _getDailyCollectionHandler = getDailyCollectionHandler;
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

    [HttpGet("{branchId:guid}/collections")]
    [ProducesResponseType(typeof(DailyCollectionReportDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<DailyCollectionReportDto>> GetDailyCollections(
        [FromRoute] Guid branchId,
        [FromQuery] string? date,
        CancellationToken cancellationToken)
    {
        var report = await _getDailyCollectionHandler.HandleAsync(branchId, date, cancellationToken);
        return Ok(report);
    }
}
