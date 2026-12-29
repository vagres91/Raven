using System.ComponentModel;
using ModelContextProtocol.Server;

[McpServerToolType]
public class ReminderTools(ReminderService svc)
{
    static DateOnly Pick(string? date) => date is null ? ReminderService.Today() : DateOnly.Parse(date);

    [McpServerTool(Name = "get_today", ReadOnly = true)]
    [Description("Today's study reminders (Istanbul time), with which ones are done.")]
    public Task<List<Occurrence>> GetToday() => svc.ForDay(ReminderService.Today());

    [McpServerTool(Name = "get_day", ReadOnly = true)]
    [Description("Reminders for one day.")]
    public Task<List<Occurrence>> GetDay([Description("Date as yyyy-MM-dd")] string date)
        => svc.ForDay(DateOnly.Parse(date));

    [McpServerTool(Name = "get_week", ReadOnly = true)]
    [Description("Monday-to-Sunday week of reminders with done flags. Use it to report MEXT study progress.")]
    public Task<List<Occurrence>> GetWeek([Description("Any date in the week, yyyy-MM-dd. Empty = this week.")] string? date = null)
        => svc.ForWeek(Pick(date));

    [McpServerTool(Name = "list_reminders", ReadOnly = true)]
    [Description("Every reminder rule (daily, weekly and one-off).")]
    public Task<List<Reminder>> List() => svc.All();

    [McpServerTool(Name = "add_reminder")]
    [Description("Add a reminder. Repeat: None (needs date), Daily, or Weekly (needs day).")]
    public Task<Reminder> Add(
        [Description("Short title, e.g. 'Khan Academy: Algebra 1'")] string title,
        [Description("Time of day, HH:mm, Istanbul time")] string time,
        [Description("None, Daily or Weekly")] Repeat repeat,
        [Description("For Weekly: Monday..Sunday")] DayOfWeek? day = null,
        [Description("For None: yyyy-MM-dd")] string? date = null,
        [Description("Math, Chemistry, Biology, Japanese, English or MEXT")] string? subject = null,
        [Description("Planned minutes")] int minutes = 45,
        string? note = null)
        => svc.Add(new NewReminder(title, subject, note, repeat, day,
                   date is null ? null : DateOnly.Parse(date), TimeOnly.Parse(time), minutes));

    [McpServerTool(Name = "complete_reminder")]
    [Description("Mark a reminder done for a day (today if no date).")]
    public async Task<string> Complete(int id, [Description("yyyy-MM-dd, empty = today")] string? date = null)
        => await svc.MarkDone(id, Pick(date)) ? "done" : "no reminder with that id";

    [McpServerTool(Name = "delete_reminder", Destructive = true)]
    [Description("Delete a reminder rule and its history.")]
    public async Task<string> Delete(int id)
        => await svc.Delete(id) ? "deleted" : "no reminder with that id";
}
