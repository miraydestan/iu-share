using System.Collections.Concurrent;
using System.Diagnostics.CodeAnalysis;
using Azure;
using Azure.Core;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using IUShare.API.Extensions;
using IUShare.API.Options;
using IUShare.API.Services.Implementations;
using IUShare.API.Services.Interfaces;
using IUShare.API.Validators;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace IUShare.Tests;

public sealed class StorageProviderTests
{
    private const string DummyConnectionString =
        "DefaultEndpointsProtocol=https;AccountName=fakeaccount;AccountKey=ZmFrZWtleWZha2VrZXlmYWtla2V5ZmFrZWtleWZha2VrZXk=;EndpointSuffix=core.windows.net";

    // =========================================================================
    // 1. Provider Selection & DI Registration
    // =========================================================================

    [Fact]
    public void ServiceRegistration_LocalProvider_ResolvesLocalFileStorageService()
    {
        var tempRoot = Path.Combine(Path.GetTempPath(), $"iushare_local_di_{Guid.NewGuid():N}");
        try
        {
            var services = BuildConfiguredServices(new Dictionary<string, string?>
            {
                ["Storage:Provider"] = StorageOptions.LocalProvider,
                ["Storage:LocalRootPath"] = tempRoot
            }, tempRoot);

            var descriptors = services.Where(d => d.ServiceType == typeof(IFileStorageService)).ToList();
            Assert.Single(descriptors);

            using var provider = services.BuildServiceProvider();
            var storage = provider.GetRequiredService<IFileStorageService>();

            Assert.IsType<LocalFileStorageService>(storage);
        }
        finally
        {
            if (Directory.Exists(tempRoot))
            {
                Directory.Delete(tempRoot, recursive: true);
            }
        }
    }

    [Fact]
    public void ServiceRegistration_AzureBlobProvider_ResolvesAzureBlobStorageServiceWithSingletonClient()
    {
        var tempRoot = Path.Combine(Path.GetTempPath(), $"iushare_azure_di_{Guid.NewGuid():N}");
        var services = BuildConfiguredServices(new Dictionary<string, string?>
        {
            ["Storage:Provider"] = StorageOptions.AzureBlobProvider,
            ["Storage:AzureBlobConnectionString"] = DummyConnectionString,
            ["Storage:ContainerName"] = "iushare-media"
        }, tempRoot);

        var descriptors = services.Where(d => d.ServiceType == typeof(IFileStorageService)).ToList();
        Assert.Single(descriptors);

        using var provider = services.BuildServiceProvider();
        var storage1 = provider.GetRequiredService<IFileStorageService>();
        var storage2 = provider.GetRequiredService<IFileStorageService>();
        var client1 = provider.GetRequiredService<BlobServiceClient>();
        var client2 = provider.GetRequiredService<BlobServiceClient>();

        Assert.IsType<AzureBlobStorageService>(storage1);
        Assert.Same(storage1, storage2);
        Assert.Same(client1, client2);
        Assert.False(Directory.Exists(tempRoot));
    }

    [Fact]
    public void ServiceRegistration_AzureBlobProvider_AllowsReplacingBlobServiceClientInTests()
    {
        var fakeBlobService = new FakeBlobServiceClient();
        var services = BuildConfiguredServices(new Dictionary<string, string?>
        {
            ["Storage:Provider"] = StorageOptions.AzureBlobProvider,
            ["Storage:AzureBlobConnectionString"] = DummyConnectionString,
            ["Storage:ContainerName"] = "iushare-media"
        });

        services.RemoveAll<BlobServiceClient>();
        services.AddSingleton<BlobServiceClient>(fakeBlobService);

        using var provider = services.BuildServiceProvider();
        var storage = provider.GetRequiredService<IFileStorageService>();

        Assert.IsType<AzureBlobStorageService>(storage);
    }

    // =========================================================================
    // 2. StorageOptionsValidator Tests
    // =========================================================================

    [Fact]
    public void StorageOptionsValidator_AcceptsValidLocalConfiguration()
    {
        var validator = new StorageOptionsValidator();
        var options = new StorageOptions
        {
            Provider = StorageOptions.LocalProvider,
            LocalRootPath = "storage"
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Succeeded);
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Testing")]
    public void StorageOptionsValidator_AllowsLocalProviderInDevelopmentAndTesting(string environmentName)
    {
        var validator = new StorageOptionsValidator(new TestHostEnvironment(environmentName));
        var options = new StorageOptions
        {
            Provider = StorageOptions.LocalProvider,
            LocalRootPath = "storage"
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Succeeded);
    }

    [Theory]
    [InlineData("Production")]
    [InlineData("Staging")]
    public void StorageOptionsValidator_RejectsLocalProviderOutsideDevelopmentAndTesting(string environmentName)
    {
        var validator = new StorageOptionsValidator(new TestHostEnvironment(environmentName));
        var options = new StorageOptions
        {
            Provider = StorageOptions.LocalProvider,
            LocalRootPath = "storage"
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Failed);
        Assert.Contains(result.Failures!, f => f.Contains("Storage:Provider", StringComparison.Ordinal));
    }

    [Fact]
    public void StorageOptionsValidator_AcceptsAzureBlobConfigurationInProduction()
    {
        var validator = new StorageOptionsValidator(new TestHostEnvironment("Production"));
        var options = new StorageOptions
        {
            Provider = StorageOptions.AzureBlobProvider,
            AzureBlobConnectionString = DummyConnectionString,
            ContainerName = "vefalas-media"
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Succeeded);
    }

    [Fact]
    public void StorageOptionsValidator_AcceptsValidAzureBlobConfiguration()
    {
        var validator = new StorageOptionsValidator();
        var options = new StorageOptions
        {
            Provider = StorageOptions.AzureBlobProvider,
            AzureBlobConnectionString = DummyConnectionString,
            ContainerName = "iushare-media-01"
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Succeeded);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("S3")]
    [InlineData("GCS")]
    [InlineData("UnknownProvider")]
    public void StorageOptionsValidator_RejectsInvalidProvider(string invalidProvider)
    {
        var validator = new StorageOptionsValidator();
        var options = new StorageOptions
        {
            Provider = invalidProvider,
            LocalRootPath = "storage"
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Failed);
        Assert.Contains(result.Failures!, f => f.Contains("Storage:Provider", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void StorageOptionsValidator_RejectsMissingAzureConnectionStringWithoutLeakingSecrets(string? missingConnection)
    {
        var validator = new StorageOptionsValidator();
        var options = new StorageOptions
        {
            Provider = StorageOptions.AzureBlobProvider,
            AzureBlobConnectionString = missingConnection,
            ContainerName = "iushare-media"
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Failed);
        Assert.Contains(result.Failures!, f => f.Contains("AzureBlobConnectionString", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("ab")]
    [InlineData("InvalidUpper")]
    [InlineData("invalid_underscore")]
    [InlineData("-starts-with-hyphen")]
    [InlineData("ends-with-hyphen-")]
    [InlineData("double--hyphen")]
    [InlineData("container/slash")]
    public void StorageOptionsValidator_RejectsInvalidContainerName(string invalidContainer)
    {
        var validator = new StorageOptionsValidator();
        var options = new StorageOptions
        {
            Provider = StorageOptions.AzureBlobProvider,
            AzureBlobConnectionString = DummyConnectionString,
            ContainerName = invalidContainer
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Failed);
        Assert.Contains(result.Failures!, f => f.Contains("ContainerName", StringComparison.Ordinal));
    }

    [Fact]
    public void StorageOptionsValidator_DoesNotIncludeConnectionStringInErrorMessages()
    {
        var validator = new StorageOptionsValidator();
        var options = new StorageOptions
        {
            Provider = StorageOptions.AzureBlobProvider,
            AzureBlobConnectionString = DummyConnectionString,
            ContainerName = "INVALID_CONTAINER"
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Failed);
        Assert.DoesNotContain(result.Failures!, f => f.Contains("fakeaccount", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(result.Failures!, f => f.Contains("AccountKey", StringComparison.OrdinalIgnoreCase));
    }

    // =========================================================================
    // 3. AzureBlobStorageService Behavior & Security Tests
    // =========================================================================

    [Fact]
    public async Task AzureBlobStorageService_SaveAsync_SavesToPrivateContainerAndReturnsCompatibleStorageKeyAndSize()
    {
        var fakeService = new FakeBlobServiceClient();
        var service = CreateAzureService(fakeService, "iushare-media");

        var listingId = Guid.NewGuid();
        var category = MediaStoragePaths.BuildListingCategoryDirectory(listingId);
        byte[] payload = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x01, 0x02, 0x03];

        await using var stream = new MemoryStream(payload);
        var result = await service.SaveAsync(category, stream, ".png");

        Assert.Equal(payload.Length, result.SizeBytes);
        Assert.True(MediaStoragePaths.IsValidListingStorageKey(listingId, result.StorageKey));

        var container = fakeService.GetFakeContainer("iushare-media");
        Assert.Equal(PublicAccessType.None, container.LastPublicAccessType);

        var storedBlob = container.GetStoredBlob(result.StorageKey);
        Assert.NotNull(storedBlob);
        Assert.Equal(payload, storedBlob.Value.Data);
        Assert.Equal("image/png", storedBlob.Value.ContentType);

        await using var readStream = await service.OpenReadAsync(result.StorageKey);
        Assert.NotNull(readStream);
        using var ms = new MemoryStream();
        await readStream.CopyToAsync(ms);
        Assert.Equal(payload, ms.ToArray());
    }

    [Fact]
    public async Task AzureBlobStorageService_SaveAsync_CountsBytesAccuratelyForNonSeekableStream()
    {
        var fakeService = new FakeBlobServiceClient();
        var service = CreateAzureService(fakeService, "iushare-media");

        var userId = Guid.NewGuid();
        var category = MediaStoragePaths.BuildAvatarCategoryDirectory(userId);
        byte[] payload = [0xFF, 0xD8, 0xFF, 0xE0, 0x11, 0x22, 0x33, 0x44, 0xFF, 0xD9];

        await using var nonSeekable = new NonSeekableMemoryStream(payload);
        var result = await service.SaveAsync(category, nonSeekable, ".jpg");

        Assert.Equal(payload.Length, result.SizeBytes);
        Assert.True(MediaStoragePaths.IsValidAvatarStorageKey(userId, result.StorageKey));

        var container = fakeService.GetFakeContainer("iushare-media");
        var storedBlob = container.GetStoredBlob(result.StorageKey);
        Assert.NotNull(storedBlob);
        Assert.Equal(payload, storedBlob.Value.Data);
        Assert.Equal("image/jpeg", storedBlob.Value.ContentType);
    }

    [Fact]
    public async Task AzureBlobStorageService_SaveAsync_RespectsCancellationToken()
    {
        var fakeService = new FakeBlobServiceClient();
        var service = CreateAzureService(fakeService, "iushare-media");

        using var cts = new CancellationTokenSource();
        cts.Cancel();

        await using var stream = new MemoryStream([0x89, 0x50, 0x4E, 0x47]);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(
            () => service.SaveAsync("listings/abc", stream, ".png", cts.Token));
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("../appsettings.json")]
    [InlineData("..\\appsettings.json")]
    [InlineData("/etc/passwd")]
    [InlineData("listings/")]
    [InlineData("listings//file.png")]
    [InlineData("listings/../../secrets.json")]
    [InlineData("listings/abc/file.png?sig=123")]
    [InlineData("listings/abc/file\0.png")]
    [InlineData("C:\\listings\\abc\\file.png")]
    [InlineData("single-segment.png")]
    public async Task AzureBlobStorageService_RejectsUnsafeStorageKeys(string unsafeKey)
    {
        var fakeService = new FakeBlobServiceClient();
        var service = CreateAzureService(fakeService, "iushare-media");

        Assert.Null(await service.OpenReadAsync(unsafeKey));
        await service.DeleteAsync(unsafeKey);
    }

    [Theory]
    [InlineData("", ".png")]
    [InlineData("../evil", ".png")]
    [InlineData("listings/abc", ".exe")]
    [InlineData("listings/abc", ".svg")]
    public async Task AzureBlobStorageService_SaveAsync_RejectsInvalidCategoryOrExtension(
        string categoryDirectory,
        string extension)
    {
        var fakeService = new FakeBlobServiceClient();
        var service = CreateAzureService(fakeService, "iushare-media");

        await using var stream = new MemoryStream([1, 2, 3]);
        await Assert.ThrowsAsync<ArgumentException>(
            () => service.SaveAsync(categoryDirectory, stream, extension));
    }

    [Fact]
    public async Task AzureBlobStorageService_OpenReadAsync_ReturnsNullWhenBlobDoesNotExist()
    {
        var fakeService = new FakeBlobServiceClient();
        var service = CreateAzureService(fakeService, "iushare-media");

        var stream = await service.OpenReadAsync($"listings/{Guid.NewGuid():N}/missing.png");
        Assert.Null(stream);
    }

    [Fact]
    public async Task AzureBlobStorageService_DeleteAsync_SucceedsWhenBlobDoesNotExistAndDeletesExistingBlob()
    {
        var fakeService = new FakeBlobServiceClient();
        var service = CreateAzureService(fakeService, "iushare-media");

        // Deleting a non-existent blob completes without throwing.
        await service.DeleteAsync($"listings/{Guid.NewGuid():N}/nonexistent.png");

        // Save, verify readable, delete, then verify OpenReadAsync returns null.
        var listingId = Guid.NewGuid();
        await using var stream = new MemoryStream([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
        var saved = await service.SaveAsync(MediaStoragePaths.BuildListingCategoryDirectory(listingId), stream, ".png");

        await using (var opened = await service.OpenReadAsync(saved.StorageKey))
        {
            Assert.NotNull(opened);
        }

        await service.DeleteAsync(saved.StorageKey);
        Assert.Null(await service.OpenReadAsync(saved.StorageKey));
    }

    // =========================================================================
    // Helpers & Fakes
    // =========================================================================

    private static AzureBlobStorageService CreateAzureService(
        BlobServiceClient blobServiceClient,
        string containerName) =>
        new(
            blobServiceClient,
            Microsoft.Extensions.Options.Options.Create(new StorageOptions
            {
                Provider = StorageOptions.AzureBlobProvider,
                AzureBlobConnectionString = DummyConnectionString,
                ContainerName = containerName
            }),
            NullLogger<AzureBlobStorageService>.Instance);

    private static ServiceCollection BuildConfiguredServices(
        IReadOnlyDictionary<string, string?> configValues,
        string? contentRootPath = null)
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(configValues)
            .Build();

        var services = new ServiceCollection();
        services.AddLogging();
        services.AddSingleton<IConfiguration>(config);
        services.AddSingleton<IHostEnvironment>(new StubHostEnvironment(
            "Testing",
            contentRootPath ?? Path.Combine(Path.GetTempPath(), $"iushare_host_{Guid.NewGuid():N}")));
        services.AddApplicationServices();
        return services;
    }

    private sealed class StubHostEnvironment(string environmentName, string contentRootPath) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = environmentName;
        public string ApplicationName { get; set; } = "IUShare.API";
        public string ContentRootPath { get; set; } = contentRootPath;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private sealed class NonSeekableMemoryStream(byte[] data) : MemoryStream(data)
    {
        public override bool CanSeek => false;
        public override long Length => throw new NotSupportedException();
        public override long Position
        {
            get => throw new NotSupportedException();
            set => throw new NotSupportedException();
        }
    }

    private sealed class FakeBlobServiceClient : BlobServiceClient
    {
        private readonly ConcurrentDictionary<string, FakeBlobContainerClient> _containers = new(StringComparer.Ordinal);

        public override BlobContainerClient GetBlobContainerClient(string blobContainerName) =>
            GetFakeContainer(blobContainerName);

        public FakeBlobContainerClient GetFakeContainer(string blobContainerName) =>
            _containers.GetOrAdd(blobContainerName, name => new FakeBlobContainerClient(name));
    }

    private sealed class FakeBlobContainerClient(string containerName) : BlobContainerClient
    {
        private readonly ConcurrentDictionary<string, (byte[] Data, string? ContentType)> _blobs = new(StringComparer.Ordinal);

        public override string Name => containerName;

        public PublicAccessType? LastPublicAccessType { get; private set; }

        public bool ContainerExists { get; private set; }

        public (byte[] Data, string? ContentType)? GetStoredBlob(string blobName) =>
            _blobs.TryGetValue(blobName, out var entry) ? entry : null;

        public override Task<Response<BlobContainerInfo>> CreateIfNotExistsAsync(
            PublicAccessType publicAccessType = PublicAccessType.None,
            IDictionary<string, string>? metadata = null,
            BlobContainerEncryptionScopeOptions? encryptionScopeOptions = null,
            CancellationToken cancellationToken = default)
        {
            cancellationToken.ThrowIfCancellationRequested();
            LastPublicAccessType = publicAccessType;
            ContainerExists = true;

            var info = BlobsModelFactory.BlobContainerInfo(ETag.All, DateTimeOffset.UtcNow);
            return Task.FromResult(Response.FromValue(info, new FakeResponse(201)));
        }

        public override BlobClient GetBlobClient(string blobName) =>
            new FakeBlobClient(blobName, _blobs);
    }

    private sealed class FakeBlobClient(
        string blobName,
        ConcurrentDictionary<string, (byte[] Data, string? ContentType)> blobs) : BlobClient
    {
        public override string Name => blobName;

        public override async Task<Response<BlobContentInfo>> UploadAsync(
            Stream content,
            BlobUploadOptions options,
            CancellationToken cancellationToken = default)
        {
            cancellationToken.ThrowIfCancellationRequested();

            using var ms = new MemoryStream();
            await content.CopyToAsync(ms, cancellationToken);
            blobs[blobName] = (ms.ToArray(), options?.HttpHeaders?.ContentType);

            var info = BlobsModelFactory.BlobContentInfo(ETag.All, DateTimeOffset.UtcNow, null, null, null, 0);
            return Response.FromValue(info, new FakeResponse(201));
        }

        public override Task<Stream> OpenReadAsync(
            BlobOpenReadOptions? options = null,
            CancellationToken cancellationToken = default)
        {
            cancellationToken.ThrowIfCancellationRequested();

            if (!blobs.TryGetValue(blobName, out var entry))
            {
                throw new RequestFailedException(404, "The specified blob does not exist.", "BlobNotFound", null);
            }

            Stream stream = new MemoryStream(entry.Data, writable: false);
            return Task.FromResult(stream);
        }

        public override Task<Response<bool>> DeleteIfExistsAsync(
            DeleteSnapshotsOption snapshotsOption = DeleteSnapshotsOption.None,
            BlobRequestConditions? conditions = null,
            CancellationToken cancellationToken = default)
        {
            cancellationToken.ThrowIfCancellationRequested();

            var removed = blobs.TryRemove(blobName, out _);
            return Task.FromResult(Response.FromValue(removed, new FakeResponse(removed ? 202 : 404)));
        }
    }

    private sealed class FakeResponse(int status) : Response
    {
        public override int Status => status;
        public override string ReasonPhrase => string.Empty;
        public override Stream? ContentStream { get; set; }
        public override string ClientRequestId { get; set; } = string.Empty;
        public override void Dispose() { }
        protected override bool ContainsHeader(string name) => false;
        protected override IEnumerable<HttpHeader> EnumerateHeaders() => [];
        protected override bool TryGetHeader(string name, [NotNullWhen(true)] out string? value)
        {
            value = null;
            return false;
        }
        protected override bool TryGetHeaderValues(string name, [NotNullWhen(true)] out IEnumerable<string>? values)
        {
            values = null;
            return false;
        }
    }

    private sealed class TestHostEnvironment(string environmentName) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = environmentName;
        public string ApplicationName { get; set; } = "IUShare.API";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
