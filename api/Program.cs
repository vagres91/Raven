using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// One secret for both the API key and the MCP path. Set it with:
//   dotnet user-secrets set Secret "<long random string>"   (or env var Secret=...)
var secret = builder.Configuration["Secret"]
    ?? throw new InvalidOperationException("Set the Secret config value first.");

builder.Services.AddDbContext<AppDb>(o => o.UseSqlite("Data Source=reminders.db"));
builder.Services.AddScoped<ReminderService>();
builder.Services.ConfigureHttpJsonOptions(o =>
    o.SerializerOptions.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter()));
builder.Services.AddMcpServer()
    .WithHttpTransport()          // stateless by default in SDK 2.x
    .WithTools<ReminderTools>();

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDb>();
    db.Database.EnsureCreated();
    Seed.Run(db);
}

// ---- Web API (for your own app's UI). Needs header X-Api-Key: <secret> ----
var api = app.MapGroup("/api").AddEndpointFilter(async (ctx, next) =>
    ctx.HttpContext.Request.Headers["X-Api-Key"] == secret
        ? await next(ctx) : Results.Unauthorized());

api.MapGet("/reminders", (ReminderService s) => s.All());
api.MapPost("/reminders", async (NewReminder n, ReminderService s) =>
{
    var r = await s.Add(n);
    return Results.Created($"/api/reminders/{r.Id}", r);
});
api.MapDelete("/reminders/{id:int}", async (int id, ReminderService s) =>
    await s.Delete(id) ? Results.NoContent() : Results.NotFound());
api.MapPost("/reminders/{id:int}/done", async (int id, DateOnly? date, ReminderService s) =>
    await s.MarkDone(id, date ?? ReminderService.Today()) ? Results.NoContent() : Results.NotFound());
api.MapGet("/today", (ReminderService s) => s.ForDay(ReminderService.Today()));
api.MapGet("/week", (DateOnly? date, ReminderService s) => s.ForWeek(date ?? ReminderService.Today()));

// ---- MCP server for Claude. The secret is part of the address. ----
app.MapMcp($"/mcp/{secret}");

app.Run();
