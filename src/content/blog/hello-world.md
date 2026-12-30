---
title: "Killing the Event Photo Dump (and Starting a Tech Blog)"
description: "Why I tore out a whole Turso + R2 + Google OAuth CMS just to write Markdown files and yap about tech."
pubDate: 2026-12-30
tags: ["astro", "architecture", "meta"]
---

For a while, `/blog` on this site was a full-blown **Event Archive**—backed by Turso, Cloudflare R2, bulk image processing, people-tagging, and a Google OAuth admin dashboard.

It was a fun engineering exercise, but maintaining it after every single event turned into a chore. Uploading, sorting, and tagging dozens of photos every time I went somewhere meant I barely wanted to touch it.

## What changed

Instead of running a custom CMS for photo dumps, `/blog` is now just **Markdown files in Git** powered by Astro Content Collections:

- **Zero database** — no Turso, no migrations, no admin login.
- **Zero media pipeline** — just clean text, code blocks, and thoughts.
- **Version-controlled** — write a `.md` file in `src/content/blog/`, push, and deploy.

```ts
// All it takes to add a post now:
// src/content/blog/my-next-rant.md
export const mood = "just yapping about tech";
```

Expect notes on cloud architecture, web dev experiments, campus org tooling, and whatever else I'm tinkering with.
