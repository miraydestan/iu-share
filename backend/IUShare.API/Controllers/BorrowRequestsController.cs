using IUShare.API.DTOs.Borrowing;
using IUShare.API.DTOs.Common;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace IUShare.API.Controllers;

[ApiController]
[Authorize]
[Route("api/borrow-requests")]
public sealed class BorrowRequestsController(IBorrowService borrowService) : ControllerBase
{
    /// <summary>
    /// Creates a rental request (on a Rent listing) or lending offer (on a BorrowNeed listing).
    /// </summary>
    [HttpPost]
    [ProducesResponseType(typeof(BorrowRequestDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<BorrowRequestDto>> Create(
        [FromBody] CreateBorrowRequestRequest request,
        CancellationToken cancellationToken)
    {
        var created = await borrowService.CreateRequestAsync(request, cancellationToken);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    /// <summary>
    /// Gets borrow request details (accessible only to borrower or lender).
    /// </summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(BorrowRequestDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<BorrowRequestDto>> GetById(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await borrowService.GetRequestByIdAsync(id, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Lists borrow requests for a specific listing (listing owner only).
    /// </summary>
    [HttpGet("listing/{listingId:guid}")]
    [ProducesResponseType(typeof(PagedResponse<BorrowRequestDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PagedResponse<BorrowRequestDto>>> GetForListing(
        Guid listingId,
        [FromQuery] BorrowRequestFilterQuery query,
        CancellationToken cancellationToken)
    {
        var result = await borrowService.GetRequestsForListingAsync(listingId, query, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Lists borrow requests where the current development user is the borrower.
    /// </summary>
    [HttpGet("as-borrower")]
    [ProducesResponseType(typeof(PagedResponse<BorrowRequestDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<PagedResponse<BorrowRequestDto>>> GetAsBorrower(
        [FromQuery] BorrowRequestFilterQuery query,
        CancellationToken cancellationToken)
    {
        var result = await borrowService.GetRequestsAsBorrowerAsync(query, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Lists borrow requests where the current development user is the lender.
    /// </summary>
    [HttpGet("as-lender")]
    [ProducesResponseType(typeof(PagedResponse<BorrowRequestDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<PagedResponse<BorrowRequestDto>>> GetAsLender(
        [FromQuery] BorrowRequestFilterQuery query,
        CancellationToken cancellationToken)
    {
        var result = await borrowService.GetRequestsAsLenderAsync(query, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Approves a pending borrow request, creates the 1:1 BorrowTransaction, reserves the listing,
    /// and atomically rejects all competing pending requests for the same listing.
    /// </summary>
    [HttpPost("{id:guid}/approve")]
    [ProducesResponseType(typeof(BorrowApprovalResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<BorrowApprovalResultDto>> Approve(
        Guid id,
        [FromBody] ApproveBorrowRequestRequest? request,
        CancellationToken cancellationToken)
    {
        var result = await borrowService.ApproveRequestAsync(id, request, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Rejects a pending borrow request (counterparty / listing owner only).
    /// </summary>
    [HttpPost("{id:guid}/reject")]
    [ProducesResponseType(typeof(BorrowRequestDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<BorrowRequestDto>> Reject(
        Guid id,
        [FromBody] RejectBorrowRequestRequest? request,
        CancellationToken cancellationToken)
    {
        var result = await borrowService.RejectRequestAsync(id, request, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Cancels a pending borrow request (initiator only).
    /// </summary>
    [HttpPost("{id:guid}/cancel")]
    [ProducesResponseType(typeof(BorrowRequestDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<BorrowRequestDto>> Cancel(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await borrowService.CancelRequestAsync(id, cancellationToken);
        return Ok(result);
    }
}
