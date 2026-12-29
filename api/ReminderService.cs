using Microsoft.EntityFrameworkCore;

public class ReminderService(AppDb db)
{
    static readonly TimeZoneInfo Tz = TimeZoneInfo.FindSystemTimeZoneById("Europe/Istanbul");

    public static DateOnly Today() =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(DateTime.UtcNow, Tz));

    static bool FallsOn(Reminder r, DateOnly d) => r.Repeat switch
    {
        Repeat.Daily  => true,
        Repeat.Weekly => r.Day == d.DayOfWeek,
        _             => r.Date == d,
    };

    public Task<List<Reminder>> All() => db.Reminders.OrderBy(r => r.Id).ToListAsync();

    public async Task<List<Occurrence>> ForDay(DateOnly d)
    {
        var all = await db.Reminders.ToListAsync();
        var done = await db.Completions.Where(c => c.Date == d)
                                       .Select(c => c.ReminderId).ToListAsync();
        return all.Where(r => FallsOn(r, d))
                  .OrderBy(r => r.Time)
                  .Select(r => new Occurrence(r.Id, d, r.Time, r.Title, r.Subject,
                                              r.Minutes, r.Note, done.Contains(r.Id)))
                  .ToList();
    }

    public async Task<List<Occurrence>> ForWeek(DateOnly anyDay)
    {
        // Week runs Monday to Sunday.
        var monday = anyDay.AddDays(-(((int)anyDay.DayOfWeek + 6) % 7));
        var list = new List<Occurrence>();
        for (var i = 0; i < 7; i++) list.AddRange(await ForDay(monday.AddDays(i)));
        return list;
    }

    public async Task<Reminder> Add(NewReminder n)
    {
        var r = new Reminder
        {
            Title = n.Title, Subject = n.Subject, Note = n.Note, Repeat = n.Repeat,
            Day = n.Day, Date = n.Date, Time = n.Time, Minutes = n.Minutes,
        };
        db.Reminders.Add(r);
        await db.SaveChangesAsync();
        return r;
    }

    public async Task<bool> MarkDone(int id, DateOnly d)
    {
        if (!await db.Reminders.AnyAsync(r => r.Id == id)) return false;
        if (!await db.Completions.AnyAsync(c => c.ReminderId == id && c.Date == d))
        {
            db.Completions.Add(new Completion { ReminderId = id, Date = d });
            await db.SaveChangesAsync();
        }
        return true;
    }

    public async Task<bool> Delete(int id)
    {
        var r = await db.Reminders.FindAsync(id);
        if (r is null) return false;
        db.Completions.RemoveRange(db.Completions.Where(c => c.ReminderId == id));
        db.Reminders.Remove(r);
        await db.SaveChangesAsync();
        return true;
    }
}
