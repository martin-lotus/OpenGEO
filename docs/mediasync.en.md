# Save your first draft with MediaSync

[Project home](../README.en.md) · [简体中文](mediasync.md)

Start with **one article and one account**. Delivery uploads the article to the selected platform’s draft folder. It does not publish the article. You can check success in both OpenGEO and the platform’s creator dashboard.

If you are starting from scratch, [start OpenGEO](../README.en.md#installation-and-startup), [create a brand and write an article](../README.en.md#your-first-geo-workflow), then check that it appears in **Publishing → Publishing queue**. Keep the workspace terminal open.

## Connect Chrome once

These instructions use MediaSync 3.3.0. The workspace includes the local bridge. You can skip the standalone MediaSync server, CLI, OpenCLI, and model configuration.

1. If the extension is already installed, skip to step 2. Otherwise download the Chrome ZIP from the Assets section of [MediaSync Releases](https://github.com/lucas4ai/MediaSync/releases). Choose the packaged extension instead of the source archive. Extract it to a permanent folder. In `chrome://extensions/`, enable Developer mode, click **Load unpacked**, and select the folder containing the packaged extension’s `manifest.json`.
2. Sign in to the target platform in the Chrome profile you plan to use. Open MediaSync, go to **设置 → 高级 → 同步桥接**, enable **CLI / MCP 连接**, and copy the token. Leave the server address blank for the default connection.
3. As a workspace administrator, open [Publishing queue](http://127.0.0.1:8787/#publishing/queue) at the default local address. Choose **Delivery settings → Connect extension**, paste the token, and connect.
4. Refresh delivery settings. Check that MediaSync shows **在线** and the workspace shows a connected extension. You will verify the platform account separately.

## Link one account

1. Sign in to a platform such as Sohu in the paired Chrome profile. **Publishing → Publishing queue** reads the extension’s account list when connected. Open **Sync browser accounts**.
2. Select the brand, check the nickname and click **Link now**. OpenGEO verifies the identity, reuses matching channels and accounts and creates missing ones. Linking sends no content. New links default to manual delivery.
3. Repeat for other platforms. Use **Check** for a pending check or **Sign in** for a signed-out platform. The extension may cache results. Use **Refresh login status** after switching accounts. **Delivery settings** shows the status of linked accounts.

Use **Link manually** to select an existing account with a custom alias. Paused resources stay paused. Manage them in **Settings → Channels & accounts**.

## Import a Markdown folder

Choose **Publishing → Publishing queue → Import Markdown folder**, select a brand and folder, then click **Import articles**. Import works offline without MediaSync and saves a local copy. It never sends an article. Check the covers in the article details, select the articles and use **Send to drafts**.

- The importer reads UTF-8 `.md` and `.markdown` files recursively, skipping hidden paths. Use a dedicated folder since README files are included. Titles come from the front matter `title`, first H1 or filename, in that order.
- Set `cover: images/main.jpg` in the opening `---` block to choose a cover. Otherwise use `story.jpg`, `story-cover.png` or `covers/story.jpg` for `story.md`. A folder containing one article can also use `cover.jpg` or `封面.png`.
- Xiaohongshu prefers `cover-3x4.jpg`. Other platforms prefer `cover-4x3.jpg`. For several articles in one folder, use names like `story-3x4.jpg` and `story-4x3.jpg`. Without a match, the first available local inline image is used. Covers are optional.
- Use inline paths such as `./images/pic.png` inside the selected folder. Limit each article to 200 KB and each PNG or JPEG to 10 MB, up to 50 MB of images per article. Errors are listed per file.
- Reimport after edits. The brand and relative path including the selected folder name identify the article. Unchanged copies are skipped. Title, body or image changes update the version. Moving or renaming a file creates a separate entry. Select the new version for delivery.

## Send and verify

1. Select one article in **Publishing queue** and click **Send to drafts**. Both workspace articles and readable local assistant drafts are eligible. Manual delivery needs no additional approval.
2. **Eligible linked accounts for the brand are selected by default.** Leave only one checked, verify the title, leave the time blank, and submit.
3. Refresh **Delivery history**. Each row groups an article version by brand and shows saved drafts out of total deliveries. Choose **View details** for individual accounts. A queued job is still pending. Once it shows **Draft saved**, open **View draft** if available or find the title in the platform’s drafts. Check the text, images, and cover. Stop here for draft-only delivery.

Keep editor links private. Only public URLs belong in publication tracking, citation counts, and follow-up tests.

## Batch delivery and scheduling

- Select articles from one brand and choose the destination accounts. Two articles and three accounts create six deliveries. The limit is 500 per batch. The same version and account binding are queued once.
- In **Delivery history**, choose **Send to more accounts** for an article version. Only linked accounts without a job for that version are preselected. Submit to save drafts immediately. To add just one account in a single click, choose **Send draft to** next to its name in **View details**. Retry failed deliveries separately under **View details**.
- Set a local date and time to schedule delivery. Keep Chrome and OpenGEO running. Overdue jobs resume when the extension reconnects.
- Choose **Enable automation** for a linked account to send future versions approved in OpenGEO for that channel. Earlier approvals and approvals given in an external assistant’s chat do not trigger delivery.
- Disabling automation affects future approvals. Cancel existing queued jobs in **Delivery history → View details → More**. Unlinking an account cancels its queued deliveries.
- A connection uses one Chrome profile. Switch platform accounts separately when needed. Changing the selected brand does not switch the browser login.

The 17 draft destinations are Zhihu, Baijiahao, WeChat Official Accounts, Xiaohongshu, Sohu, CSDN, Juejin, Weibo, Jianshu, Penguin Media, NetEase, Alibaba Cloud Developer Community, Tencent Cloud Developer Community, Baidu Developer Center, InfoQ, OSChina and SegmentFault. Live draft delivery was verified on Sohu. Support varies across platforms. The extension handles remote images. Local assistant drafts can reference PNG or JPEG files in the same output folder, for example `./pic.png`. Check image and cover handling on the destination, especially Xiaohongshu.

## Troubleshooting

| Symptom | What to do |
| --- | --- |
| Missing controls | Open Publishing queue as an administrator or operator. Only an administrator can pair the extension. After an upgrade, reinstall [workspace dependencies](../README.en.md#installation-and-startup) and restart OpenGEO. |
| Errors in Chrome or a disconnected extension | Check the live connection in Delivery settings. Chrome can retain older errors. Confirm the terminal is open and tokens match. The workspace uses port 8787 by default. The extension connects to `ws://127.0.0.1:9527`. Reopen the side panel, toggle MCP if needed, and refresh. |
| Port 9527 in use | Stop any separate MediaSync CLI or MCP server. Choose Connect extension and leave the token blank to reuse the saved value. |
| No account available | Select a brand in **Sync browser accounts**, sign in and use **Check**. Check availability on both the channel and the account. |
| Wrong or missing identity | Sign in to the creator dashboard in the correct Chrome profile and check again. Wait until you can identify the account. |
| Waiting for delivery | Check the local time, schedule, and connection. Refresh Delivery history. |
| Login check timed out before submission | Login checks do not retry automatically. Confirm the login and network connection, then retry only the failed account under **View details**. |
| Submission timed out or the result is unknown | Search the platform’s drafts by title and time first. Retry only if the draft is missing. |
| Edit link redirects or fails | Open the platform dashboard in the linked Chrome profile and look up the title. Avoid sending it again. |

## Moving to another computer

Check pending deliveries before reconnecting. The default pairing file is `apps/workbench/.local/v3.sqlite.mediasync-token`. The workspace can use `MEDIASYNC_TOKEN` when the file is absent. A database backup excludes this separate file and Chrome sessions. Sign in to the correct platform accounts, pair the new extension, and verify each brand’s bindings. Keep pairing tokens and private editor URLs out of screenshots and repositories.
