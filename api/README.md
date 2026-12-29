# Raven API

The reminders server behind Raven: a small .NET 10 web API with SQLite, plus an MCP server so
Claude can read and add reminders.

Raven for the computer builds and starts it for you (it needs the
[.NET 10 SDK](https://dotnet.microsoft.com/download)). You can also run it on its own:

```sh
cd api
Secret=your-secret dotnet run -- --urls http://0.0.0.0:5086
```

| Call | What it does |
| --- | --- |
| `GET /api/today` | Today's reminders, with which ones are done |
| `GET /api/week?date=yyyy-MM-dd` | Monday to Sunday of that week |
| `GET /api/reminders` | Every reminder rule |
| `POST /api/reminders` | Adds one (`title`, `subject`, `repeat`, `day`, `date`, `time`, `minutes`) |
| `POST /api/reminders/{id}/done?date=` | Marks it done for that day |
| `DELETE /api/reminders/{id}` | Deletes it and its history |

Every `/api` call needs the header `X-Api-Key: <Secret>`. The MCP server is at `/mcp/<Secret>`.
Reminders are kept in `reminders.db` in the folder it runs in.
