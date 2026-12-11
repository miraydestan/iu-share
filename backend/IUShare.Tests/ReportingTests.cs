using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using IUShare.API.DTOs.Auth;
using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Listings;
using IUShare.API.DTOs.Reports;
using IUShare.API.Models.Enums;
using IUShare.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class ReportingTests(PostgresTestFixture fixture)
{
    private const string StrongPassword = "IuShare!2026StrongPass";

    private async Task<(Guid UserId, HttpClient Client)> CreateAuthenticatedUserAsync(
        string namePrefix,
        UserRole role = UserRole.Student)
    {
        using var anonClient = fixture.CreateClient();
        var tag = Guid.NewGuid().ToString("N")[..10];
        var email = $"rep.{tag}@ogr.iu.edu.tr";

        var regResp = await anonClient.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            FullName: $"{namePrefix} {tag}",
            Email: email,
            Password: StrongPassword,
            Faculty: "İktisat Fakültesi",
            Department: "YBS",
            Grade: "3. Sınıf",
            AcceptedTermsVersion: "1.0",
            BirthDate: "2000-01-15"));
        Assert.Equal(HttpStatusCode.Created, regResp.StatusCode);

        var otp = fixture.EmailSender.ExtractLatestSixDigitCode(email);
        var verifyResp = await anonClient.PostAsJsonAsync("/api/auth/verify-email", new VerifyEmailRequest(email, otp));
        Assert.Equal(HttpStatusCode.OK, verifyResp.StatusCode);

        if (role == UserRole.Admin)
        {
            await fixture.ExecuteDbAsync(async db =>
            {
                var user = await db.Users.SingleAsync(u => u.Email == email);
                user.Role = UserRole.Admin;
                await db.SaveChangesAsync();
            });
        }

        var loginResp = await anonClient.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, StrongPassword));
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);
        var tokens = (await loginResp.Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;

        var authedClient = fixture.CreateClient();
        authedClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens.AccessToken);
        return (tokens.User.Id, authedClient);
    }

    [Fact]
    public async Task ReportUser_Succeeds_PreventsDuplicatesAndSelfReport_AndStoresUtcTimestamp()
    {
        var (reporterId, reporterClient) = await CreateAuthenticatedUserAsync("Reporter");
        var (targetId, targetClient) = await CreateAuthenticatedUserAsync("Target");
        using var _r = reporterClient;
        using var _t = targetClient;

        // 1. Self-report rejected
        var selfResp = await reporterClient.PostAsJsonAsync("/api/reports", new CreateReportRequest(
            ReportTargetType.User,
            reporterId,
            ReportReason.Harassment,
            "Self test"));
        Assert.Equal(HttpStatusCode.BadRequest, selfResp.StatusCode);

        // 2. Non-existent user rejected
        var missingResp = await reporterClient.PostAsJsonAsync("/api/reports", new CreateReportRequest(
            ReportTargetType.User,
            Guid.CreateVersion7(),
            ReportReason.Spam));
        Assert.Equal(HttpStatusCode.NotFound, missingResp.StatusCode);

        // 3. Valid user report succeeds
        var beforeUtc = DateTime.UtcNow.AddSeconds(-5);
        var reportResp = await reporterClient.PostAsJsonAsync("/api/reports", new CreateReportRequest(
            ReportTargetType.User,
            targetId,
            ReportReason.Harassment,
            "  Rahatsız edici mesajlar gönderiyor.  "));
        var afterUtc = DateTime.UtcNow.AddSeconds(5);
        Assert.Equal(HttpStatusCode.Created, reportResp.StatusCode);

        var created = (await reportResp.Content.ReadFromJsonAsync<ReportCreatedDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(ReportTargetType.User, created.TargetType);
        Assert.Equal(targetId, created.TargetId);
        Assert.Equal(ReportReason.Harassment, created.Reason);
        Assert.Equal(ReportStatus.Pending, created.Status);

        await fixture.ExecuteDbAsync(async db =>
        {
            var entity = await db.ContentReports.AsNoTracking().SingleAsync(r => r.Id == created.Id);
            Assert.Equal(reporterId, entity.ReporterUserId);
            Assert.Equal(ReportStatus.Pending, entity.Status);
            Assert.Equal("Rahatsız edici mesajlar gönderiyor.", entity.Description);
            Assert.Equal(DateTimeKind.Utc, entity.CreatedAtUtc.Kind);
            Assert.InRange(entity.CreatedAtUtc, beforeUtc, afterUtc);
        });

        // 4. Duplicate report blocked with 409 Conflict
        var dupResp = await reporterClient.PostAsJsonAsync("/api/reports", new CreateReportRequest(
            ReportTargetType.User,
            targetId,
            ReportReason.Spam));
        Assert.Equal(HttpStatusCode.Conflict, dupResp.StatusCode);
    }

    [Fact]
    public async Task ReportListing_Succeeds_RejectsOwnOrDeletedListing_AndPreventsDuplicates()
    {
        var (_, ownerClient) = await CreateAuthenticatedUserAsync("ListingOwner");
        var (_, reporterClient) = await CreateAuthenticatedUserAsync("ListingReporter");
        using var _owner = ownerClient;
        using var _reporter = reporterClient;

        var listingResp = await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            Title: "Şikâyet Test İlanı",
            Description: "Test açıklaması",
            Category: ListingCategory.BooksAndResources,
            Type: ListingType.Sale,
            Condition: ListingCondition.Used,
            Price: 120,
            Currency: "TRY",
            IsFree: false,
            RentalPeriod: null,
            DurationText: null,
            DurationDays: null,
            Location: "Beyazıt"));
        Assert.Equal(HttpStatusCode.Created, listingResp.StatusCode);
        var listing = (await listingResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        // 1. Owner cannot report own listing
        var ownResp = await ownerClient.PostAsJsonAsync("/api/reports", new CreateReportRequest(
            ReportTargetType.Listing,
            listing.Id,
            ReportReason.MisleadingInfo));
        Assert.Equal(HttpStatusCode.BadRequest, ownResp.StatusCode);

        // 2. Non-existent listing rejected
        var missingResp = await reporterClient.PostAsJsonAsync("/api/reports", new CreateReportRequest(
            ReportTargetType.Listing,
            Guid.CreateVersion7(),
            ReportReason.ProhibitedItem));
        Assert.Equal(HttpStatusCode.NotFound, missingResp.StatusCode);

        // 3. Valid listing report succeeds
        var createResp = await reporterClient.PostAsJsonAsync("/api/reports", new CreateReportRequest(
            ReportTargetType.Listing,
            listing.Id,
            ReportReason.ProhibitedItem,
            "Yasaklı ürün şüphesi."));
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);

        // 4. Duplicate listing report rejected
        var dupResp = await reporterClient.PostAsJsonAsync("/api/reports", new CreateReportRequest(
            ReportTargetType.Listing,
            listing.Id,
            ReportReason.SpamOrDuplicate));
        Assert.Equal(HttpStatusCode.Conflict, dupResp.StatusCode);

        // 5. Deleted listing cannot be reported by a third user
        Assert.Equal(HttpStatusCode.NoContent, (await ownerClient.DeleteAsync($"/api/listings/{listing.Id}")).StatusCode);
        var (_, otherClient) = await CreateAuthenticatedUserAsync("ThirdUser");
        using var _other = otherClient;
        var deletedResp = await otherClient.PostAsJsonAsync("/api/reports", new CreateReportRequest(
            ReportTargetType.Listing,
            listing.Id,
            ReportReason.FakeListingOrFraud));
        Assert.Equal(HttpStatusCode.NotFound, deletedResp.StatusCode);
    }

    [Fact]
    public async Task ReportEndpoints_EnforceAuthorization_AndAllowAdminReview()
    {
        var (_, studentClient) = await CreateAuthenticatedUserAsync("Student");
        var (targetId, targetClient) = await CreateAuthenticatedUserAsync("Target");
        var (_, adminClient) = await CreateAuthenticatedUserAsync("Admin", UserRole.Admin);
        using var _s = studentClient;
        using var _t = targetClient;
        using var _a = adminClient;
        using var anonClient = fixture.CreateClient();

        // Anonymous cannot create or list reports
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.PostAsJsonAsync("/api/reports", new CreateReportRequest(
            ReportTargetType.User, targetId, ReportReason.Spam))).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.GetAsync("/api/reports/admin")).StatusCode);

        // Student creates report
        var createResp = await studentClient.PostAsJsonAsync("/api/reports", new CreateReportRequest(
            ReportTargetType.User, targetId, ReportReason.Fraud, "Şüpheli davranış."));
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var created = (await createResp.Content.ReadFromJsonAsync<ReportCreatedDto>(PostgresTestFixture.JsonOptions))!;

        // Neither reporter nor reported user can access admin report endpoints (403 Forbidden)
        Assert.Equal(HttpStatusCode.Forbidden, (await studentClient.GetAsync("/api/reports/admin")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await targetClient.GetAsync("/api/reports/admin")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await studentClient.PatchAsJsonAsync(
            $"/api/reports/admin/{created.Id}/status",
            new UpdateReportStatusRequest(ReportStatus.Resolved))).StatusCode);

        // Admin can list and update report status
        var adminList = (await adminClient.GetFromJsonAsync<PagedResponse<AdminReportDto>>(
            "/api/reports/admin?status=Pending", PostgresTestFixture.JsonOptions))!;
        Assert.Contains(adminList.Items, r => r.Id == created.Id);

        var patchResp = await adminClient.PatchAsJsonAsync(
            $"/api/reports/admin/{created.Id}/status",
            new UpdateReportStatusRequest(ReportStatus.Resolved, "İncelendi ve sonuçlandırıldı."));
        Assert.Equal(HttpStatusCode.OK, patchResp.StatusCode);
        var updated = (await patchResp.Content.ReadFromJsonAsync<AdminReportDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(ReportStatus.Resolved, updated.Status);
        Assert.Equal("İncelendi ve sonuçlandırıldı.", updated.ResolutionNote);
        Assert.NotNull(updated.ReviewedAtUtc);
    }
}
