<p align="center"><img src="src/raven.svg" width="112" alt="Raven"></p>

<h1 align="center">Raven</h1>

<p align="center">Reminders for your study week, on the computer and the iPhone.</p>

Raven keeps your daily, weekly and one-off reminders, shows what's left today and how your
week went, and lets you tick things off as you go. It's part of the DotBase family, in its
own soft red.

## How it works

- **On the computer** Raven runs a small reminders server (the .NET app in [`api/`](api/)) and
  keeps your reminders there, in SQLite. The release comes with the server ready to run, so
  nothing else needs installing (a build from source needs the
  [.NET 10 SDK](https://dotnet.microsoft.com/download) instead).
- **On the iPhone** [Raven for iPhone](https://github.com/vagres91/Raven-ios) connects to that
  server over the Wi-Fi. Raven on the computer shows the address and the Secret to type in
  under **Settings → Connect your iPhone**.
- **With Claude** the server is also an MCP server. Settings has a button that copies its
  address, to add it as a custom connector.

English or Turkish, from your system language (you can change it in Settings).

## Download

Windows setup and Linux .deb: [Releases](https://github.com/vagres91/Raven/releases). Every
push to `main` builds a new release.

## Build it yourself

```sh
npm install
npm run dev      # or: npm run build
```

Needs Rust, Node and the Tauri 2 prerequisites, plus the .NET 10 SDK to run the server.
