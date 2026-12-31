<div align="center">

<img src="assets/opengeo-logo.jpeg" alt="OpenGEO octopus logo" width="180" />

<h1>🐙 OpenGEO</h1>

<p><strong>If you don’t champion your own product, who will?</strong></p>

<p>
  <a href="https://github.com/martin-lotus/OpenGEO/stargazers"><img src="https://img.shields.io/github/stars/martin-lotus/OpenGEO?style=for-the-badge&logo=github&color=f97316&label=Star" alt="GitHub Stars" /></a>
  <a href="https://github.com/martin-lotus/OpenGEO/network/members"><img src="https://img.shields.io/github/forks/martin-lotus/OpenGEO?style=for-the-badge&logo=github&color=1d4ed8&label=Fork" alt="GitHub Forks" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-0f172a?style=for-the-badge" alt="Apache 2.0 License" /></a>
  <img src="https://img.shields.io/badge/Node.js-22.13%2B-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js 22.13+" />
  <img src="https://img.shields.io/badge/Local--First-SQLite-1d4ed8?style=for-the-badge" alt="Local-First SQLite" />
</p>

<p>
  <a href="https://github.com/martin-lotus/OpenGEO/stargazers">⭐ Star OpenGEO 🐙</a> ·
  <a href="https://github.com/martin-lotus/OpenGEO/fork">🍴 Fork</a> ·
  <a href="https://github.com/martin-lotus/OpenGEO/issues">🐞 Report Issue</a> ·
  <a href="https://github.com/martin-lotus/OpenGEO/pulls">🤝 Open a PR</a>
</p>

</div>

[简体中文](README.md) · **English** · [Русский](README.ru.md) · [Español](README.es.md)

When buyers ask ChatGPT, Google AI Overview, Gemini, Claude, Perplexity, or Grok *“who should I trust?”*, your competitors are more than happy to take the answer. **If you aren’t in AI responses, you’re handing your customers straight to them.**

**OpenGEO 🐙** is a **free, open-source, local-first** workbench for Generative Engine Optimization (GEO). Like an octopus reaching across every AI platform at once—no SaaS subscriptions, no black-box retainers. Use the AI services you already have to turn real brand knowledge into content AI models actually want to cite, and track every result transparently.

[Why OpenGEO](#why-opengeo) · [Features & screenshots](#features--screenshots) · [Installation](#installation-and-startup) · [First workflow](#your-first-geo-workflow) · [Send your first draft](docs/mediasync.en.md) · [Troubleshooting](#troubleshooting) · [Contribute](#development-and-contributions)

## Why OpenGEO

Discovery has changed: customers don’t just scroll search links anymore—they ask AI for a shortlist. Yet the GEO market is already full of expensive traps:

- **Stop paying big retainers for black boxes and filler content.** Many teams assume GEO means buying costly tools or hiring an agency to “set and forget.” Too often, that budget buys mass-produced fluff—and if an agency publishes low-grade spam under your name, it hurts your brand instead of helping it. **Real GEO starts by organizing your own verified knowledge base.**
- **You don’t need a massive budget to compete with incumbents.** AI search just reset the starting line. **Why should only deep-pocketed companies own the market?** Open-source turns a **capital barrier** into an **execution barrier**. Small teams and solo experts willing to learn and build deserve a seat at the table.
- **Stay in control of your voice, your costs, and your data.** Skip questionable middlemen and vendor lock-in. Plug in your existing model API keys, signed-in Chrome sessions, or local writing assistants. Your knowledge base, drafts, metrics, and credentials stay on your own computer—fully visible, editable, and yours to keep.

| The old way | With OpenGEO |
| --- | --- |
| Paying hefty retainers for black-box tools or agencies | Free & open source (Apache 2.0)—you only pay for the model APIs you choose |
| Guessing where money went and risking spammy content | Built from your own facts and knowledge base, reviewed by humans before publishing |
| Flying blind on mentions and competitor visibility | Capture live AI answers and citation links directly, and compare against competitors |
| Locking brand data inside someone else’s cloud | Runs locally on Node.js + SQLite—your data and API keys never leave your control |

> 🐙 **Our mission is simple**: so individuals and teams aren’t held back by starting capital or ad budgets—**through your own effort, customers find you first, and you earn your place in the market.**

Run the workspace on your own computer and use it in a browser. Built with Node.js, SQLite, and a native web frontend, it supports Simplified Chinese, English, Russian, and Spanish. No separate database server or web hosting is required.

## Features & screenshots

Stop juggling a dozen tabs, spreadsheets, and docs. Go from discovering **what customers ask and which sources AI actually cites** to publishing verified content and tracking results—all inside one local workbench. Select any screenshot to enlarge it.

| Stage | Feature | What you get |
| --- | --- | --- |
| Big picture | [Overview](#1-overview-see-visibility-and-progress-at-a-glance) | Track mention rate, organic recommendation rate, owned citation rate, trends, and platform breakdown |
| Intelligence | [AI monitoring & citation sources](#2-ai-monitoring--citation-sources-research-beats-blind-posting) | **Find the high-frequency sources AI trusts first**, then prioritize placements and close competitor gaps |
| Starting point | [Questions](#3-questions-start-from-real-buyer-prompts) | Capture real customer questions, uncover new angles, and launch monitoring or drafts |
| Foundation | [Website audit](#4-website-audit-fix-your-own-site-first) | Check GEO fundamentals, `robots.txt`, `sitemap.xml`, `llms.txt`, and retest |
| Production | [Brand profile & Content studio](#5-brand-profile--content-studio-write-from-real-facts-not-filler) | Draft, fact-check, illustrate, and review articles from verified brand knowledge |
| Distribution | [Publishing](#6-publishing-queue-drafts-safely-before-going-live) | Import Markdown folders, sync browser accounts, check duplicates, and save drafts |
| Automation | [Tasks](#7-tasks-local-writing-assistants--weekly-schedules) | Coordinate writing, sampling, and publishing with local assistants and smart scheduling |
| Control | [Settings](#8-settings-your-own-model-apis--permissions) | Bring your own API keys, test connections, and keep credentials on your machine |

### 1. Overview: see visibility and progress at a glance

See mention rate, organic recommendation rate, owned citation rate, overall recommendation rate, daily trends, and per-platform performance on a single screen—no spreadsheet juggling.

<a href="assets/screenshots/en-day-dashboard.png"><img src="assets/screenshots/en-day-dashboard.png" alt="Overview dashboard (English interface)" width="100%" /></a>

### 2. AI monitoring & citation sources: research beats blind posting

> **The biggest GEO mistake is posting everywhere blindly.** Before scattering articles across dozens of platforms, check **which domains and exact pages AI models actually cite**. Prioritizing placements on high-frequency citation sources outperforms guesswork every time.

Inside **AI monitoring → Brand performance**, **AI citation sources** reveals:

- **By domain**: answers citing each domain, brand mentions, positive recommendations, **competitor picks**, and owned citations—spot high-traffic sources where competitors dominate and you are missing.
- **By page & samples**: drill down to the exact cited URLs, inspect the live AI answers across platforms, and jump straight to drafting content from any sample.

<a href="assets/screenshots/en-day-source-analysis.png"><img src="assets/screenshots/en-day-source-analysis.png" alt="AI citation sources (English interface)" width="100%" /></a>

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Start monitoring (English interface)</strong><br />
      <a href="assets/screenshots/en-ai-monitor.png"><img src="assets/screenshots/en-ai-monitor.png" alt="Start monitoring (English interface)" width="100%" /></a><br />
      Choose Website (Chrome) or official networked APIs across ChatGPT, Claude, Google AI Overview, Gemini, Perplexity, Grok, DeepSeek, Qwen, and more.
    </td>
    <td width="50%" valign="top">
      <strong>Competitor visibility (Chinese UI)</strong><br />
      <a href="assets/screenshots/cn-night-competitors.png"><img src="assets/screenshots/cn-night-competitors.png" alt="Competitor visibility" width="100%" /></a><br />
      Compare mentions, recommendations, and recommendation gaps side by side on the same unbranded answers.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Citation samples &amp; draft trigger (Chinese UI)</strong><br />
      <a href="assets/screenshots/cn-night-source-samples.png"><img src="assets/screenshots/cn-night-source-samples.png" alt="AI citation source samples" width="100%" /></a><br />
      Verify every answer citing a page and kick off a new draft directly from the gap.
    </td>
    <td width="50%" valign="top">
      <strong>Collection &amp; answers (Chinese UI)</strong><br />
      <a href="assets/screenshots/cn-day-monitor.png"><img src="assets/screenshots/cn-day-monitor.png" alt="Collection and answers" width="100%" /></a><br />
      Track progress, retry failed items, and review uncertain answers manually.
    </td>
  </tr>
</table>

### 3. Questions: start from real buyer prompts

Collect buyer questions, organize them by group and status, import/export lists, and turn any question straight into a draft or a monitoring batch.

<a href="assets/screenshots/cn-questions.png"><img src="assets/screenshots/cn-questions.png" alt="Questions (Chinese UI)" width="100%" /></a>

### 4. Website audit: fix your own site first

Audit any public URL for GEO fundamentals, structured data, content structure, meta signals, `robots.txt`, `sitemap.xml`, and `llms.txt`—with rule-only checks or optional AI recommendations.

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Audit input &amp; history (Chinese UI)</strong><br />
      <a href="assets/screenshots/cn-day-website-check.png"><img src="assets/screenshots/cn-day-website-check.png" alt="Website audit" width="100%" /></a>
    </td>
    <td width="50%" valign="top">
      <strong>Detailed audit report (Chinese UI)</strong><br />
      <a href="assets/screenshots/cn-night-website-report.png"><img src="assets/screenshots/cn-night-website-report.png" alt="Website audit report" width="100%" /></a>
    </td>
  </tr>
</table>

### 5. Brand profile & Content studio: write from real facts, not filler

Maintain brand facts, local knowledge bases, writing templates, and authorized image assets in **Brand profile**, then draft, review, verify, and illustrate articles in **Content studio**.

<a href="assets/screenshots/cn-night-brand-profile.png"><img src="assets/screenshots/cn-night-brand-profile.png" alt="Brand profile (Chinese UI)" width="100%" /></a>

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Article queue (Chinese UI)</strong><br />
      <a href="assets/screenshots/cn-night-content-studio.png"><img src="assets/screenshots/cn-night-content-studio.png" alt="Content studio" width="100%" /></a>
    </td>
    <td width="50%" valign="top">
      <strong>Article review &amp; preview (Chinese UI)</strong><br />
      <a href="assets/screenshots/cn-night-article-detail.png"><img src="assets/screenshots/cn-night-article-detail.png" alt="Article detail" width="100%" /></a>
    </td>
  </tr>
</table>

### 6. Publishing: queue drafts safely before going live

Import Markdown folders, sync signed-in platform accounts via MediaSync, flag near-duplicate content within 90 days, and send drafts to platform draft boxes—never skipping human review.

<a href="assets/screenshots/cn-night-publish.png"><img src="assets/screenshots/cn-night-publish.png" alt="Publishing center (Chinese UI)" width="100%" /></a>

### 7. Tasks: local writing assistants & weekly schedules

Connect local clients (WorkBuddy, TRAE, Kimi Code, Claude Code, Antigravity, OpenCode), schedule weekly writing batches, and control concurrency and daily API quotas with smart scheduling.

<a href="assets/screenshots/cn-day-task.png"><img src="assets/screenshots/cn-day-task.png" alt="Tasks (Chinese UI)" width="100%" /></a>

### 8. Settings: your own model APIs & permissions

Configure OpenAI, Gemini, Claude, Grok, Perplexity, DeepSeek, Qwen, Doubao, GLM, Hunyuan, MiniMax, or any OpenAI-compatible HTTPS endpoint, test connections live, and manage workspace roles. Keys stay strictly on your machine.

<a href="assets/screenshots/en-day-settings.png"><img src="assets/screenshots/en-day-settings.png" alt="Settings (English interface)" width="100%" /></a>

<details>
<summary>Dark mode &amp; more views</summary>

Choose **Light mode**, **Dark mode**, or the system preference under **Appearance** in the account menu at the bottom of the sidebar.

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Overview (dark mode, Chinese UI)</strong><br />
      <a href="assets/screenshots/cn-night-dashboard.png"><img src="assets/screenshots/cn-night-dashboard.png" alt="Overview (dark mode)" width="100%" /></a>
    </td>
    <td width="50%" valign="top">
      <strong>Add model API (dark mode, Chinese UI)</strong><br />
      <a href="assets/screenshots/cn-night-add-api.png"><img src="assets/screenshots/cn-night-add-api.png" alt="Add model API (dark mode)" width="100%" /></a>
    </td>
  </tr>
</table>

[All screenshots](assets/screenshots)

</details>

## Installation and startup

No cloud server. No database setup. If you have Node.js installed, your own GEO workbench is just minutes away.

### 1. Download the project

On the GitHub repository page, click **Code → Download ZIP**. Extract the archive to a folder you can easily find.

If you already have [Git](https://git-scm.com/downloads) installed, copy the repository's address from **Code → HTTPS**, replace `YOUR_REPOSITORY_URL` below with the copied URL, and run these commands.

```sh
git clone "YOUR_REPOSITORY_URL" OpenGEO
cd OpenGEO
```

Throughout this guide, the project root means the folder containing this README, `package.json`, and the `apps` folder.

### 2. Install Node.js

Visit the [official Node.js download page](https://nodejs.org/en/download) and select an **LTS version (22.13 or newer)** for your operating system. The installer also includes npm.

- On Mac, download the macOS installer (.pkg) for your Apple Silicon or Intel processor, then open it and follow the prompts.
- On Windows, download the Windows installer (.msi) for your system architecture and follow the default installation options.

After installation, reopen Terminal or PowerShell and check your environment.

```sh
node --version
npm --version
node -e "require('node:sqlite'); console.log('SQLite OK')"
```

If Windows PowerShell blocks npm scripts, use `npm.cmd --version` in place of `npm --version`. You should see the Node and npm version numbers and `SQLite OK`.

### 3. Start on macOS

Open Terminal and navigate to the project root. If you do not know the folder path, type `cd ` (including the trailing space), drag the project folder from Finder into Terminal, and press Return.

Run these commands in order.

```sh
npm --prefix apps/workbench ci --ignore-scripts --no-audit --no-fund
npm run local
```

Once the dependencies are installed, the workspace starts and opens your default browser automatically.

On subsequent visits, you can also double-click **start-workbench.command** in Finder. If macOS reports a permission issue, use `npm run local` in Terminal.

### 4. Start on Windows (PowerShell)

Open the extracted project root in File Explorer. Make sure you can see `README.md` and `package.json`. Click the address bar, type `powershell`, and press Enter. PowerShell opens in that folder.

Run these commands in order.

```powershell
npm.cmd --prefix apps/workbench ci --ignore-scripts --no-audit --no-fund
npm.cmd run local
```

When the terminal displays `Open in your browser`, copy the full URL on that line into your browser's address bar. The first-run URL contains a one-time administrator setup credential. Include the entire address, including the part after `#setup=`.

Using `npm.cmd` avoids PowerShell's script execution policy restriction. On future visits, you only need the second command.

### 5. Create your account and open the workspace

1. On your first visit, choose your interface language from the menu at the top of the setup page. Enter your own username and password (12–256 characters) on the administrator setup page. Confirm the password.
2. The workspace starts empty by default. To try the sample data, select the option to import historical brands and candidate questions.
3. Create the administrator account, then sign in with the new credentials.
4. Choose 简体中文, English, Русский, or Español on the login page. English, Russian, and Spanish share international monitoring platforms and publishing presets. After signing in, you can also change the language and appearance by opening your account menu at the bottom of the sidebar.

For everyday use, open [http://127.0.0.1:8787](http://127.0.0.1:8787/)

Keep the terminal window running while you use the workspace. Closing the browser will leave the service running. Press `Ctrl+C` in the startup terminal when you are finished. You can use the same account and business data the next time you start the workspace.

The launcher supports manual opening of the setup URL on Windows. The main project has been developed and tested on macOS. Full Windows and individual browser collector testing on a Windows machine is still pending.

## Your first GEO workflow

Don’t wait for the “perfect” plan. Start with **one brand and one real customer question** today 🐙. See how AI currently talks about you—then put in the work to earn a better answer.

After signing in, open **Get started with GEO** in **Overview** to see your brand’s progress and next step.

1. **Create a brand.** Go to **Brand profiles → Add brand**. Enter your brand name, website, products, and services. Add verified facts, sources, FAQs, and local knowledge files as needed. **The stronger your facts, the stronger your content—and the more reason AI has to cite you.**
2. **Add a customer question.** Open **Questions**, add a question a potential customer might ask an AI assistant, or use keyword expansion and question research. Save selected questions to the question library and activate them. For example, “How should a small business choose CRM software?”
3. **Audit your website.** Open **Website audit**, select your brand's website or enter a public page URL, and click **Start audit**. Review the rule-based score, recommendations, and repeat-audit results. You can turn off AI suggestions and run the rule-based audit directly.
4. **Monitor AI visibility.** After configuring a model API or browser collection as described below, go to **AI monitoring → Start monitoring**. Select one question, one platform, and one round. Check progress and original answers in **Collection & answers**, then view metrics and questions to improve in **Brand performance**.
5. **Write and review an article.** Start from a saved question in **Questions**, choose an article type, then create a draft with a model, manually, or with a local writing assistant. Use **Content studio** to verify facts, edit the article, and review versions.
6. **Publish and track results.** Configure your own publishing resources under **Settings → Channels & accounts**. Manage publishing tasks and public links in **Publishing**. Before publishing through an external client, configure the relevant account and permissions, and approve the article and publishing destination.

In **Brand performance → AI citation sources**, group by domain or page and filter by platform, question version or brand mentions. Open a sample to check its links and answer or start writing. Coverage counts distinct citing answers out of valid answers. Mentions and recommendations use only unbranded questions. Published links belong to the article or registration brand. Website hosts also include the parent brand.

### Smart scheduling and the image library

- **Task center → Task queue → Smart scheduling** shows model usage and cooldowns. Administrators can set global and per-model concurrency (defaults 6 and 2), a default daily limit and individual overrides. Requests count by provider and model ID, including failures. Limits default to unlimited and reset at midnight Taipei time. Connection probes, browser sampling and external writing clients are excluded. After HTTP 429, API monitoring requeues the unit and honors Retry-After or uses exponential backoff starting at 30 seconds. Interactive requests wait up to 60 seconds. If draft delivery is uncertain, check the target account and confirm the draft is missing before retrying.
- **Brand profiles → More → Image library** stores licensed JPEG and PNG images up to 5 MiB and 20 megapixels each. Record a description, matching tags and the permission source. Disabling an image keeps historical versions readable.
- **Content studio → Articles → More → Smart illustrations** matches licensed images locally against titles, headings and paragraphs. Preview, change or remove suggestions before saving a new draft for review. Administrators can enable automatic placement for new articles without images. This is off by default, with a default maximum of three images. Markdown downloads embed images. Manual publishing offers separate image downloads.

### Competitors, prompt tests and duplicate checks

- **Brand performance → Competitor visibility** compares organic answers with explicit ratings for both brands. Filter by platform and open the underlying answers, daily rates, ranks and frequently cited domains. Confirm suggested competitors before adding them to your brand profile.
- **Brand profiles → Writing templates → More → Edit and test** lets administrators preview unsaved edits using an active question and a selected model. Comparing versions generates two drafts and can incur charges. Testing creates no articles or tasks. Saving the form activates the changes.
- **Publishing → Queue** checks the same brand and channel over the past 90 days and compares articles within scheduled batches. It flags normalized character trigram similarity of at least 85%. Records without text are checked only by title or article identity. Review the risk before proceeding.

## Environment, dependencies, and extensions

The basic workspace requires Node.js, npm, and a web browser. SQLite is included with Node.js. Install additional components when you need the associated capabilities.

| Optional component | When you need it |
| --- | --- |
| Model API key | AI-assisted question research, writing, answer evaluation, AI website suggestions, and supported official web-search API monitoring |
| Chrome + OpenCLI browser extension and CLI | Collecting answers from actual AI websites |
| Chrome + [MediaSync](docs/mediasync.en.md) | Save drafts to signed-in accounts immediately, on a schedule, or after approval in OpenGEO |
| Python 3.10+ | Preflight checks and analysis reports for some browser collectors |
| Claude Code, OpenCode, Antigravity, TRAE, Kimi Code, or WorkBuddy | Local file collaboration, scheduled writing, and authorized publishing tasks |

### Send your first draft (optional)

For local articles, choose **Publishing → Publishing queue → [Import Markdown folder](docs/mediasync.en.md#import-a-markdown-folder)**. Choose a brand and folder. OpenGEO reads subfolders and matches covers automatically.

If you already have a brand and an article, you can start here. You only need the workspace and the Chrome extension.

1. [Install MediaSync](docs/mediasync.en.md) and enable **CLI / MCP** in the extension’s advanced settings. As an administrator, paste the token into **Publishing → Publishing queue → Delivery settings → Connect extension**.
2. Sign in to the platform in Chrome. Open **Publishing queue → Sync browser accounts**, select a brand, verify the nickname and click **Link now**. Channels and accounts are reused or created automatically. Refresh login status after switching accounts.
3. Select one article in **Publishing queue** and click **Send to drafts**. Eligible linked accounts for that brand are selected by default. Keep just one for your first test and leave the schedule blank. Open **Delivery history → View details**, then check the title in the platform’s drafts. Use **Send to more accounts** to add destinations for this version.

Manual delivery needs no extra approval and does not publish the article. See the [MediaSync guide](docs/mediasync.en.md) for scheduling, automatic delivery, and retries.

### Configure a model API (optional)

If you want AI-generated content or automatic answer evaluation, configure a default model first.

1. Obtain your own API key, model ID, and endpoint from your model provider's official platform.
2. Sign in as an administrator and open **Settings → System settings → Add model API**.
3. Select the provider and enter the model ID, API key, and Base URL (an HTTPS address without `/chat/completions`). Use the model and address available in your provider account.
4. Click **Test connection** and save after the test succeeds. The first model added becomes the default automatically. You can change the default from the model list.

**Supported model APIs**

- OpenAI, Google Gemini, Anthropic Claude, xAI Grok, and Perplexity.
- DeepSeek, Qwen (Alibaba Cloud Model Studio), Kimi (Moonshot AI), MiniMax, Zhipu GLM, Tencent Hunyuan, and Doubao (Volcengine).
- Custom OpenAI-compatible Chat Completions APIs, including your own HTTPS API gateway.

For example, to use an OpenAI account, select OpenAI, keep the prefilled Base URL `https://api.openai.com/v1`, and enter a model ID available to your account and your API key. For Google Gemini, select Gemini and use the OpenAI-compatible endpoint prefilled in the form (`https://generativelanguage.googleapis.com/v1beta/openai`). You can also choose DeepSeek or a custom compatible provider.

A connection test sends a real request and may use a small amount of your quota.

Credentials are stored locally in `config/.models.local.json`. Existing installations may also use `config/.env.local`. See the [configuration guide](config/README.md) and [model integration notes](apps/workbench/docs/model-config.md).

### Configure AI monitoring (optional)

The workspace offers two collection methods.

- **Official web-search API** — add the model configuration for your target platform in System settings and enable the appropriate web-search capability in your provider account. In **AI monitoring → Start monitoring**, select the official API method, platforms, and questions. Availability depends on the provider, account, and model. Requests may incur charges.
- **Live website (Chrome)** — collect actual website answers using the AI websites you are signed in to in Chrome. Follow the browser setup below.

Follow these steps to set up browser collection.

1. Install [Google Chrome](https://www.google.com/chrome/).
2. Install the [OpenCLI browser extension](https://chromewebstore.google.com/detail/opencli/ildkmabpimmkaediidaifkhjpohdnifk) in Chrome, then sign in to the AI websites you want to monitor.
3. Install the pinned OpenCLI CLI (2.0.3) from the project root.

   **macOS Terminal**

   ```sh
   npm --prefix apps/workbench/src/web-sampling ci --ignore-scripts --no-audit --no-fund
   ```

   **Windows PowerShell**

   ```powershell
   npm.cmd --prefix apps/workbench/src/web-sampling ci --ignore-scripts --no-audit --no-fund
   ```

4. Some platform preflight checks require Python 3.10+. Install it from the [Python website](https://www.python.org/downloads/). Check with `python3 --version` on Mac or `python --version` on Windows. Some upstream checks also require the `python3` command to be available.
5. Restart the workspace, go to **AI monitoring → Collection & answers → Check browser**, and confirm the Chrome extension is connected to the daemon. If you use multiple Chrome profiles, choose the appropriate one in **Monitoring settings**.
6. Begin with one question, one platform, and one collection round. Confirm that the answer and visible citation links are returned. Keep the relevant browser pages available during collection.

OpenGEO supports website monitoring across ChatGPT, Google AI Overview, Gemini, Claude, Perplexity, Grok, DeepSeek, Qwen, Dola, and Copilot in the international workspace. Official web-search API monitoring is available for ChatGPT (OpenAI), Gemini, Claude, Perplexity, Grok, DeepSeek, and Qwen. Google AI Overview, Dola, and Copilot use browser collection.

Collection depends on platform capabilities, account access, website changes, and regional availability. Some upstream collectors and browser login flows still require Windows verification. You can start with a supported official web-search API on Windows.

Website and API collection records retain their respective sources. The default model can evaluate monitored answers. Samples that cannot be evaluated automatically can be reviewed manually. For detailed environment checks, platform notes, and troubleshooting, refer to the [web sampling guide](apps/workbench/src/web-sampling/README.md).

### Connect a local writing assistant (optional)

Follow these steps to run GEO tasks through your own AI writing or coding client.

1. Install and sign in to a client with local file and terminal access, such as Claude Code, OpenCode, Antigravity, TRAE, Kimi Code, or WorkBuddy.
2. In OpenGEO, open **Tasks → Local writing assistant**, choose your client, and click **Get connection instructions**.
3. In your client, open the local working directory shown in the workspace (the default is `apps/workbench/.local/workbuddy/`). Copy and follow the connection prompt. Set up scheduled scanning in your client if needed.
4. Start an article from a customer question and select the local writing assistant. The client reads the task, template, and knowledge files, then can return the completed draft to the workspace automatically.
5. For recurring writing, use the weekly writing section in **Tasks** to set the schedule, time, and publishing arrangements. The client follows the task instructions, with human review before publishing.

The integration works through a file queue on your own computer and does not require a separate WorkBuddy API. Automation requires the workspace and the appropriate client environment to be available. Publishing depends on the client's browser tools, active platform logins, and authorization. Actual writing, human review, and platform publishing still need to be verified with your chosen client and accounts.

See the [local writing assistant integration](apps/workbench/docs/local-executor.md) and [weekly writing workflow](apps/workbench/docs/weekly-workbuddy.md) for more details.

## Data, backups, and upgrades

The default data directory is **`apps/workbench/.local/`** under the project root. The main database is `v3.sqlite`. Model credentials are stored in `config/.models.local.json` or `config/.env.local`. External knowledge files, client configuration, and Chrome sessions should also be kept in their respective locations.

If you use MediaSync, check pending deliveries before moving. Due jobs resume on reconnection. [Pair the extension again](docs/mediasync.en.md) and check the signed-in accounts on the new computer.

Before upgrading or moving to a new computer, stop writing scans and collection tasks, shut down the workspace, and privately back up the database, file queues, attachments, configuration, and required knowledge files. From the project root, create a database backup with the following command.

```sh
node apps/workbench/src/maintenance.mjs backup apps/workbench/.local/v3.sqlite apps/workbench/.local/backups/geo-backup.sqlite
```

Choose a new destination filename for each backup. Restore to a new destination path to preserve your original database.

```sh
node apps/workbench/src/maintenance.mjs restore-new apps/workbench/.local/backups/geo-backup.sqlite apps/workbench/.local/restored.sqlite
```

After updating the source code, rerun the basic dependency installation command and start the workspace. If you use browser collection, reinstall its module dependencies as well. When updating via ZIP, migrate your existing local data and configuration to the corresponding locations. See the [backup and restore guide](apps/workbench/README.md#备份恢复) and [local writing assistant migration guide](apps/workbench/docs/local-executor.md#迁移已有安装).

Keep business data, API keys, sessions, and private knowledge files on your own computer or in your private backup. The GitHub source repository cannot replace a backup of your business data. By default, the workspace listens only on the local loopback address for local use.

## Troubleshooting

| Problem | What to do |
| --- | --- |
| `node` or `npm` is not found | Install Node.js 22.13+ and reopen your terminal to check the versions. Use `npm.cmd` on Windows |
| `node:sqlite` is unavailable | Upgrade Node.js to the required version |
| MediaSync shows Errors or waits for a connection | Check Delivery settings and local port 9527. A platform login timeout can affect a single account. See [MediaSync troubleshooting](docs/mediasync.en.md#troubleshooting) |
| A dependency such as `parse5` is missing | Return to the project root and rerun the basic dependency installation command for your operating system |
| The browser does not open on macOS | If the service has exited, run `GEO_LOCAL_NO_OPEN=1 npm run local` from the project root and copy the full URL printed in the terminal |
| The browser does not open automatically on Windows | Copy the full URL after `Open in your browser` from your terminal |
| The first-run setup page is unavailable | Use the complete one-time setup URL. If you closed that page, stop and restart the service to obtain a new URL |
| Port 8787 is in use | Check whether the workspace is already running. If another application uses the port, use the alternate-port commands below |
| Model connection fails | Check the API key, Base URL, model ID, quota, and network in System settings, then rerun the connection test |
| Browser is disconnected or collection fails | Check Chrome, the OpenCLI extension, project CLI dependencies, and website login. Run the browser check again and test one platform first |
| A writing task remains queued | Check that your local assistant has opened the workspace's queue directory and is running the connection instructions or scheduled scans |

If the default port is unavailable, use port 8788. Stop any existing workspace service using the same database before running these commands.

**macOS**

```sh
GEO_PORT=8788 npm run local
```

**Windows PowerShell**

```powershell
$env:GEO_PORT = "8788"
npm.cmd run local
```

Open the workspace using the URL supplied at startup. To restore the default port in your current PowerShell session, run `Remove-Item Env:GEO_PORT`.

## Development and contributions

**AI platforms change every week—small teams and independent experts still deserve to be found.** 🐙

Closed tools have no incentive to keep the playing field free. Open source does. Whether or not you write code, your contribution helps keep GEO open to everyone willing to put in the work:

- **Star this repository ⭐** so more founders, creators, and lean teams discover our open-source octopus 🐙—a transparent alternative to black-box retainers.
- **Share real-world testing**, especially on Windows machines, regional login flows, or whenever an AI platform changes its layout.
- **Send PRs for code, collectors, docs, or translations**—every improvement makes the workbench sharper for the whole community.

<p>
  <a href="https://github.com/martin-lotus/OpenGEO/stargazers"><img src="https://img.shields.io/github/stars/martin-lotus/OpenGEO?style=social" alt="Star OpenGEO" /></a>
  &nbsp;
  <a href="https://github.com/martin-lotus/OpenGEO/fork"><img src="https://img.shields.io/github/forks/martin-lotus/OpenGEO?style=social" alt="Fork OpenGEO" /></a>
  &nbsp;
  <a href="https://github.com/martin-lotus/OpenGEO/issues"><img src="https://img.shields.io/github/issues/martin-lotus/OpenGEO?style=social" alt="Open Issues" /></a>
</p>

When opening a pull request, describe what you changed and how you verified it. For interface or translation changes, identify the affected screens. Use GitHub Issues to report bugs or propose ideas—for bug reports, include your operating system, Node.js version, interface language, steps to reproduce, expected and actual behavior, and any relevant error messages with private information removed.

Run layout checks and isolated tests from the project root.

```sh
npm test
```

On Windows, use `npm.cmd test`. Install the basic dependencies first, along with the browser collection module dependencies for tests that require them.

Further documentation (mostly in Chinese)

- [Workspace development and operations](apps/workbench/README.md)
- [Website audit](apps/workbench/docs/website-diagnostics.md)
- [Customer questions and intent expansion](apps/workbench/docs/f02-workspace.md)
- [Content creation and optimization](apps/workbench/docs/native-editorial.md)
- [Workspace UI guidelines](docs/uiux-redesign/workbench-ui.md)
- [Current acceptance and integration status](apps/workbench/docs/acceptance.md)
- [Repository structure](docs/directory-structure.md)

## Contact

For questions, feedback, or collaboration, reach out via email: [ant68451271@gmail.com](mailto:ant68451271@gmail.com).

## License

This project is licensed under the [Apache License 2.0](LICENSE).

## Sponsor

果冻科技 (Jellytech)

## Special thanks

姚金刚, 光头牛哥, 余俊
