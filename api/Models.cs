using Microsoft.EntityFrameworkCore;

public enum Repeat { None, Daily, Weekly }

public class Reminder
{
    public int Id { get; set; }
    public string Title { get; set; } = "";
    public string? Subject { get; set; }      // Math, Chemistry, Biology, Japanese...
    public string? Note { get; set; }
    public Repeat Repeat { get; set; }
    public DayOfWeek? Day { get; set; }       // only for Weekly
    public DateOnly? Date { get; set; }       // only for None (one-off)
    public TimeOnly Time { get; set; }
    public int Minutes { get; set; }
}

public class Completion
{
    public int Id { get; set; }
    public int ReminderId { get; set; }
    public DateOnly Date { get; set; }
}

public class AppDb(DbContextOptions<AppDb> options) : DbContext(options)
{
    public DbSet<Reminder> Reminders => Set<Reminder>();
    public DbSet<Completion> Completions => Set<Completion>();
}

// What "today" and "week" return: one row per reminder on a given day.
public record Occurrence(int Id, DateOnly Date, TimeOnly Time, string Title,
                         string? Subject, int Minutes, string? Note, bool Done);

public record NewReminder(string Title, string? Subject, string? Note, Repeat Repeat,
                          DayOfWeek? Day, DateOnly? Date, TimeOnly Time, int Minutes);
