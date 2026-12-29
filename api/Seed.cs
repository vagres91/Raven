// Your MEXT week (Dec 28 2026 plan): 45 min every evening, no rest day,
// plus 10 min of kanji every day. Change times here before the first run.
public static class Seed
{
    public static void Run(AppDb db)
    {
        if (db.Reminders.Any()) return;
        var at = new TimeOnly(19, 0);
        (DayOfWeek day, string subject, string title)[] week =
        [
            (DayOfWeek.Monday,    "Math",      "Khan Academy: Algebra 1"),
            (DayOfWeek.Tuesday,   "Chemistry", "Khan Academy: High school chemistry"),
            (DayOfWeek.Wednesday, "Math",      "Khan Academy: Algebra 1"),
            (DayOfWeek.Thursday,  "Biology",   "Khan Academy: High school biology"),
            (DayOfWeek.Friday,    "Math",      "Khan Academy: Algebra 1"),
            (DayOfWeek.Saturday,  "MEXT",      "Chemistry + biology review"),
            (DayOfWeek.Sunday,    "Japanese",  "Japanese + English (speaking, shadowing)"),
        ];
        foreach (var (day, subject, title) in week)
            db.Reminders.Add(new Reminder { Title = title, Subject = subject, Repeat = Repeat.Weekly,
                                            Day = day, Time = at, Minutes = 45 });

        db.Reminders.Add(new Reminder { Title = "Kanji + vocab (Anki)", Subject = "Japanese",
                                        Repeat = Repeat.Daily, Time = new TimeOnly(18, 45), Minutes = 10 });

        // One-off dates. MEXT dates follow earlier years; fix them when the 2027 notice is out.
        db.Reminders.Add(new Reminder { Title = "Check the CİMER answer from MSB", Subject = "MEXT",
                                        Repeat = Repeat.None, Date = new DateOnly(2027, 1, 19), Time = new TimeOnly(10, 0), Minutes = 10 });
        db.Reminders.Add(new Reminder { Title = "Look for the MEXT 2028 call on the Japanese embassy site", Subject = "MEXT",
                                        Repeat = Repeat.None, Date = new DateOnly(2027, 4, 1), Time = new TimeOnly(10, 0), Minutes = 15 });
        db.SaveChanges();
    }
}
