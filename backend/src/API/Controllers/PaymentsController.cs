using Microsoft.AspNetCore.Mvc;
using StudentFeeDueLedger.Application.Payments;

namespace StudentFeeDueLedger.API.Controllers;

[ApiController]
[Route("payments")]
public sealed class PaymentsController : ControllerBase
{
    private readonly IReversePaymentHandler _reversePaymentHandler;

    public PaymentsController(IReversePaymentHandler reversePaymentHandler)
    {
        _reversePaymentHandler = reversePaymentHandler;
    }

    [HttpPost("{paymentId:guid}/reversal")]
    [ProducesResponseType(typeof(PaymentReversalDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<PaymentReversalDto>> Reverse(
        [FromRoute] Guid paymentId,
        [FromBody] ReversePaymentRequest request,
        CancellationToken cancellationToken)
    {
        var reversal = await _reversePaymentHandler.HandleAsync(paymentId, request, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, reversal);
    }
}
