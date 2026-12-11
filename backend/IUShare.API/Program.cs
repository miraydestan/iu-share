using IUShare.API.Extensions;
using IUShare.API.Hubs;
using IUShare.API.Middleware;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddApiServices(builder.Configuration, builder.Environment);
builder.Services.AddAuthenticationFoundation();
builder.Services.AddApplicationServices();
builder.Services.AddDatabase(builder.Configuration);

var app = builder.Build();

if (ServiceCollectionExtensions.HasConfiguredTrustedProxies(builder.Configuration))
{
    app.UseForwardedHeaders();
}

app.UseMiddleware<GlobalExceptionMiddleware>();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.UseSwaggerUI(options =>
    {
        options.SwaggerEndpoint("/openapi/v1.json", "IUShare API v1");
    });
}

app.UseHttpsRedirection();
app.UseCors(ServiceCollectionExtensions.CorsPolicyName);
app.UseAuthentication();
app.UseRateLimiter();
app.UseAuthorization();

app.MapControllers();
app.MapHub<ChatHub>(ChatHub.HubRoute);

app.Run();

public partial class Program;
