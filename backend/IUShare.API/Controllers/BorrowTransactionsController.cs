using IUShare.API.DTOs.Borrowing;
using IUShare.API.DTOs.Common;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace IUShare.API.Controllers;

[ApiController]
[Authorize]
[Route("api/borrow-transactions")]
public sealed class BorrowTransactionsController(IBorrowService borrowService) : ControllerBase
{
    /// <summary>
    /// Lists paginated borrow transaction history for the current development user.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(PagedResponse<BorrowTransactionDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<PagedResponse<BorrowTransactionDto>>> GetHistory(
        [FromQuery] BorrowTransactionFilterQuery query,
        CancellationToken cancellationToken)
    {
        var result = await borrowService.GetTransactionHistoryAsync(query, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Gets borrow transaction details (accessible only to borrower or lender).
    /// </summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(BorrowTransactionDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<BorrowTransactionDto>> GetById(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await borrowService.GetTransactionByIdAsync(id, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Records physical item handover (lender only; AwaitingHandover -> Borrowed).
    /// </summary>
    [HttpPost("{id:guid}/handover")]
    [ProducesResponseType(typeof(BorrowTransactionDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<BorrowTransactionDto>> RecordHandover(
        Guid id,
        [FromBody] RecordHandoverRequest? request,
        CancellationToken cancellationToken)
    {
        var result = await borrowService.RecordHandoverAsync(id, request, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Confirms receipt of the item (borrower only, while Borrowed).
    /// </summary>
    [HttpPost("{id:guid}/confirm-receipt")]
    [ProducesResponseType(typeof(BorrowTransactionDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<BorrowTransactionDto>> ConfirmReceipt(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await borrowService.ConfirmReceiptAsync(id, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Initiates return of the borrowed item (borrower only; Borrowed/Overdue -> ReturnRequested).
    /// </summary>
    [HttpPost("{id:guid}/request-return")]
    [ProducesResponseType(typeof(BorrowTransactionDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<BorrowTransactionDto>> RequestReturn(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await borrowService.RequestReturnAsync(id, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Confirms item return (lender only; sets Rent listing back to Active or BorrowNeed listing to Completed).
    /// </summary>
    [HttpPost("{id:guid}/confirm-return")]
    [ProducesResponseType(typeof(BorrowTransactionDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<BorrowTransactionDto>> ConfirmReturn(
        Guid id,
        [FromBody] ConfirmReturnRequest? request,
        CancellationToken cancellationToken)
    {
        var result = await borrowService.ConfirmReturnAsync(id, request, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Cancels an approved transaction before handover and restores the listing to Active.
    /// </summary>
    [HttpPost("{id:guid}/cancel")]
    [ProducesResponseType(typeof(BorrowTransactionDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<BorrowTransactionDto>> Cancel(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await borrowService.CancelTransactionAsync(id, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Transitions a borrow transaction to Overdue (lender only) or Disputed (either participant).
    /// </summary>
    [HttpPatch("{id:guid}/status")]
    [ProducesResponseType(typeof(BorrowTransactionDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<BorrowTransactionDto>> UpdateStatus(
        Guid id,
        [FromBody] UpdateBorrowTransactionStatusRequest request,
        CancellationToken cancellationToken)
    {
        var result = await borrowService.UpdateTransactionStatusAsync(id, request, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Resolves a Disputed borrow transaction to Returned or Cancelled (lender or admin only) and unlocks the listing.
    /// </summary>
    [HttpPost("{id:guid}/resolve-dispute")]
    [ProducesResponseType(typeof(BorrowTransactionDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<BorrowTransactionDto>> ResolveDispute(
        Guid id,
        [FromBody] ResolveBorrowDisputeRequest request,
        CancellationToken cancellationToken)
    {
        var result = await borrowService.ResolveDisputeAsync(id, request, cancellationToken);
        return Ok(result);
    }
}
