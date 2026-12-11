using IUShare.API.DTOs.Auth;
using IUShare.API.Exceptions;
using IUShare.API.Options;
using IUShare.API.Services.Implementations;
using IUShare.API.Validators;

namespace IUShare.Tests;

public class AgeValidationTests
{
    private static readonly DateOnly ReferenceToday = new(2026, 12, 11);
    private static readonly AuthSecurityOptions DefaultOptions = new()
    {
        AllowedEmailDomains = ["ogr.iu.edu.tr", "istanbul.edu.tr"],
    };
    private static readonly UniversityEmailValidator EmailValidator = new(
        Microsoft.Extensions.Options.Options.Create(DefaultOptions));

    private static RegisterRequest CreateValidRequest(string? birthDate) => new(
        FullName: "Deniz Yılmaz",
        Email: "deniz.yilmaz@ogr.iu.edu.tr",
        Password: "StrongPassword1!",
        AcceptedTermsVersion: DefaultOptions.ActiveTermsVersion,
        BirthDate: birthDate);

    [Fact]
    public void ValidateRegisterRequest_RejectsOneDayUnder18()
    {
        // Reference date: 2026-12-11 -> 18th birthday is 2008-12-11; 2008-12-12 is 1 day under 18.
        var ex = Assert.Throws<ValidationException>(() =>
            AuthValidator.ValidateRegisterRequest(
                CreateValidRequest("2008-12-12"),
                EmailValidator,
                DefaultOptions,
                ReferenceToday));

        Assert.NotNull(ex.Errors);
        Assert.True(ex.Errors.ContainsKey("birthDate"));
    }

    [Fact]
    public void ValidateRegisterRequest_AcceptsExact18thBirthday()
    {
        var (normalizedEmail, birthDate) = AuthValidator.ValidateRegisterRequest(
            CreateValidRequest("2008-12-11"),
            EmailValidator,
            DefaultOptions,
            ReferenceToday);

        Assert.Equal("deniz.yilmaz@ogr.iu.edu.tr", normalizedEmail);
        Assert.Equal(new DateOnly(2008, 12, 11), birthDate);
    }

    [Fact]
    public void ValidateRegisterRequest_AcceptsOlderThan18()
    {
        var (_, birthDate) = AuthValidator.ValidateRegisterRequest(
            CreateValidRequest("2002-05-14"),
            EmailValidator,
            DefaultOptions,
            ReferenceToday);

        Assert.Equal(new DateOnly(2002, 5, 14), birthDate);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("11.12.2000")]
    [InlineData("2005-02-30")]
    [InlineData("2001-02-29")]
    [InlineData("1899-12-31")]
    [InlineData("not-a-date")]
    public void ValidateRegisterRequest_RejectsInvalidOrMissingBirthDate(string? birthDate)
    {
        var ex = Assert.Throws<ValidationException>(() =>
            AuthValidator.ValidateRegisterRequest(
                CreateValidRequest(birthDate),
                EmailValidator,
                DefaultOptions,
                ReferenceToday));

        Assert.NotNull(ex.Errors);
        Assert.True(ex.Errors.ContainsKey("birthDate"));
    }

    [Theory]
    [InlineData("2026-12-12")]
    [InlineData("2027-01-01")]
    public void ValidateRegisterRequest_RejectsFutureBirthDate(string birthDate)
    {
        var ex = Assert.Throws<ValidationException>(() =>
            AuthValidator.ValidateRegisterRequest(
                CreateValidRequest(birthDate),
                EmailValidator,
                DefaultOptions,
                ReferenceToday));

        Assert.NotNull(ex.Errors);
        Assert.True(ex.Errors.ContainsKey("birthDate"));
    }
}
