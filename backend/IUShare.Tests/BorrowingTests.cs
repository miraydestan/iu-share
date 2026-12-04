using System.Net;
using System.Net.Http.Json;
using IUShare.API.DTOs.Borrowing;
using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Listings;
using IUShare.API.DTOs.Notifications;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class BorrowingTests(PostgresTestFixture fixture)
{
    [Fact]
    public async Task SaleListing_CannotReceiveBorrowRequests()
    {
        var seller = await fixture.SeedUserAsync("Sale Seller");
        var buyer = await fixture.SeedUserAsync("Sale Buyer");
        using var sellerClient = fixture.CreateClient(seller.Id);
        using var buyerClient = fixture.CreateClient(buyer.Id);

        var saleResp = await sellerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Mouse", "Wireless mouse", ListingCategory.Electronics, ListingType.Sale,
            ListingCondition.New, 300m, "TRY", false, null, null, null, "Avcılar"));
        var saleListing = (await saleResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var reqResp = await buyerClient.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            saleListing.Id, null, null, 2, "2 gün", "Can I borrow this?"));
        Assert.Equal(HttpStatusCode.BadRequest, reqResp.StatusCode);
    }

    [Fact]
    public async Task ApproveRentRequest_RejectsCompetingRequestsCreatesNotificationsAndTracksFullLifecycle()
    {
        var owner = await fixture.SeedUserAsync("Rent Owner");
        var borrowerA = await fixture.SeedUserAsync("Borrower A");
        var borrowerB = await fixture.SeedUserAsync("Borrower B");

        using var ownerClient = fixture.CreateClient(owner.Id);
        using var clientA = fixture.CreateClient(borrowerA.Id);
        using var clientB = fixture.CreateClient(borrowerB.Id);

        var rentResp = await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Graphic Tablet", "Wacom One", ListingCategory.Electronics, ListingType.Rent,
            ListingCondition.New, 80m, "TRY", false, RentalPeriod.Daily, "Günlük", 1, "Avcılar"));
        var rentListing = (await rentResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var start = DateTime.UtcNow.AddDays(1);
        var end = start.AddDays(2);

        var reqAResp = await clientA.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            rentListing.Id, start, end, 2, "2 gün", "Need for project"));
        Assert.Equal(HttpStatusCode.Created, reqAResp.StatusCode);
        var reqA = (await reqAResp.Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;

        // Duplicate pending request by same borrower -> 409
        var dupResp = await clientA.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            rentListing.Id, start, end, 2, "2 gün", "Duplicate"));
        Assert.Equal(HttpStatusCode.Conflict, dupResp.StatusCode);

        var reqBResp = await clientB.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            rentListing.Id, start, end, 2, "2 gün", "I also need it"));
        Assert.Equal(HttpStatusCode.Created, reqBResp.StatusCode);
        var reqB = (await reqBResp.Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;

        // Initiator cannot approve own request -> 403
        var selfApprove = await clientA.PostAsJsonAsync($"/api/borrow-requests/{reqA.Id}/approve", new ApproveBorrowRequestRequest(null, null, null, null, null));
        Assert.Equal(HttpStatusCode.Forbidden, selfApprove.StatusCode);

        // Owner approves reqA -> creates transaction, reserves listing, rejects reqB & notifies borrowerB
        var approveResp = await ownerClient.PostAsJsonAsync(
            $"/api/borrow-requests/{reqA.Id}/approve",
            new ApproveBorrowRequestRequest("Approved for Friday", 80m, "Avcılar Kampüsü", end, "Bring student ID"));
        Assert.Equal(HttpStatusCode.OK, approveResp.StatusCode);
        var approval = (await approveResp.Content.ReadFromJsonAsync<BorrowApprovalResultDto>(PostgresTestFixture.JsonOptions))!;

        Assert.Equal(BorrowRequestStatus.Approved, approval.Request.Status);
        Assert.Equal(BorrowTransactionStatus.AwaitingHandover, approval.Transaction.Status);
        Assert.Equal(rentListing.Id, approval.Transaction.ListingId);
        Assert.Equal(1, approval.RejectedCompetingRequestsCount);

        // Verify reqB was automatically rejected with system ResponseNote
        var reqBAfter = await clientB.GetFromJsonAsync<BorrowRequestDto>($"/api/borrow-requests/{reqB.Id}", PostgresTestFixture.JsonOptions);
        Assert.Equal(BorrowRequestStatus.Rejected, reqBAfter!.Status);
        Assert.False(string.IsNullOrWhiteSpace(reqBAfter.ResponseNote));

        // Verify Borrower B received BorrowRequestRejected notification
        var notifsB = await clientB.GetFromJsonAsync<PagedResponse<NotificationDto>>("/api/notifications", PostgresTestFixture.JsonOptions);
        Assert.Contains(notifsB!.Items, n => n.Type == NotificationType.BorrowRequestRejected && n.ReferenceId == reqB.Id);

        // Cannot confirm return before handover -> 409
        var prematureReturn = await ownerClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approval.Transaction.Id}/confirm-return",
            new ConfirmReturnRequest(null));
        Assert.Equal(HttpStatusCode.Conflict, prematureReturn.StatusCode);

        // Handover -> Borrowed
        var handoverResp = await ownerClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approval.Transaction.Id}/handover",
            new RecordHandoverRequest("Avcılar Kütüphane", null, "Delivered with pen"));
        Assert.Equal(HttpStatusCode.OK, handoverResp.StatusCode);
        var handedOver = (await handoverResp.Content.ReadFromJsonAsync<BorrowTransactionDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(BorrowTransactionStatus.Borrowed, handedOver.Status);

        // Cannot cancel after handover -> 409
        var cancelAfterHandover = await clientA.PostAsync($"/api/borrow-transactions/{approval.Transaction.Id}/cancel", null);
        Assert.Equal(HttpStatusCode.Conflict, cancelAfterHandover.StatusCode);

        // Borrower requests return -> ReturnRequested
        var reqReturnResp = await clientA.PostAsync($"/api/borrow-transactions/{approval.Transaction.Id}/request-return", null);
        Assert.Equal(HttpStatusCode.OK, reqReturnResp.StatusCode);

        // Lender confirms return -> Returned AND Rent listing returns to Active
        var confirmReturnResp = await ownerClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approval.Transaction.Id}/confirm-return",
            new ConfirmReturnRequest("Returned in great condition"));
        Assert.Equal(HttpStatusCode.OK, confirmReturnResp.StatusCode);
        var returned = (await confirmReturnResp.Content.ReadFromJsonAsync<BorrowTransactionDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(BorrowTransactionStatus.Returned, returned.Status);
        Assert.NotNull(returned.ReturnedAtUtc);

        var listingAfterReturn = await ownerClient.GetFromJsonAsync<ListingDetailDto>($"/api/listings/{rentListing.Id}", PostgresTestFixture.JsonOptions);
        Assert.Equal(ListingStatus.Active, listingAfterReturn!.Status);
    }

    [Fact]
    public async Task BorrowNeedWorkflow_MarksListingCompletedUponReturn()
    {
        var needyStudent = await fixture.SeedUserAsync("Needy Student");
        var helperStudent = await fixture.SeedUserAsync("Helper Student");
        using var needyClient = fixture.CreateClient(needyStudent.Id);
        using var helperClient = fixture.CreateClient(helperStudent.Id);

        var needResp = await needyClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Calculator Needed", "Need for midterm", ListingCategory.StationeryAndArt, ListingType.BorrowNeed,
            null, null, "TRY", true, null, "2 gün", 2, "Beyazıt"));
        var needListing = (await needResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        // Helper offers to lend -> BorrowerId = needyStudent, LenderId = helperStudent
        var offerResp = await helperClient.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            needListing.Id, null, null, 2, "2 gün", "I can lend mine"));
        Assert.Equal(HttpStatusCode.Created, offerResp.StatusCode);
        var offer = (await offerResp.Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(needyStudent.Id, offer.Borrower.Id);
        Assert.Equal(helperStudent.Id, offer.Lender.Id);
        Assert.Equal(helperStudent.Id, offer.InitiatedByUserId);

        // Needy student (listing owner) approves
        var approveResp = await needyClient.PostAsJsonAsync(
            $"/api/borrow-requests/{offer.Id}/approve",
            new ApproveBorrowRequestRequest("Thanks!", null, "Beyazıt", null, null));
        Assert.Equal(HttpStatusCode.OK, approveResp.StatusCode);
        var approved = (await approveResp.Content.ReadFromJsonAsync<BorrowApprovalResultDto>(PostgresTestFixture.JsonOptions))!;

        // Helper (lender) records handover & confirms return
        var handoverResp = await helperClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approved.Transaction.Id}/handover",
            new RecordHandoverRequest(null, null, null));
        Assert.Equal(HttpStatusCode.OK, handoverResp.StatusCode);

        var returnResp = await helperClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approved.Transaction.Id}/confirm-return",
            new ConfirmReturnRequest("All good"));
        Assert.Equal(HttpStatusCode.OK, returnResp.StatusCode);

        var finalListing = await needyClient.GetFromJsonAsync<ListingDetailDto>($"/api/listings/{needListing.Id}", PostgresTestFixture.JsonOptions);
        Assert.Equal(ListingStatus.Completed, finalListing!.Status);
    }

    [Fact]
    public async Task ConcurrentApprovalsAndPartialUniqueIndex_PreventMultipleActiveTransactions()
    {
        var owner = await fixture.SeedUserAsync("Concurrent Owner");
        var borrower1 = await fixture.SeedUserAsync("Concurrent Borrower 1");
        var borrower2 = await fixture.SeedUserAsync("Concurrent Borrower 2");

        using var ownerClient1 = fixture.CreateClient(owner.Id);
        using var ownerClient2 = fixture.CreateClient(owner.Id);
        using var b1Client = fixture.CreateClient(borrower1.Id);
        using var b2Client = fixture.CreateClient(borrower2.Id);

        var rentResp = await ownerClient1.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Camping Tent", "2-person tent", ListingCategory.SportsAndOutdoor, ListingType.Rent,
            ListingCondition.Used, 200m, "TRY", false, RentalPeriod.Weekly, "1 hafta", 7, "Beyazıt"));
        var listing = (await rentResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var r1 = (await (await b1Client.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing.Id, null, null, 7, "1 hafta", "Req 1"))).Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;
        var r2 = (await (await b2Client.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing.Id, null, null, 7, "1 hafta", "Req 2"))).Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;

        // Race two concurrent approval HTTP calls on the same listing
        var task1 = ownerClient1.PostAsJsonAsync($"/api/borrow-requests/{r1.Id}/approve", new ApproveBorrowRequestRequest(null, null, null, null, null));
        var task2 = ownerClient2.PostAsJsonAsync($"/api/borrow-requests/{r2.Id}/approve", new ApproveBorrowRequestRequest(null, null, null, null, null));

        var responses = await Task.WhenAll(task1, task2);
        var statuses = responses.Select(r => r.StatusCode).ToArray();

        Assert.Single(statuses, s => s == HttpStatusCode.OK);
        Assert.Single(statuses, s => s == HttpStatusCode.Conflict);

        // Verify PostgreSQL enforces at most one active transaction even on direct DbContext insert
        var activeCount = await fixture.ExecuteDbAsync(db =>
            db.BorrowTransactions.CountAsync(
                bt => bt.ListingId == listing.Id &&
                      bt.Status != BorrowTransactionStatus.Returned &&
                      bt.Status != BorrowTransactionStatus.Cancelled));
        Assert.Equal(1, activeCount);

        await Assert.ThrowsAsync<DbUpdateException>(() => fixture.ExecuteDbAsync(async db =>
        {
            var rogueRequest = new BorrowRequest
            {
                ListingId = listing.Id,
                BorrowerId = borrower1.Id,
                LenderId = owner.Id,
                InitiatedByUserId = borrower1.Id,
                Status = BorrowRequestStatus.Approved
            };
            db.BorrowRequests.Add(rogueRequest);
            db.BorrowTransactions.Add(new BorrowTransaction
            {
                BorrowRequestId = rogueRequest.Id,
                ListingId = listing.Id,
                Status = BorrowTransactionStatus.AwaitingHandover
            });
            await db.SaveChangesAsync();
        }));
    }

    [Fact]
    public async Task DisputedTransaction_CanBeResolvedToReturnedOrCancelledAndUnlocksListing()
    {
        var owner = await fixture.SeedUserAsync("Dispute Owner");
        var borrower = await fixture.SeedUserAsync("Dispute Borrower");
        using var ownerClient = fixture.CreateClient(owner.Id);
        using var borrowerClient = fixture.CreateClient(borrower.Id);

        var rentResp = await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Projector", "HD portable projector", ListingCategory.Electronics, ListingType.Rent,
            ListingCondition.Used, 120m, "TRY", false, RentalPeriod.Daily, "1 gün", 1, "Beyazıt"));
        var listing = (await rentResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        // Cycle 1: Disputed -> Resolved as Returned -> Listing returns to Active
        var req1 = (await (await borrowerClient.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing.Id, null, null, 2, "2 gün", "Need for presentation"))).Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;
        var approval1 = (await (await ownerClient.PostAsJsonAsync(
            $"/api/borrow-requests/{req1.Id}/approve",
            new ApproveBorrowRequestRequest(null, 120m, "Beyazıt", null, null))).Content.ReadFromJsonAsync<BorrowApprovalResultDto>(PostgresTestFixture.JsonOptions))!;

        Assert.Equal(HttpStatusCode.OK, (await ownerClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approval1.Transaction.Id}/handover",
            new RecordHandoverRequest(null, null, null))).StatusCode);

        // Cannot resolve-dispute before transaction is Disputed -> 409
        var prematureResolve = await ownerClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approval1.Transaction.Id}/resolve-dispute",
            new ResolveBorrowDisputeRequest(BorrowTransactionStatus.Returned, "Not disputed yet"));
        Assert.Equal(HttpStatusCode.Conflict, prematureResolve.StatusCode);

        // Borrower marks transaction as Disputed -> 200 and notifies lender
        var disputeResp1 = await borrowerClient.PatchAsJsonAsync(
            $"/api/borrow-transactions/{approval1.Transaction.Id}/status",
            new UpdateBorrowTransactionStatusRequest(BorrowTransactionStatus.Disputed, "Cable was missing"));
        Assert.Equal(HttpStatusCode.OK, disputeResp1.StatusCode);

        var ownerNotifs = await ownerClient.GetFromJsonAsync<PagedResponse<NotificationDto>>("/api/notifications", PostgresTestFixture.JsonOptions);
        Assert.Contains(ownerNotifs!.Items, n => n.ReferenceId == approval1.Transaction.Id && n.Title == "Anlaşmazlık bildirildi");

        // Borrower cannot unilaterally resolve dispute -> 403
        var borrowerResolve = await borrowerClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approval1.Transaction.Id}/resolve-dispute",
            new ResolveBorrowDisputeRequest(BorrowTransactionStatus.Returned, "I say it's returned"));
        Assert.Equal(HttpStatusCode.Forbidden, borrowerResolve.StatusCode);

        // Invalid resolution status (e.g., Borrowed) -> 400
        var invalidResolve = await ownerClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approval1.Transaction.Id}/resolve-dispute",
            new ResolveBorrowDisputeRequest(BorrowTransactionStatus.Borrowed, "Invalid target"));
        Assert.Equal(HttpStatusCode.BadRequest, invalidResolve.StatusCode);

        // Lender resolves dispute as Returned -> 200, listing returns to Active
        var resolvedReturnedResp = await ownerClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approval1.Transaction.Id}/resolve-dispute",
            new ResolveBorrowDisputeRequest(BorrowTransactionStatus.Returned, "Item and cable returned"));
        Assert.Equal(HttpStatusCode.OK, resolvedReturnedResp.StatusCode);
        var resolvedReturned = (await resolvedReturnedResp.Content.ReadFromJsonAsync<BorrowTransactionDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(BorrowTransactionStatus.Returned, resolvedReturned.Status);
        Assert.NotNull(resolvedReturned.ReturnedAtUtc);

        var listingAfterReturned = await ownerClient.GetFromJsonAsync<ListingDetailDto>($"/api/listings/{listing.Id}", PostgresTestFixture.JsonOptions);
        Assert.Equal(ListingStatus.Active, listingAfterReturned!.Status);

        // Cycle 2: Listing is unlocked — create a second rental, dispute it, resolve as Cancelled -> Listing unlocked & deletable
        var req2 = (await (await borrowerClient.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing.Id, null, null, 1, "1 gün", "Second rental"))).Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;
        var approval2 = (await (await ownerClient.PostAsJsonAsync(
            $"/api/borrow-requests/{req2.Id}/approve",
            new ApproveBorrowRequestRequest(null, 120m, "Beyazıt", null, null))).Content.ReadFromJsonAsync<BorrowApprovalResultDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(HttpStatusCode.OK, (await ownerClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approval2.Transaction.Id}/handover",
            new RecordHandoverRequest(null, null, null))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await ownerClient.PatchAsJsonAsync(
            $"/api/borrow-transactions/{approval2.Transaction.Id}/status",
            new UpdateBorrowTransactionStatusRequest(BorrowTransactionStatus.Disputed, "Damaged during rental"))).StatusCode);

        var resolvedCancelResp = await ownerClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approval2.Transaction.Id}/resolve-dispute",
            new ResolveBorrowDisputeRequest(BorrowTransactionStatus.Cancelled, "Settled offline"));
        Assert.Equal(HttpStatusCode.OK, resolvedCancelResp.StatusCode);
        var resolvedCancelled = (await resolvedCancelResp.Content.ReadFromJsonAsync<BorrowTransactionDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(BorrowTransactionStatus.Cancelled, resolvedCancelled.Status);

        var listingAfterCancelled = await ownerClient.GetFromJsonAsync<ListingDetailDto>($"/api/listings/{listing.Id}", PostgresTestFixture.JsonOptions);
        Assert.Equal(ListingStatus.Active, listingAfterCancelled!.Status);

        // Listing can now be soft-deleted without permanent deadlock
        Assert.Equal(HttpStatusCode.NoContent, (await ownerClient.DeleteAsync($"/api/listings/{listing.Id}")).StatusCode);
    }

    [Fact]
    public async Task ConcurrentCreateAndApprove_LeavesZeroStrayPendingRequests()
    {
        var owner = await fixture.SeedUserAsync("Lock Owner");
        var borrowerA = await fixture.SeedUserAsync("Lock Borrower A");
        var borrowerB = await fixture.SeedUserAsync("Lock Borrower B");
        var borrowerC = await fixture.SeedUserAsync("Lock Borrower C");

        using var ownerClient = fixture.CreateClient(owner.Id);
        using var clientA = fixture.CreateClient(borrowerA.Id);
        using var clientB = fixture.CreateClient(borrowerB.Id);
        using var clientC = fixture.CreateClient(borrowerC.Id);

        var rentResp = await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Audio Recorder", "Zoom H1n", ListingCategory.Electronics, ListingType.Rent,
            ListingCondition.New, 90m, "TRY", false, RentalPeriod.Daily, "1 gün", 1, "Avcılar"));
        var listing = (await rentResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var reqA = (await (await clientA.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing.Id, null, null, 1, "1 gün", "Initial request"))).Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;

        // Race ApproveRequestAsync against concurrent CreateRequestAsync calls on the same listing
        var approveTask = ownerClient.PostAsJsonAsync(
            $"/api/borrow-requests/{reqA.Id}/approve",
            new ApproveBorrowRequestRequest("Approved", 90m, "Avcılar", null, null));
        var createBTask = clientB.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing.Id, null, null, 1, "1 gün", "Concurrent B"));
        var createCTask = clientC.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing.Id, null, null, 1, "1 gün", "Concurrent C"));

        await Task.WhenAll(approveTask, createBTask, createCTask);

        Assert.Equal(HttpStatusCode.OK, (await approveTask).StatusCode);
        Assert.Contains((await createBTask).StatusCode, new[] { HttpStatusCode.Created, HttpStatusCode.Conflict });
        Assert.Contains((await createCTask).StatusCode, new[] { HttpStatusCode.Created, HttpStatusCode.Conflict });

        // Because both CreateRequestAsync and ApproveRequestAsync lock the listing row FOR UPDATE,
        // zero Pending requests may survive approval.
        var remainingPendingCount = await fixture.ExecuteDbAsync(db =>
            db.BorrowRequests.CountAsync(br =>
                br.ListingId == listing.Id && br.Status == BorrowRequestStatus.Pending));
        Assert.Equal(0, remainingPendingCount);
    }

    [Fact]
    public async Task ApproveRequest_ReturnsForbiddenBeforeLeakingDeletedListingState()
    {
        var owner = await fixture.SeedUserAsync("AuthOrder Owner");
        var borrower = await fixture.SeedUserAsync("AuthOrder Borrower");
        var outsider = await fixture.SeedUserAsync("AuthOrder Outsider");

        using var ownerClient = fixture.CreateClient(owner.Id);
        using var borrowerClient = fixture.CreateClient(borrower.Id);
        using var outsiderClient = fixture.CreateClient(outsider.Id);

        var rentResp = await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Tripod", "Carbon tripod", ListingCategory.Electronics, ListingType.Rent,
            ListingCondition.Used, 60m, "TRY", false, RentalPeriod.Daily, "1 gün", 1, "Beyazıt"));
        var listing = (await rentResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var req = (await (await borrowerClient.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing.Id, null, null, 1, "1 gün", "Need tripod"))).Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;

        // Soft-delete the listing
        Assert.Equal(HttpStatusCode.NoContent, (await ownerClient.DeleteAsync($"/api/listings/{listing.Id}")).StatusCode);

        // Unauthorized outsider and initiating borrower MUST get 403 Forbidden (not 409 listing-deleted conflict)
        var outsiderApprove = await outsiderClient.PostAsJsonAsync(
            $"/api/borrow-requests/{req.Id}/approve",
            new ApproveBorrowRequestRequest(null, null, null, null, null));
        Assert.Equal(HttpStatusCode.Forbidden, outsiderApprove.StatusCode);

        var borrowerApprove = await borrowerClient.PostAsJsonAsync(
            $"/api/borrow-requests/{req.Id}/approve",
            new ApproveBorrowRequestRequest(null, null, null, null, null));
        Assert.Equal(HttpStatusCode.Forbidden, borrowerApprove.StatusCode);
    }

    [Fact]
    public async Task BorrowQueries_RejectInvalidEnumStatusFilters()
    {
        var user = await fixture.SeedUserAsync("Invalid Enum Borrow User");
        using var client = fixture.CreateClient(user.Id);

        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/borrow-requests/as-borrower?status=999")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/borrow-requests/as-lender?status=999")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/borrow-transactions?status=999")).StatusCode);
    }

    [Fact]
    public async Task ResolveDispute_BlocksAdminBorrowerSelfResolutionButAllowsUninvolvedAdminAndLender()
    {
        var lender = await fixture.SeedUserAsync("Admin Dispute Lender");
        var adminBorrower = await fixture.SeedUserAsync("Admin Borrower", role: UserRole.Admin);
        var uninvolvedAdmin = await fixture.SeedUserAsync("Uninvolved Admin", role: UserRole.Admin);

        using var lenderClient = fixture.CreateClient(lender.Id);
        using var adminBorrowerClient = fixture.CreateClient(adminBorrower.Id);
        using var uninvolvedAdminClient = fixture.CreateClient(uninvolvedAdmin.Id);

        var listing = (await (await lenderClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Studio Mic", "USB condenser microphone", ListingCategory.Electronics, ListingType.Rent,
            ListingCondition.New, 100m, "TRY", false, RentalPeriod.Daily, "1 gün", 1, "Beyazıt")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var req = (await (await adminBorrowerClient.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing.Id, null, null, 2, "2 gün", "Need for podcast"))).Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;
        var approval = (await (await lenderClient.PostAsJsonAsync(
            $"/api/borrow-requests/{req.Id}/approve",
            new ApproveBorrowRequestRequest(null, 100m, "Beyazıt", null, null))).Content.ReadFromJsonAsync<BorrowApprovalResultDto>(PostgresTestFixture.JsonOptions))!;

        Assert.Equal(HttpStatusCode.OK, (await lenderClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approval.Transaction.Id}/handover",
            new RecordHandoverRequest(null, null, null))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await adminBorrowerClient.PatchAsJsonAsync(
            $"/api/borrow-transactions/{approval.Transaction.Id}/status",
            new UpdateBorrowTransactionStatusRequest(BorrowTransactionStatus.Disputed, "Dispute opened"))).StatusCode);

        // Admin who is ALSO the borrower must NOT be able to resolve their own dispute -> 403
        var selfResolve = await adminBorrowerClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approval.Transaction.Id}/resolve-dispute",
            new ResolveBorrowDisputeRequest(BorrowTransactionStatus.Returned, "Self-resolving"));
        Assert.Equal(HttpStatusCode.Forbidden, selfResolve.StatusCode);

        // Uninvolved active Admin CAN resolve the dispute -> 200, listing unlocked, BOTH parties notified
        var adminResolveResp = await uninvolvedAdminClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approval.Transaction.Id}/resolve-dispute",
            new ResolveBorrowDisputeRequest(BorrowTransactionStatus.Returned, "Verified returned by campus admin"));
        Assert.Equal(HttpStatusCode.OK, adminResolveResp.StatusCode);

        var resolved = (await adminResolveResp.Content.ReadFromJsonAsync<BorrowTransactionDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(BorrowTransactionStatus.Returned, resolved.Status);
        Assert.NotNull(resolved.ReturnedAtUtc);

        var listingAfter = await lenderClient.GetFromJsonAsync<ListingDetailDto>($"/api/listings/{listing.Id}", PostgresTestFixture.JsonOptions);
        Assert.Equal(ListingStatus.Active, listingAfter!.Status);

        var lenderNotifs = await lenderClient.GetFromJsonAsync<PagedResponse<NotificationDto>>("/api/notifications", PostgresTestFixture.JsonOptions);
        var borrowerNotifs = await adminBorrowerClient.GetFromJsonAsync<PagedResponse<NotificationDto>>("/api/notifications", PostgresTestFixture.JsonOptions);
        Assert.Contains(lenderNotifs!.Items, n => n.ReferenceId == approval.Transaction.Id && n.Type == NotificationType.BorrowReturned);
        Assert.Contains(borrowerNotifs!.Items, n => n.ReferenceId == approval.Transaction.Id && n.Type == NotificationType.BorrowReturned);
    }

    [Fact]
    public async Task BorrowNeedDisputeResolution_SetsCompletedOnReturnedAndActiveOnCancelled()
    {
        var needy = await fixture.SeedUserAsync("Need Dispute Owner");
        var helper = await fixture.SeedUserAsync("Need Dispute Helper");
        using var needyClient = fixture.CreateClient(needy.Id);
        using var helperClient = fixture.CreateClient(helper.Id);

        var needListing = (await (await needyClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Oscilloscope Needed", "Need for lab project", ListingCategory.Electronics, ListingType.BorrowNeed,
            null, null, "TRY", true, null, "3 gün", 3, "Avcılar")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        // First BorrowNeed transaction -> Disputed -> Resolved as Cancelled -> listing returns to Active
        var offer1 = (await (await helperClient.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            needListing.Id, null, null, 3, "3 gün", "Can lend mine"))).Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;
        var app1 = (await (await needyClient.PostAsJsonAsync(
            $"/api/borrow-requests/{offer1.Id}/approve",
            new ApproveBorrowRequestRequest(null, null, "Avcılar", null, null))).Content.ReadFromJsonAsync<BorrowApprovalResultDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(HttpStatusCode.OK, (await helperClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{app1.Transaction.Id}/handover",
            new RecordHandoverRequest(null, null, null))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await needyClient.PatchAsJsonAsync(
            $"/api/borrow-transactions/{app1.Transaction.Id}/status",
            new UpdateBorrowTransactionStatusRequest(BorrowTransactionStatus.Disputed, "Device issue"))).StatusCode);

        // Helper is the Lender in BorrowNeed -> resolves as Cancelled -> listing becomes Active again
        var cancelResolve = await helperClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{app1.Transaction.Id}/resolve-dispute",
            new ResolveBorrowDisputeRequest(BorrowTransactionStatus.Cancelled, "Cancelled by agreement"));
        Assert.Equal(HttpStatusCode.OK, cancelResolve.StatusCode);

        var listingAfterCancel = await needyClient.GetFromJsonAsync<ListingDetailDto>($"/api/listings/{needListing.Id}", PostgresTestFixture.JsonOptions);
        Assert.Equal(ListingStatus.Active, listingAfterCancel!.Status);

        // Second BorrowNeed transaction -> Disputed -> Resolved as Returned -> listing becomes Completed
        var offer2 = (await (await helperClient.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            needListing.Id, null, null, 3, "3 gün", "Second offer"))).Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;
        var app2 = (await (await needyClient.PostAsJsonAsync(
            $"/api/borrow-requests/{offer2.Id}/approve",
            new ApproveBorrowRequestRequest(null, null, "Avcılar", null, null))).Content.ReadFromJsonAsync<BorrowApprovalResultDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(HttpStatusCode.OK, (await helperClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{app2.Transaction.Id}/handover",
            new RecordHandoverRequest(null, null, null))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await helperClient.PatchAsJsonAsync(
            $"/api/borrow-transactions/{app2.Transaction.Id}/status",
            new UpdateBorrowTransactionStatusRequest(BorrowTransactionStatus.Disputed, "Late return"))).StatusCode);

        var returnResolve = await helperClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{app2.Transaction.Id}/resolve-dispute",
            new ResolveBorrowDisputeRequest(BorrowTransactionStatus.Returned, "Returned safely"));
        Assert.Equal(HttpStatusCode.OK, returnResolve.StatusCode);

        var listingAfterReturn = await needyClient.GetFromJsonAsync<ListingDetailDto>($"/api/listings/{needListing.Id}", PostgresTestFixture.JsonOptions);
        Assert.Equal(ListingStatus.Completed, listingAfterReturn!.Status);
    }

    [Fact]
    public async Task ConfirmReturn_SucceedsDirectlyFromDisputedStatus()
    {
        var lender = await fixture.SeedUserAsync("ConfirmReturn Disputed Lender");
        var borrower = await fixture.SeedUserAsync("ConfirmReturn Disputed Borrower");
        using var lenderClient = fixture.CreateClient(lender.Id);
        using var borrowerClient = fixture.CreateClient(borrower.Id);

        var listing = (await (await lenderClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Bicycle Lock", "Heavy-duty U-lock", ListingCategory.BicyclesAndTransport, ListingType.Rent,
            ListingCondition.Used, 25m, "TRY", false, RentalPeriod.Daily, "1 gün", 1, "Beyazıt")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var req = (await (await borrowerClient.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing.Id, null, null, 1, "1 gün", "Need lock"))).Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;
        var approval = (await (await lenderClient.PostAsJsonAsync(
            $"/api/borrow-requests/{req.Id}/approve",
            new ApproveBorrowRequestRequest(null, 25m, "Beyazıt", null, null))).Content.ReadFromJsonAsync<BorrowApprovalResultDto>(PostgresTestFixture.JsonOptions))!;

        Assert.Equal(HttpStatusCode.OK, (await lenderClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approval.Transaction.Id}/handover",
            new RecordHandoverRequest(null, null, null))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await borrowerClient.PatchAsJsonAsync(
            $"/api/borrow-transactions/{approval.Transaction.Id}/status",
            new UpdateBorrowTransactionStatusRequest(BorrowTransactionStatus.Disputed, "Key jammed"))).StatusCode);

        // Lender confirms return directly from Disputed
        var confirmResp = await lenderClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approval.Transaction.Id}/confirm-return",
            new ConfirmReturnRequest("Lock and key recovered"));
        Assert.Equal(HttpStatusCode.OK, confirmResp.StatusCode);

        var returned = (await confirmResp.Content.ReadFromJsonAsync<BorrowTransactionDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(BorrowTransactionStatus.Returned, returned.Status);
        Assert.NotNull(returned.ReturnedAtUtc);

        var listingAfter = await lenderClient.GetFromJsonAsync<ListingDetailDto>($"/api/listings/{listing.Id}", PostgresTestFixture.JsonOptions);
        Assert.Equal(ListingStatus.Active, listingAfter!.Status);
    }

    [Fact]
    public async Task CancelTransaction_SerializesCleanlyWithConcurrentListingUpdateAndHandover()
    {
        var lender = await fixture.SeedUserAsync("CancelRace Lender");
        var borrower = await fixture.SeedUserAsync("CancelRace Borrower");
        using var lenderClient1 = fixture.CreateClient(lender.Id);
        using var lenderClient2 = fixture.CreateClient(lender.Id);
        using var borrowerClient = fixture.CreateClient(borrower.Id);

        var listing = (await (await lenderClient1.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Chess Set", "Wooden chess set", ListingCategory.HobbiesAndGames, ListingType.Rent,
            ListingCondition.Used, 30m, "TRY", false, RentalPeriod.Daily, "1 gün", 1, "Beyazıt")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var req = (await (await borrowerClient.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing.Id, null, null, 1, "1 gün", "Tournament"))).Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;
        var approval = (await (await lenderClient1.PostAsJsonAsync(
            $"/api/borrow-requests/{req.Id}/approve",
            new ApproveBorrowRequestRequest(null, 30m, "Beyazıt", null, null))).Content.ReadFromJsonAsync<BorrowApprovalResultDto>(PostgresTestFixture.JsonOptions))!;

        // Race CancelTransaction (borrower), RecordHandover (lender), and Listing Update (lender) simultaneously
        var cancelTask = borrowerClient.PostAsync($"/api/borrow-transactions/{approval.Transaction.Id}/cancel", null);
        var handoverTask = lenderClient1.PostAsJsonAsync(
            $"/api/borrow-transactions/{approval.Transaction.Id}/handover",
            new RecordHandoverRequest("Beyazıt", null, "Handed over"));
        var updateTask = lenderClient2.PutAsJsonAsync($"/api/listings/{listing.Id}", new UpdateListingRequest(
            "Chess Set Updated", "Wooden chess set with clock", ListingCategory.HobbiesAndGames, ListingType.Rent,
            ListingCondition.Used, 30m, "TRY", false, RentalPeriod.Daily, "1 gün", 1, "Beyazıt"));

        await Task.WhenAll(cancelTask, handoverTask, updateTask);

        var cancelResp = await cancelTask;
        var handoverResp = await handoverTask;
        var updateResp = await updateTask;

        Assert.Equal(HttpStatusCode.OK, updateResp.StatusCode);
        var txOutcomes = new[] { cancelResp.StatusCode, handoverResp.StatusCode };
        Assert.Single(txOutcomes, s => s == HttpStatusCode.OK);
        Assert.Single(txOutcomes, s => s == HttpStatusCode.Conflict);

        // Verify PostgreSQL consistency between transaction status and listing status
        var dbState = await fixture.ExecuteDbAsync(async db =>
        {
            var tx = await db.BorrowTransactions.AsNoTracking().SingleAsync(t => t.Id == approval.Transaction.Id);
            var l = await db.Listings.AsNoTracking().SingleAsync(x => x.Id == listing.Id);
            return (tx.Status, l.Status, l.Title);
        });

        Assert.Equal("Chess Set Updated", dbState.Title);
        if (dbState.Item1 == BorrowTransactionStatus.Cancelled)
        {
            Assert.Equal(ListingStatus.Active, dbState.Item2);
        }
        else
        {
            Assert.Equal(BorrowTransactionStatus.Borrowed, dbState.Item1);
            Assert.Equal(ListingStatus.Reserved, dbState.Item2);
        }
    }

    [Fact]
    public async Task ApproveRequest_RollsBackAllWritesAtomicallyWhenLaterUpdateFailsConcurrency()
    {
        var owner = await fixture.SeedUserAsync("Rollback Owner");
        var borrowerA = await fixture.SeedUserAsync("Rollback Borrower A");
        var borrowerB = await fixture.SeedUserAsync("Rollback Borrower B");

        using var ownerClient = fixture.CreateClient(owner.Id);
        using var clientA = fixture.CreateClient(borrowerA.Id);
        using var clientB = fixture.CreateClient(borrowerB.Id);

        var listing = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Drawing Board", "A2 technical drawing board", ListingCategory.StationeryAndArt, ListingType.Rent,
            ListingCondition.New, 70m, "TRY", false, RentalPeriod.Weekly, "1 hafta", 7, "Avcılar")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var reqA = (await (await clientA.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing.Id, null, null, 7, "1 hafta", "Req A"))).Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;
        var reqB = (await (await clientB.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing.Id, null, null, 7, "1 hafta", "Req B"))).Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;

        // Hold an uncommitted row lock on competing request reqB so ApproveRequestAsync stages all writes
        // (reqA=Approved, listing=Reserved, BorrowTransaction, Notifications, reqB=Rejected) and blocks at SaveChangesAsync.
        await using var blockingConn = new NpgsqlConnection(fixture.TestConnectionString);
        await blockingConn.OpenAsync();
        await using var blockingTx = await blockingConn.BeginTransactionAsync();
        await using (var updateCmd = new NpgsqlCommand(
            "UPDATE borrow_requests SET status = 'Cancelled', updated_at_utc = NOW() WHERE id = @id;",
            blockingConn,
            blockingTx))
        {
            updateCmd.Parameters.AddWithValue("id", reqB.Id);
            await updateCmd.ExecuteNonQueryAsync();
        }

        // Start ApproveRequestAsync(reqA) — it will acquire FOR UPDATE on listing, load reqB with old xmin,
        // and block on PostgreSQL row lock on reqB inside SaveChangesAsync.
        var approveTask = ownerClient.PostAsJsonAsync(
            $"/api/borrow-requests/{reqA.Id}/approve",
            new ApproveBorrowRequestRequest("Approving A", 70m, "Avcılar", null, null));

        // Wait briefly for ApproveRequestAsync to reach the blocked UPDATE on reqB, then commit blockingTx
        // so reqB's xmin changes and EF Core's batch fails with DbUpdateConcurrencyException.
        await Task.Delay(300);
        await blockingTx.CommitAsync();

        var approveResp = await approveTask;
        Assert.Equal(HttpStatusCode.Conflict, approveResp.StatusCode);

        // Verify ALL writes in ApproveRequestAsync were rolled back atomically in PostgreSQL:
        var state = await fixture.ExecuteDbAsync(async db => new
        {
            ReqAStatus = await db.BorrowRequests.Where(r => r.Id == reqA.Id).Select(r => r.Status).SingleAsync(),
            ReqBStatus = await db.BorrowRequests.Where(r => r.Id == reqB.Id).Select(r => r.Status).SingleAsync(),
            ListingStatus = await db.Listings.Where(l => l.Id == listing.Id).Select(l => l.Status).SingleAsync(),
            TransactionCount = await db.BorrowTransactions.CountAsync(bt => bt.ListingId == listing.Id),
            ApprovedNotifCount = await db.Notifications.CountAsync(
                n => n.UserId == borrowerA.Id && n.Type == NotificationType.BorrowRequestApproved)
        });

        Assert.Equal(BorrowRequestStatus.Pending, state.ReqAStatus);
        Assert.Equal(BorrowRequestStatus.Cancelled, state.ReqBStatus);
        Assert.Equal(ListingStatus.Active, state.ListingStatus);
        Assert.Equal(0, state.TransactionCount);
        Assert.Equal(0, state.ApprovedNotifCount);
    }
}
