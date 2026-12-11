using Microsoft.AspNetCore.Mvc;
using StudentFeeDueLedger.Application.Programs;

namespace StudentFeeDueLedger.API.Controllers;

[ApiController]
[Route("courses")]
public sealed class CoursesController : ControllerBase
{
    private readonly IUpdateCourseFeeHandler _updateCourseFeeHandler;

    public CoursesController(IUpdateCourseFeeHandler updateCourseFeeHandler)
    {
        _updateCourseFeeHandler = updateCourseFeeHandler;
    }

    [HttpPatch("{courseId:guid}")]
    [ProducesResponseType(typeof(CourseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CourseDto>> UpdateFee(
        [FromRoute] Guid courseId,
        [FromBody] UpdateCourseFeeRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await _updateCourseFeeHandler.HandleAsync(courseId, request, cancellationToken);
        return Ok(updated);
    }
}
