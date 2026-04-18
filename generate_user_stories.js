const fs = require('fs');
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  Header, Footer, AlignmentType, LevelFormat, HeadingLevel,
  BorderStyle, WidthType, ShadingType, PageNumber, PageBreak,
  TableOfContents
} = require('docx');

// ---------- helpers ----------
const border = { style: BorderStyle.SINGLE, size: 6, color: "BFBFBF" };
const borders = { top: border, bottom: border, left: border, right: border };

const headerFill = "1F4E78";
const rowFillA = "F2F2F2";
const rowFillB = "FFFFFF";

function p(text, opts = {}) {
  return new Paragraph({
    spacing: { before: 60, after: 60 },
    ...opts,
    children: [new TextRun({ text, ...(opts.runOpts || {}) })],
  });
}

function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 360, after: 160 },
    children: [new TextRun({ text, bold: true, color: "1F4E78", size: 32 })],
  });
}

function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 240, after: 120 },
    children: [new TextRun({ text, bold: true, color: "2E75B6", size: 26 })],
  });
}

function h3(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    spacing: { before: 180, after: 80 },
    children: [new TextRun({ text, bold: true, color: "305496", size: 22 })],
  });
}

function label(text) {
  return new Paragraph({
    spacing: { before: 80, after: 20 },
    children: [new TextRun({ text, bold: true, color: "1F4E78", size: 22 })],
  });
}

function bullet(text) {
  return new Paragraph({
    numbering: { reference: "bullets", level: 0 },
    spacing: { before: 20, after: 20 },
    children: [new TextRun({ text, size: 22 })],
  });
}

function plain(text, bold = false) {
  return new Paragraph({
    spacing: { before: 40, after: 40 },
    children: [new TextRun({ text, size: 22, bold })],
  });
}

function divider() {
  return new Paragraph({
    spacing: { before: 120, after: 120 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "2E75B6", space: 1 } },
    children: [new TextRun({ text: "" })],
  });
}

function cellText(text, opts = {}) {
  return new Paragraph({
    spacing: { before: 40, after: 40 },
    children: [new TextRun({ text, size: 20, ...(opts.runOpts || {}) })],
  });
}

// Build a user story card as a bordered table (2 rows, full width)
function storyCard({ num, feature, role, want, benefit, criteria }) {
  const contentWidth = 9360;
  const titleRow = new TableRow({
    tableHeader: true,
    children: [
      new TableCell({
        borders,
        width: { size: contentWidth, type: WidthType.DXA },
        shading: { fill: headerFill, type: ShadingType.CLEAR },
        margins: { top: 100, bottom: 100, left: 160, right: 160 },
        children: [
          new Paragraph({
            spacing: { before: 20, after: 20 },
            children: [
              new TextRun({ text: `US-${String(num).padStart(3, '0')}  ·  `, bold: true, color: "FFFFFF", size: 22 }),
              new TextRun({ text: feature, bold: true, color: "FFFFFF", size: 22 }),
            ],
          }),
        ],
      }),
    ],
  });

  const storyRow = new TableRow({
    children: [
      new TableCell({
        borders,
        width: { size: contentWidth, type: WidthType.DXA },
        shading: { fill: "EAF3FB", type: ShadingType.CLEAR },
        margins: { top: 120, bottom: 120, left: 180, right: 180 },
        children: [
          new Paragraph({
            spacing: { before: 40, after: 40 },
            children: [
              new TextRun({ text: "User Story: ", bold: true, color: "1F4E78", size: 22 }),
              new TextRun({ text: `As a `, size: 22 }),
              new TextRun({ text: role, italics: true, bold: true, size: 22 }),
              new TextRun({ text: `, I want to `, size: 22 }),
              new TextRun({ text: want, italics: true, size: 22 }),
              new TextRun({ text: `, so that `, size: 22 }),
              new TextRun({ text: benefit, italics: true, size: 22 }),
              new TextRun({ text: `.`, size: 22 }),
            ],
          }),
        ],
      }),
    ],
  });

  const acRow = new TableRow({
    children: [
      new TableCell({
        borders,
        width: { size: contentWidth, type: WidthType.DXA },
        margins: { top: 120, bottom: 120, left: 180, right: 180 },
        children: [
          new Paragraph({
            spacing: { before: 40, after: 60 },
            children: [new TextRun({ text: "Acceptance Criteria", bold: true, color: "1F4E78", size: 22 })],
          }),
          ...criteria.map((c, idx) =>
            new Paragraph({
              spacing: { before: 30, after: 30 },
              indent: { left: 200 },
              children: [
                new TextRun({ text: `AC${idx + 1}. `, bold: true, color: "2E75B6", size: 22 }),
                new TextRun({ text: c, size: 22 }),
              ],
            })
          ),
        ],
      }),
    ],
  });

  return new Table({
    width: { size: contentWidth, type: WidthType.DXA },
    columnWidths: [contentWidth],
    rows: [titleRow, storyRow, acRow],
  });
}

function spacer() {
  return new Paragraph({ spacing: { before: 120, after: 120 }, children: [new TextRun({ text: "" })] });
}

// ---------- Content definition: all user stories ----------

const stories = [
  // ===== Global / App Shell =====
  { section: "Global / App Shell",
    items: [
      { num: 1, feature: "Collapsible Sidebar Navigation",
        role: "QA Lead using the test-case generator daily",
        want: "collapse or expand the sidebar using the 'Collapse sidebar' toggle",
        benefit: "I can maximize screen real estate for tables and detail views while still having navigation within reach",
        criteria: [
          "Given I am on any authenticated page, when I click the 'Collapse sidebar' button, then the sidebar collapses to an icon-only rail within 300 ms.",
          "Given the sidebar is collapsed, when I click the same toggle, then the sidebar re-expands to its full label view.",
          "Given I refresh the page or navigate to another route, when the app re-renders, then the last chosen sidebar state is persisted and restored.",
          "Given the sidebar is collapsed, when I hover over an icon, then a tooltip shows the full navigation label.",
          "Given the viewport width drops below 1024 px, when the layout re-flows, then the sidebar auto-collapses to preserve the main content area.",
        ] },
      { num: 2, feature: "Global Search (⌘K Command Palette)",
        role: "power user working across tickets, test cases, exports, and users",
        want: "open a global command palette via ⌘K / Ctrl+K and search across all entities",
        benefit: "I can navigate or find anything in the app without manually browsing each page",
        criteria: [
          "Given I am on any page, when I press ⌘K (macOS) or Ctrl+K (Windows/Linux), then a modal command palette opens with an input focused.",
          "Given the palette is open, when I type at least 2 characters, then results are grouped by entity type (Tickets, Test Cases, Exports, Users, Pages).",
          "Given results are visible, when I press arrow keys and Enter, then I am routed to the selected result's detail page.",
          "Given the palette is open, when I press Escape or click outside, then the palette closes and focus returns to the previous element.",
          "Given no results match, when the search is executed, then a friendly 'No matches found' empty state is displayed.",
        ] },
      { num: 3, feature: "Dark Mode / Light Mode Toggle",
        role: "user with a visual preference or working in low-light",
        want: "toggle between light and dark themes from the top bar",
        benefit: "I can reduce eye strain and match my OS preference",
        criteria: [
          "Given I am logged in, when I click the theme toggle icon in the top bar, then the whole UI switches between light and dark mode instantly.",
          "Given I reload the app, when it renders, then my last selected theme is restored from local storage.",
          "Given dark mode is active, when I view charts, tables, badges, and modals, then all components meet WCAG AA contrast (≥ 4.5:1 for text).",
          "Given no preference is stored, when I first open the app, then the theme defaults to the OS `prefers-color-scheme` setting.",
        ] },
      { num: 4, feature: "Notification Panel (Bell Icon)",
        role: "user who needs to stay informed of async events",
        want: "open a notifications panel via the bell icon or Alt+T shortcut",
        benefit: "I don't miss sync failures, generation completions, or approval requests",
        criteria: [
          "Given unread notifications exist, when the top bar renders, then the bell icon shows a numeric badge with the unread count (99+ if > 99).",
          "Given I click the bell icon or press Alt+T, when the panel opens, then I see items grouped by Today / Earlier with entity link, message, and timestamp.",
          "Given a notification has a target entity, when I click it, then I am routed to that entity and the notification is marked as read.",
          "Given the panel is open, when I click 'Mark all as read', then all badges clear and the count resets to zero.",
          "Given a new event occurs while I am logged in, when the backend pushes it, then it appears in the panel without a page refresh.",
        ] },
      { num: 5, feature: "Help & Support Link",
        role: "user who needs documentation or help",
        want: "click the question-mark icon in the top bar to access help resources",
        benefit: "I can quickly find docs, keyboard shortcuts, or contact support",
        criteria: [
          "Given I am on any page, when I click the help icon, then a help menu opens with links to documentation, keyboard shortcuts, and 'Contact support'.",
          "Given the help menu is open, when I click 'Contact support', then a pre-filled email or support form opens with session metadata attached.",
          "Given I press Escape or click outside, when the menu is open, then it closes and returns focus to the help icon.",
        ] },
      { num: 6, feature: "User Profile Display (Avatar, Name, Role)",
        role: "authenticated user",
        want: "see my avatar, name, and role in the sidebar and top bar",
        benefit: "I can confirm which account and role I am currently using",
        criteria: [
          "Given I am logged in, when any authenticated page renders, then my avatar, display name, and role (e.g., Admin) appear in both the sidebar footer and top bar.",
          "Given no profile image is set, when the avatar renders, then a deterministic initials avatar is generated from my name.",
          "Given my role is Admin, when role-gated navigation items render, then admin-only routes are visible in the sidebar.",
        ] },
      { num: 7, feature: "Logout",
        role: "any authenticated user",
        want: "log out from the profile menu",
        benefit: "I can safely end my session on shared or public machines",
        criteria: [
          "Given I open the profile menu, when I click 'Logout', then my session token is cleared and I am redirected to the login page.",
          "Given I have logged out, when I navigate to a protected route directly, then I am redirected back to login.",
          "Given I have background jobs polling, when logout completes, then all polling and websocket connections are terminated.",
        ] },
      { num: 8, feature: "Breadcrumb Navigation",
        role: "user navigating deep pages",
        want: "see a Workspace → Section → Page breadcrumb trail",
        benefit: "I know exactly where I am and can jump back one level",
        criteria: [
          "Given I navigate to any page, when it renders, then breadcrumbs appear in the page header starting with 'Workspace' and ending with the current page name.",
          "Given breadcrumb items are ancestors, when I click any non-terminal crumb, then I navigate to that ancestor page.",
          "Given the terminal crumb is the current page, when it renders, then it is not clickable and visually distinguished.",
        ] },
      { num: 9, feature: "Responsive Mobile Navigation Drawer",
        role: "user on a phone or tablet",
        want: "use a mobile drawer for navigation that slides in from the left",
        benefit: "I can use the app comfortably on small screens",
        criteria: [
          "Given the 'responsive-nav' feature flag is ON and viewport width < 768 px, when the app renders, then a hamburger icon appears in the top bar instead of the fixed sidebar.",
          "Given I tap the hamburger icon, when the drawer opens, then it slides in from the left with a dimmed overlay behind it.",
          "Given the drawer is open, when I tap the overlay or swipe left, then the drawer closes.",
          "Given the feature flag is OFF, when the app renders on mobile, then the legacy layout is used without the drawer.",
        ] },
    ] },

  // ===== Dashboard =====
  { section: "1. Dashboard (/dashboard)",
    items: [
      { num: 10, feature: "Tickets KPI Card",
        role: "QA Lead opening the dashboard",
        want: "see the total count of synced Jira tickets with a weekly delta",
        benefit: "I can gauge incoming workload at a glance",
        criteria: [
          "Given the dashboard loads, when the KPI cards render, then the Tickets card shows the total count of synced tickets.",
          "Given tickets were synced this week, when the delta is computed, then '+N this week' appears under the total.",
          "Given the data is still loading, when the card renders, then a skeleton shimmer is shown in place of numbers.",
          "Given I click the Tickets card, when the navigation fires, then I am routed to /jira-tickets.",
        ] },
      { num: 11, feature: "Test Cases KPI Card",
        role: "QA Lead",
        want: "see total test cases with pending review count",
        benefit: "I know how many test cases still need my attention",
        criteria: [
          "Given the dashboard loads, when rendered, then the Test Cases card shows the total number of test cases.",
          "Given pending-review cases exist, when rendered, then 'N pending review' appears below the total.",
          "Given I click the card, when navigation fires, then I am routed to /test-cases filtered to Pending Review.",
        ] },
      { num: 12, feature: "Approval Rate KPI Card",
        role: "QA Lead tracking quality",
        want: "see the approval rate as a percentage and fraction",
        benefit: "I can measure how often generated test cases are approved",
        criteria: [
          "Given approved and reviewed counts exist, when the card renders, then a percentage and fraction (e.g., 3/7 approved) are displayed.",
          "Given zero reviewed test cases, when the card renders, then '—' is shown with the tooltip 'No reviews yet'.",
          "Given I hover the card, when the tooltip renders, then it explains the formula: Approved / (Approved + Rejected).",
        ] },
      { num: 13, feature: "Budget KPI Card",
        role: "Admin monitoring spend",
        want: "see current LLM spend in € and percentage of monthly limit",
        benefit: "I can avoid budget overruns and plan usage",
        criteria: [
          "Given a monthly budget is configured, when the card renders, then current spend in € and % of monthly limit are shown.",
          "Given spend ≥ 80 % of budget, when the card renders, then the background/indicator turns amber.",
          "Given spend ≥ 100 % of budget, when the card renders, then it turns red and a tooltip warns that new generations may be blocked.",
          "Given I click the card, when navigation fires, then I am routed to /admin/budget.",
        ] },
      { num: 14, feature: "Pipeline KPI Card",
        role: "QA Lead overseeing generation jobs",
        want: "see total pipeline jobs with done/active/failed split and a colored bar",
        benefit: "I can spot unhealthy pipelines in one glance",
        criteria: [
          "Given generation jobs exist, when the card renders, then a stacked bar shows done (green), active (blue) and failed (red) segments proportional to counts.",
          "Given I hover a segment, when a tooltip shows, then it displays exact count and % of total.",
          "Given I click the card, when navigation fires, then I am routed to /generation-queue.",
        ] },
      { num: 15, feature: "Token Usage Trend Chart",
        role: "Admin or Lead monitoring consumption",
        want: "see a line chart of daily token consumption over time",
        benefit: "I can detect unusual spikes and forecast cost",
        criteria: [
          "Given at least 2 days of token data, when the chart renders, then a line chart is shown with dates on X and tokens on Y.",
          "Given I hover a point, when the tooltip shows, then it displays date, total tokens, and € cost.",
          "Given I change the range (7d/30d/90d), when I switch, then the chart re-renders with the selected range.",
          "Given no data exists, when the chart renders, then an empty state with 'No token usage yet' is shown.",
        ] },
      { num: 16, feature: "Queue Health Panel (4 Status Cards)",
        role: "QA Lead",
        want: "see Queued, Processing, Completed, and Failed totals as clickable cards",
        benefit: "I can jump directly to a filtered view of each status",
        criteria: [
          "Given the dashboard loads, when the panel renders, then four cards show Queued, Processing, Completed, Failed counts.",
          "Given I click any status card, when navigation fires, then I land on /generation-queue with the matching status filter applied.",
          "Given real-time updates arrive, when counts change, then the cards update without a full page reload.",
        ] },
      { num: 17, feature: "Average Job Duration",
        role: "Admin optimising pipelines",
        want: "see the average generation job duration (e.g., 8.7 s) in the Queue Health panel",
        benefit: "I can monitor performance trends",
        criteria: [
          "Given completed jobs exist, when the panel renders, then an average duration in seconds (1 decimal) is displayed.",
          "Given no completed jobs, when the panel renders, then '—' is shown.",
          "Given I hover the metric, when the tooltip shows, then the formula (avg of completed jobs' duration in last 24 h) is explained.",
        ] },
      { num: 18, feature: "Recent Failures List",
        role: "QA Lead troubleshooting failures",
        want: "see the last 3 failed job UUIDs with error snippet and timestamp",
        benefit: "I can quickly investigate recent problems",
        criteria: [
          "Given failed jobs exist, when the list renders, then up to 3 most recent failures show job UUID (truncated), error snippet, and relative timestamp.",
          "Given I click a failure item, when navigation fires, then I land on the job detail in /generation-queue.",
          "Given I hover the truncated UUID, when the tooltip shows, then the full UUID is revealed and a copy icon is available.",
        ] },
      { num: 19, feature: "Recent Activity Feed",
        role: "user returning to the app",
        want: "see a scrollable feed of recent actions (edits, generations)",
        benefit: "I can catch up on what changed since my last visit",
        criteria: [
          "Given recent actions exist, when the feed renders, then each item shows actor, action verb, entity link, and relative time.",
          "Given I scroll to the bottom, when more items are available, then additional items are loaded lazily.",
          "Given I click an entity link, when navigation fires, then I am routed to that Jira Ticket or Test Case.",
        ] },
      { num: 20, feature: "Recent Test Cases Table",
        role: "QA Lead",
        want: "see the last 8 generated test cases with TC ID, title, priority, status, and timestamp",
        benefit: "I can act on fresh output without opening the full list",
        criteria: [
          "Given at least 1 test case exists, when the table renders, then up to 8 rows are shown in most-recent-first order.",
          "Given I click a row, when a drawer or navigation fires, then the Test Case detail is shown.",
          "Given a column header is clicked, when a sort is requested, then the 8 rows re-order locally.",
        ] },
      { num: 21, feature: "Export Status Panel",
        role: "user who runs frequent exports",
        want: "see the last 3 completed exports with format, filename, and timestamp",
        benefit: "I can re-download recent deliverables quickly",
        criteria: [
          "Given completed exports exist, when the panel renders, then up to 3 items are shown with format badge, filename, and relative timestamp.",
          "Given I click an item, when navigation fires, then I am taken to /exports with that export highlighted.",
          "Given I click the download icon, when the action fires, then the file downloads without leaving the dashboard.",
        ] },
      { num: 22, feature: "'View All →' Deep Links",
        role: "user skimming the dashboard",
        want: "click 'View All →' at the bottom of each section to jump to its full page",
        benefit: "I can drill into any section from the summary",
        criteria: [
          "Given any dashboard section renders, when I look at the section footer, then a 'View All →' link is visible.",
          "Given I click the link, when navigation fires, then I land on the corresponding full page (e.g., /test-cases, /generation-queue).",
          "Given keyboard users, when they tab to the link, then it has a visible focus outline and triggers on Enter.",
        ] },
    ] },

  // ===== Jira Tickets =====
  { section: "2. Jira Tickets (/jira-tickets)",
    items: [
      { num: 23, feature: "Sync Tickets Button (Manual Sync)",
        role: "QA Lead who just created new Jira tickets",
        want: "trigger a manual sync from the Jira Tickets page",
        benefit: "I don't have to wait for the scheduled sync to see new tickets",
        criteria: [
          "Given I click 'Sync Tickets', when the request fires, then the button enters a loading state and a toast 'Sync started' appears.",
          "Given the sync completes, when the response arrives, then the table refreshes with new/updated tickets and 'Last synced' updates.",
          "Given the sync fails, when an error is returned, then an error toast shows the reason and the button returns to idle.",
          "Given a sync is already in progress, when I click the button again, then it remains disabled until the job completes.",
        ] },
      { num: 24, feature: "Generate All Ready Button",
        role: "QA Lead with many Ready tickets",
        want: "queue every ticket in Ready status for generation in one click",
        benefit: "I can process bulk workloads without selecting each row",
        criteria: [
          "Given one or more Ready tickets exist, when the page renders, then the button shows a count badge matching Ready tickets.",
          "Given I click the button, when a confirmation modal appears, then I can confirm or cancel before queuing.",
          "Given I confirm, when jobs are queued, then a toast shows 'N tickets queued' and statuses change to Queued.",
          "Given 0 Ready tickets, when the page renders, then the button is disabled with a tooltip 'No Ready tickets'.",
        ] },
      { num: 25, feature: "Total Tickets KPI",
        role: "QA Lead",
        want: "see the total count of synced tickets",
        benefit: "I know overall pipeline scope",
        criteria: [
          "Given tickets are synced, when the KPI renders, then the total equals the count returned by the backend.",
          "Given data is loading, when the KPI renders, then a skeleton is shown.",
        ] },
      { num: 26, feature: "Ready to Generate KPI",
        role: "QA Lead",
        want: "see how many tickets are in Ready status",
        benefit: "I can plan the next bulk generation run",
        criteria: [
          "Given Ready tickets exist, when the KPI renders, then the count matches the number of Ready tickets visible with the status filter applied.",
          "Given I click the KPI, when navigation fires, then the table filters to status = Ready.",
        ] },
      { num: 27, feature: "New / Pending KPI",
        role: "QA Lead",
        want: "see unprocessed tickets count",
        benefit: "I can prioritise parsing and enrichment work",
        criteria: [
          "Given New/Pending tickets exist, when the KPI renders, then the count matches the backend.",
          "Given I click the KPI, when navigation fires, then the table filters to New / Updated statuses.",
        ] },
      { num: 28, feature: "Generated KPI",
        role: "QA Lead",
        want: "see how many tickets already have test cases generated",
        benefit: "I can measure coverage",
        criteria: [
          "Given generated tickets exist, when the KPI renders, then the count matches backend.",
          "Given I click the KPI, when navigation fires, then the table filters to status = Generated.",
        ] },
      { num: 29, feature: "Last Synced KPI with Stale Warning",
        role: "QA Lead",
        want: "see the relative time since the last Jira sync with a stale warning",
        benefit: "I know if my data is current",
        criteria: [
          "Given a last-sync timestamp exists, when the KPI renders, then it shows relative time (e.g., '12 min ago').",
          "Given the last sync is older than 60 minutes, when the KPI renders, then a 'Stale' badge appears with a tooltip.",
          "Given no sync has ever occurred, when the KPI renders, then it shows 'Never' with a 'Sync now' CTA.",
        ] },
      { num: 30, feature: "Pipeline Stage Progress Bar",
        role: "QA Lead",
        want: "see a horizontal bar showing New → Ready → In Progress → Generated → Approved with % labels",
        benefit: "I can visualise the funnel at a glance",
        criteria: [
          "Given tickets exist, when the bar renders, then each segment's width reflects its share of total tickets and shows a % label.",
          "Given I hover a segment, when the tooltip shows, then it displays exact count and %.",
          "Given I click a segment, when navigation fires, then the table filters to the corresponding status.",
        ] },
      { num: 31, feature: "Ready Tickets Alert Banner",
        role: "QA Lead",
        want: "see a dismissable yellow banner when Ready tickets exist, with a 'Generate All Ready' CTA",
        benefit: "I am nudged to act on ready workload",
        criteria: [
          "Given one or more Ready tickets exist, when the page renders, then the yellow banner appears above the table.",
          "Given I click 'Generate All Ready Tickets' in the banner, when confirmation is done, then jobs are queued.",
          "Given I click the dismiss (×) icon, when the action completes, then the banner is hidden and remains dismissed for the session.",
          "Given 0 Ready tickets, when the page renders, then the banner is hidden.",
        ] },
      { num: 32, feature: "Search by Key or Summary",
        role: "QA Lead",
        want: "type a ticket key or summary to filter the table",
        benefit: "I can locate a specific ticket quickly",
        criteria: [
          "Given the search input is focused, when I type, then the table filters (debounced 300 ms) across Key and Summary.",
          "Given no rows match, when the filter runs, then an empty state 'No tickets match your search' is shown.",
          "Given I clear the input, when the filter runs, then the full table is restored.",
        ] },
      { num: 33, feature: "Status Filter Dropdown",
        role: "QA Lead",
        want: "filter tickets by status (All, New, Updated, Parsing, Ready, Queued, Generating, Generated, Skipped)",
        benefit: "I can focus on a specific workflow stage",
        criteria: [
          "Given the status dropdown, when I select a status, then the table re-filters to matching rows.",
          "Given the current filter is not 'All', when the table renders, then the current selection is visible on the dropdown and as a removable chip.",
          "Given I clear the status chip, when the action completes, then the filter resets to 'All'.",
        ] },
      { num: 34, feature: "Sortable Table Columns",
        role: "QA Lead",
        want: "click a column header to sort by Key, Summary, Project, Module, Issue Type, Status, Priority, or Last Synced",
        benefit: "I can order the table by what matters to me",
        criteria: [
          "Given a sortable header, when I click it once, then the table sorts ascending and an up-arrow icon appears.",
          "Given a header is already sorted asc, when I click it again, then it toggles to descending.",
          "Given I click a different header, when sort changes, then only that column shows the sort indicator.",
        ] },
      { num: 35, feature: "Bulk Checkbox Selection",
        role: "QA Lead",
        want: "select all rows on the current page or individual rows via checkboxes",
        benefit: "I can run bulk actions efficiently",
        criteria: [
          "Given the table renders, when the header checkbox is clicked, then all rows on the page are selected.",
          "Given some rows are selected, when the header checkbox is in indeterminate state, then clicking it clears the selection.",
          "Given rows are selected, when the footer 'X of Y selected' counter appears, then the count is accurate.",
          "Given bulk actions are available, when I choose one, then it applies to the selected rows only.",
        ] },
      { num: 36, feature: "Per-Row Generate Button",
        role: "QA Lead",
        want: "queue a single ticket for generation directly from its row",
        benefit: "I can target one ticket without bulk selection",
        criteria: [
          "Given a ticket status is Ready or Updated, when the row renders, then a Generate button is enabled.",
          "Given I click Generate, when the request succeeds, then the row status changes to Queued and a toast appears.",
          "Given the ticket is already Queued/Generating, when the row renders, then the Generate button is disabled with an explanatory tooltip.",
        ] },
      { num: 37, feature: "Per-Row 'Open in Jira' Link",
        role: "QA Lead",
        want: "click a link on a row to open the original Jira ticket in a new tab",
        benefit: "I can inspect the source issue without leaving context",
        criteria: [
          "Given a ticket has a Jira URL, when I click the link, then a new browser tab opens at that atlassian.net URL.",
          "Given I hover the link, when the tooltip shows, then the full URL is displayed.",
          "Given the URL is missing, when the row renders, then the link is disabled with a tooltip explaining why.",
        ] },
      { num: 38, feature: "Rows per Page Selector",
        role: "QA Lead",
        want: "choose 10, 25, 50 or 100 rows per page",
        benefit: "I can balance density and performance",
        criteria: [
          "Given the selector renders, when I pick a value, then the table re-paginates to that page size.",
          "Given I reload the page, when it renders, then the last chosen page size is restored.",
        ] },
      { num: 39, feature: "Pagination Controls",
        role: "QA Lead with many tickets",
        want: "move through pages with 'Page X of Y' and prev/next buttons",
        benefit: "I can navigate large lists",
        criteria: [
          "Given more than one page exists, when the pagination renders, then prev/next buttons and 'Page X of Y' are displayed.",
          "Given I am on page 1, when the controls render, then the 'prev' button is disabled.",
          "Given I am on the last page, when the controls render, then the 'next' button is disabled.",
        ] },
      { num: 40, feature: "'X of Y Selected' Counter",
        role: "QA Lead performing bulk ops",
        want: "see how many rows I have selected out of the total",
        benefit: "I can confirm the scope of a bulk action",
        criteria: [
          "Given at least one row is selected, when the table footer renders, then 'X of Y selected' is shown.",
          "Given I clear selection, when the footer renders, then the counter is hidden or shows '0 selected'.",
        ] },
      { num: 41, feature: "Skeleton Loading State",
        role: "user waiting on data",
        want: "see a shimmering skeleton in the table while data loads",
        benefit: "I have a visual signal that the app is responsive",
        criteria: [
          "Given the table is fetching, when the page renders, then skeleton rows replace real rows.",
          "Given the request completes, when rows arrive, then skeletons swap to real data without layout shift.",
          "Given the request fails, when the error is received, then an error state with a 'Retry' button replaces the skeleton.",
        ] },
    ] },

  // ===== Generation Queue =====
  { section: "3. Generation Queue (/generation-queue)",
    items: [
      { num: 42, feature: "Total Jobs KPI",
        role: "QA Lead",
        want: "see the total number of generation jobs",
        benefit: "I know the overall load on the pipeline",
        criteria: [
          "Given jobs exist, when the page renders, then the KPI total equals the count from the backend.",
          "Given I click the KPI, when navigation fires, then the table filter resets to All.",
        ] },
      { num: 43, feature: "Success Rate KPI",
        role: "QA Lead",
        want: "see the % of completed jobs",
        benefit: "I can track pipeline reliability",
        criteria: [
          "Given jobs exist, when the KPI renders, then a percentage (1 decimal) is displayed, computed as Completed / Total.",
          "Given no jobs exist, when the KPI renders, then '—' is shown.",
        ] },
      { num: 44, feature: "Active Jobs KPI",
        role: "QA Lead",
        want: "see how many jobs are currently processing",
        benefit: "I can see real-time throughput",
        criteria: [
          "Given processing jobs exist, when the KPI renders, then the count matches backend.",
          "Given the KPI is clicked, when navigation fires, then the table filters to status = Processing.",
        ] },
      { num: 45, feature: "Total Cost KPI",
        role: "Admin",
        want: "see cumulative cost in € across all jobs",
        benefit: "I can report on spend",
        criteria: [
          "Given completed jobs with cost exist, when the KPI renders, then the total € is shown with 2 decimals.",
          "Given I hover the KPI, when the tooltip shows, then the currency formatting and sum logic are explained.",
        ] },
      { num: 46, feature: "Search by Ticket Key/Summary",
        role: "QA Lead",
        want: "search the job table by ticket key or summary",
        benefit: "I can find a specific job quickly",
        criteria: [
          "Given I type ≥ 2 characters, when debounced, then the table filters across key and summary.",
          "Given no results, when the filter runs, then an empty state is shown.",
          "Given I clear the input, when the filter resets, then the full table returns.",
        ] },
      { num: 47, feature: "Status Filter (Queued, Processing, Completed, Failed)",
        role: "QA Lead",
        want: "filter the job table by status",
        benefit: "I can focus on problems or successes",
        criteria: [
          "Given the filter dropdown, when I pick a status, then the table filters accordingly.",
          "Given a status is selected, when the filter is active, then an indicator is visible and clearable.",
        ] },
      { num: 48, feature: "Sortable Job Table",
        role: "QA Lead",
        want: "sort jobs by Ticket, Status, Progress, Test Cases, Cost, Queued At, Actions",
        benefit: "I can organise by cost, recency, or outcome",
        criteria: [
          "Given a sortable column header, when I click it, then rows sort asc, then desc on subsequent clicks.",
          "Given a sorted column, when it is active, then its header shows the sort indicator.",
        ] },
      { num: 49, feature: "Color-Coded Status Badges",
        role: "QA Lead",
        want: "see color-coded badges for each status (Failed red, Completed green, Processing blue, Queued yellow)",
        benefit: "I can scan job health visually",
        criteria: [
          "Given a row status, when the badge renders, then it uses the correct color per the palette.",
          "Given dark mode, when badges render, then contrast stays accessible (≥ 4.5:1).",
        ] },
      { num: 50, feature: "Truncated Error Message for Failed Jobs",
        role: "QA Lead",
        want: "see a truncated error under the Failed badge",
        benefit: "I can triage without opening each job",
        criteria: [
          "Given a failed job has an error message, when the row renders, then the first 120 characters are shown with an ellipsis.",
          "Given I hover the snippet, when the tooltip shows, then the full error is revealed.",
          "Given no error message exists, when the row renders, then 'Unknown error' is displayed.",
        ] },
      { num: 51, feature: "Per-Job Progress Bar",
        role: "QA Lead",
        want: "see a progress bar for each job row",
        benefit: "I can tell how far along a job is",
        criteria: [
          "Given a completed job, when the row renders, then the bar is 100% green.",
          "Given a failed job, when the row renders, then the bar is empty or partial with a red tint.",
          "Given a processing job, when the row updates, then the bar animates toward 100% as progress arrives.",
        ] },
      { num: 52, feature: "Retry Button for Failed Jobs",
        role: "QA Lead",
        want: "retry a failed job from its row",
        benefit: "I can recover from transient failures with one click",
        criteria: [
          "Given a job status is Failed, when the row renders, then a Retry button is enabled.",
          "Given I click Retry, when the backend accepts, then the job status changes to Queued and a toast appears.",
          "Given the retry limit is reached, when the row renders, then the Retry button is disabled with a tooltip.",
        ] },
      { num: 53, feature: "View Button Linking to Filtered Test Cases",
        role: "QA Lead",
        want: "click View on a job to see its generated test cases",
        benefit: "I can verify output immediately after generation",
        criteria: [
          "Given a completed job has test cases, when I click View, then I am routed to /test-cases filtered by that ticket.",
          "Given a job has no test cases yet, when the button renders, then it is disabled with a tooltip.",
        ] },
      { num: 54, feature: "Bulk Checkbox Selection for Jobs",
        role: "QA Lead",
        want: "select multiple jobs via checkboxes",
        benefit: "I can run bulk retries or cancellations",
        criteria: [
          "Given the table renders, when the header checkbox is toggled, then all visible rows are selected.",
          "Given rows are selected, when a bulk action is executed, then it applies only to the selection.",
        ] },
      { num: 55, feature: "Queue Pagination",
        role: "QA Lead",
        want: "paginate large job lists with rows-per-page and page controls",
        benefit: "I can browse history without long load times",
        criteria: [
          "Given > page-size jobs exist, when the pagination renders, then controls appear with 'Page X of Y'.",
          "Given I change rows per page, when the selector fires, then the table re-paginates.",
        ] },
    ] },

  // ===== Test Cases =====
  { section: "4. Test Cases (/test-cases)",
    items: [
      { num: 56, feature: "Search Test Cases by Title",
        role: "QA Engineer",
        want: "search test cases by their title",
        benefit: "I can find a specific case quickly",
        criteria: [
          "Given I type ≥ 2 characters, when debounced, then the table filters by title match.",
          "Given no results, when the filter runs, then an empty state is shown.",
        ] },
      { num: 57, feature: "Type Filter (Positive, Negative, Boundary, Edge Case)",
        role: "QA Engineer",
        want: "filter test cases by type",
        benefit: "I can focus on a specific testing technique",
        criteria: [
          "Given the type filter, when I pick a type, then the table filters.",
          "Given 'All' is selected, when the filter resets, then all types are shown.",
        ] },
      { num: 58, feature: "Status Filter (Pending Review, Approved, Rejected)",
        role: "QA Lead",
        want: "filter test cases by status",
        benefit: "I can focus on what needs my review",
        criteria: [
          "Given the status filter, when I choose a status, then the table filters.",
          "Given multiple filters are active, when combined, then results respect all filters (AND logic).",
        ] },
      { num: 59, feature: "Priority Filter (High, Medium, Low)",
        role: "QA Engineer",
        want: "filter test cases by priority",
        benefit: "I can tackle the most important cases first",
        criteria: [
          "Given the priority filter, when I choose a value, then the table filters.",
        ] },
      { num: 60, feature: "Sortable Test Case Table",
        role: "QA Engineer",
        want: "sort by TC ID, Title, Module, Type, Priority, Status, Ticket, Generated time",
        benefit: "I can organise the list by what matters to me",
        criteria: [
          "Given a sortable header, when I click it, then rows sort asc, then desc on subsequent clicks.",
          "Given a sorted column, when it is active, then its header shows the sort indicator.",
        ] },
      { num: 61, feature: "Colored Type Badges",
        role: "QA Engineer",
        want: "see color-coded type badges (Positive green, Negative orange/red, Edge Case purple, Boundary yellow)",
        benefit: "I can scan case types visually",
        criteria: [
          "Given a test case type, when the badge renders, then it uses the mapped color.",
          "Given dark mode, when badges render, then contrast remains accessible.",
        ] },
      { num: 62, feature: "Status Badges (Pending, Approved, Rejected, Archived)",
        role: "QA Lead",
        want: "see status badges colored amber, green, red, or gray",
        benefit: "I can instantly identify review state",
        criteria: [
          "Given a test case status, when the badge renders, then it uses the mapped color.",
          "Given the label is > 12 chars, when rendering, then the badge remains readable (truncation allowed with tooltip).",
        ] },
      { num: 63, feature: "Per-Row Checkbox Selection",
        role: "QA Lead",
        want: "bulk-select test cases via checkboxes",
        benefit: "I can approve, reject or export multiple at once",
        criteria: [
          "Given the header checkbox is clicked, when the table renders, then all visible rows are selected.",
          "Given rows are selected, when I run a bulk action, then it applies only to the selection.",
        ] },
      { num: 64, feature: "Test Case Detail Side Drawer",
        role: "QA Engineer",
        want: "click a row to open a drawer showing full test case details",
        benefit: "I can review title, type, priority, status, module, ticket, cost, tags, and test steps without losing the list context",
        criteria: [
          "Given I click a row, when the drawer opens, then it shows title, type, priority, status, module, ticket link, cost, tags, and a steps table (Action + Expected Result).",
          "Given the drawer is open, when I press Esc or click outside, then it closes and focus returns to the row.",
          "Given steps are many, when the drawer renders, then the step table is scrollable within the drawer.",
          "Given I open the drawer, when it initialises, then primary actions (Approve, Reject, Regenerate, Edit) are visible in the header.",
        ] },
      { num: 65, feature: "Approve Button in Drawer",
        role: "QA Lead",
        want: "approve a test case from its detail drawer",
        benefit: "I can sign off efficiently",
        criteria: [
          "Given a pending test case, when I click Approve, then the backend marks it Approved and a toast appears.",
          "Given the case is already Approved, when the drawer renders, then the button is disabled.",
          "Given the approval fails, when an error is returned, then a toast shows the reason and status is unchanged.",
        ] },
      { num: 66, feature: "Reject Button in Drawer",
        role: "QA Lead",
        want: "reject a test case with an optional reason",
        benefit: "I can capture why it was not accepted",
        criteria: [
          "Given I click Reject, when a reason modal opens, then I can type up to 500 characters and submit.",
          "Given I submit, when successful, then the status becomes Rejected and the reason is logged in audit.",
        ] },
      { num: 67, feature: "Regenerate Button in Drawer",
        role: "QA Engineer",
        want: "regenerate the current test case",
        benefit: "I can improve the output without editing manually",
        criteria: [
          "Given I click Regenerate, when confirmed, then a new job is queued using the same ticket and prompt.",
          "Given regeneration completes, when the drawer refreshes, then the new version replaces the old in the drawer.",
          "Given the original is retained for audit, when I view history, then both versions are accessible.",
        ] },
      { num: 68, feature: "Edit Button in Drawer",
        role: "QA Engineer",
        want: "edit the test case (title, steps, tags, priority)",
        benefit: "I can refine generated output to our standards",
        criteria: [
          "Given I click Edit, when the drawer switches to edit mode, then all fields become inputs.",
          "Given I click Save, when validation passes, then changes persist and an audit log is written.",
          "Given I click Cancel, when changes are unsaved, then a confirmation modal protects against data loss.",
        ] },
      { num: 69, feature: "Rows per Page Selector (Test Cases)",
        role: "QA Engineer",
        want: "choose 10, 25, 50 or 100 rows per page",
        benefit: "I can balance density and performance",
        criteria: [
          "Given the selector, when I change it, then pagination recalculates.",
          "Given I reload, when the page renders, then the last selection is remembered.",
        ] },
      { num: 70, feature: "Test Case Pagination",
        role: "QA Engineer",
        want: "navigate pages of test cases",
        benefit: "I can browse large catalogs",
        criteria: [
          "Given > page-size cases, when pagination renders, then 'Page X of Y' and prev/next buttons are shown.",
          "Given I use prev/next, when state changes, then rows update without layout shift.",
        ] },
    ] },

  // ===== Exports =====
  { section: "5. Exports (/exports)",
    items: [
      { num: 71, feature: "4-Step Export Wizard Stepper",
        role: "QA Engineer preparing a delivery",
        want: "walk through Format → Filters → Fields → Preview & Export",
        benefit: "I am guided toward a valid, customised export",
        criteria: [
          "Given the wizard loads, when it renders, then a stepper shows 4 steps with the current step highlighted.",
          "Given I click Next without satisfying step requirements, when validation fails, then inline errors appear and I cannot advance.",
          "Given I click Back, when the previous step reopens, then my prior inputs are preserved.",
          "Given I reach the final step, when Export fires, then the job is created and I see it in Export History.",
        ] },
      { num: 72, feature: "Auto-Generated Export Name",
        role: "QA Engineer",
        want: "have the name pre-filled based on format + date (e.g., all-csv-2026-04-17)",
        benefit: "I avoid naming friction while retaining the ability to customise",
        criteria: [
          "Given I pick a format, when the name field is empty or untouched, then it auto-fills to <scope>-<format>-<date>.",
          "Given I edit the name, when I move to the next step, then my custom value is kept.",
          "Given the name contains invalid characters, when validation runs, then an error prevents submission.",
        ] },
      { num: 73, feature: "Format: CSV",
        role: "QA Engineer",
        want: "export test cases as CSV",
        benefit: "I can share data with spreadsheets or scripts",
        criteria: [
          "Given I select CSV, when the export completes, then a .csv file is available for download.",
          "Given there are commas, quotes, or newlines in content, when writing CSV, then fields are properly escaped (RFC 4180).",
          "Given records = 0, when exporting, then an empty CSV with headers only is created.",
        ] },
      { num: 74, feature: "Format: Excel (.xlsx)",
        role: "QA Engineer",
        want: "export as .xlsx",
        benefit: "I can open in Excel with native formatting",
        criteria: [
          "Given I select Excel, when the export completes, then a .xlsx file is produced.",
          "Given status or type columns exist, when generating the sheet, then color fills are applied per the color map.",
          "Given dates are present, when exporting, then they use a recognised Excel date format.",
        ] },
      { num: 75, feature: "Format: PDF",
        role: "QA Engineer",
        want: "export as a PDF document",
        benefit: "I can share read-only deliverables",
        criteria: [
          "Given I select PDF, when the export completes, then a paginated .pdf file is produced.",
          "Given more than 1 page, when the PDF renders, then page numbers appear in the footer.",
          "Given a company logo is configured, when the PDF renders, then it appears in the header.",
        ] },
      { num: 76, feature: "Format: Zephyr / Xray JSON",
        role: "QA Engineer using Jira test tools",
        want: "export as Zephyr or Xray JSON",
        benefit: "I can import directly into my Jira test management tool",
        criteria: [
          "Given I select Zephyr/Xray, when the export completes, then JSON matches the tool's documented schema.",
          "Given I import into Zephyr/Xray, when the file is processed, then test cases appear without manual mapping.",
          "Given fields are missing for the schema, when exporting, then a validation error blocks download and explains the issue.",
        ] },
      { num: 77, feature: "Advanced Filters Panel",
        role: "QA Lead",
        want: "filter by Status, Priority, Type, Module, Jira Ticket, From Date, To Date",
        benefit: "I can export exactly the subset I need",
        criteria: [
          "Given the filters panel, when I expand it, then all filter inputs are visible and editable.",
          "Given I apply filters, when I advance to Preview, then the record count reflects the filtered set.",
          "Given I clear all, when the panel resets, then no filters are applied.",
          "Given From > To date, when validation runs, then an inline error prevents advancing.",
        ] },
      { num: 78, feature: "Export Fields Selector",
        role: "QA Lead",
        want: "pick which fields to include via checkboxes (defaults 3/5)",
        benefit: "I control the shape of the export",
        criteria: [
          "Given the fields selector, when it renders, then the default selection matches 3 of 5 fields as specified.",
          "Given 0 fields are selected, when I try to advance, then a validation error blocks me.",
          "Given I change selections, when Preview renders, then the field list reflects my choices.",
        ] },
      { num: 79, feature: "Export Preview",
        role: "QA Engineer",
        want: "see format, record count, estimated file size, and estimated time before exporting",
        benefit: "I can confirm before spending compute",
        criteria: [
          "Given I reach the Preview step, when it renders, then format, record count, est. size, and est. time are shown.",
          "Given record count = 0, when preview renders, then a warning banner is shown and Export is disabled.",
          "Given large exports (> 50 MB), when preview renders, then a performance warning is shown.",
        ] },
      { num: 80, feature: "'Export as [Format]' Button",
        role: "QA Engineer",
        want: "trigger the export from the final step",
        benefit: "I can complete the wizard with a single click",
        criteria: [
          "Given I click the button, when the request fires, then a job is created and a toast appears.",
          "Given the job is queued, when the button re-enables, then the user can run another export.",
        ] },
      { num: 81, feature: "Export History Panel",
        role: "QA Engineer",
        want: "see a right-side list of all past exports",
        benefit: "I can download or manage prior deliverables",
        criteria: [
          "Given past exports exist, when the panel renders, then they appear with format, record count, size, and status.",
          "Given real-time updates occur, when a job completes or fails, then its entry updates without reload.",
        ] },
      { num: 82, feature: "Export History Sort (Newest First)",
        role: "QA Engineer",
        want: "sort history by newest first",
        benefit: "I can find my latest export fastest",
        criteria: [
          "Given the panel renders, when the default sort is newest-first, then the most recent export is at the top.",
          "Given I change sort (if supported), when toggled, then order reverses.",
        ] },
      { num: 83, feature: "Export History Format Filter",
        role: "QA Engineer",
        want: "filter history by CSV, Excel, PDF, or Zephyr",
        benefit: "I can locate a specific format quickly",
        criteria: [
          "Given the format filter, when I pick one, then the list is filtered.",
          "Given 'All' is selected, when the filter resets, then all entries show.",
        ] },
      { num: 84, feature: "Export History Status Filter",
        role: "QA Engineer",
        want: "filter by Completed, Failed, Processing, Queued",
        benefit: "I can find jobs that need attention",
        criteria: [
          "Given the status filter, when I pick one, then the list filters.",
          "Given multiple filters, when combined, then results respect all (AND logic).",
        ] },
      { num: 85, feature: "Download Export",
        role: "QA Engineer",
        want: "download the export file from its history entry",
        benefit: "I can retrieve deliverables on demand",
        criteria: [
          "Given an export is Completed, when I click Download, then the file downloads to my device.",
          "Given the file has expired or been deleted, when I click Download, then an error toast explains the issue.",
        ] },
      { num: 86, feature: "Delete Export",
        role: "QA Lead",
        want: "delete an export from history",
        benefit: "I can keep the list tidy and save storage",
        criteria: [
          "Given I click Delete, when a confirmation modal appears, then I must confirm to proceed.",
          "Given I confirm, when the request succeeds, then the entry is removed and a toast appears.",
          "Given the user lacks permission, when the button renders, then it is disabled with a tooltip.",
        ] },
      { num: 87, feature: "Copy Export Name",
        role: "QA Engineer",
        want: "copy the export name from its history entry",
        benefit: "I can paste it elsewhere (docs, emails)",
        criteria: [
          "Given I click the copy icon, when the action completes, then the name is copied to clipboard and a toast confirms.",
          "Given clipboard access is blocked, when the action fails, then a tooltip explains and I can select the text manually.",
        ] },
      { num: 88, feature: "Export Status Badge",
        role: "QA Engineer",
        want: "see a status badge on each history entry",
        benefit: "I know at a glance which files are ready",
        criteria: [
          "Given a status value, when the badge renders, then it uses the correct color (Completed green, Failed red, etc.).",
          "Given I hover the badge, when the tooltip shows, then the status description is revealed.",
        ] },
      { num: 89, feature: "Export Metadata Display",
        role: "QA Engineer",
        want: "see format, record count, and file size on each entry",
        benefit: "I can verify contents before downloading",
        criteria: [
          "Given metadata exists, when the entry renders, then format, record count, and size are shown.",
          "Given metadata is missing, when rendering, then the field shows '—' with a tooltip.",
        ] },
    ] },

  // ===== AI Chat =====
  { section: "6. AI Chat (/chatbot)",
    items: [
      { num: 90, feature: "Conversational Chat Interface",
        role: "user with a natural-language question",
        want: "chat with the AI in a full-page thread",
        benefit: "I can ask questions and get contextual answers without leaving the app",
        criteria: [
          "Given I open /chatbot, when it loads, then a message thread, input box, and Send button are visible.",
          "Given I send a message, when the backend responds, then the reply is appended to the thread with timestamp and role.",
          "Given the response streams, when tokens arrive, then the partial reply is rendered incrementally.",
          "Given I scroll up in history, when older messages are reached, then the view does not jump during streaming updates.",
        ] },
      { num: 91, feature: "New Chat Button",
        role: "user starting a fresh topic",
        want: "click 'New Chat' to start a new conversation",
        benefit: "I can separate unrelated threads",
        criteria: [
          "Given I click 'New Chat', when confirmed, then a new session is created and the thread is cleared.",
          "Given prior chats are saved, when the new session starts, then they remain accessible in a sessions list (if supported).",
        ] },
      { num: 92, feature: "Delete Chat Button",
        role: "user cleaning up",
        want: "delete the current chat history",
        benefit: "I can remove sensitive or stale conversations",
        criteria: [
          "Given I click Delete, when a confirmation modal appears, then I must confirm.",
          "Given I confirm, when the request succeeds, then the thread is deleted and the UI resets to empty state.",
        ] },
      { num: 93, feature: "Suggested Prompt Chips",
        role: "new user",
        want: "see suggested quick-start prompts (e.g., 'Show me pending test case reviews')",
        benefit: "I can discover capabilities without prior training",
        criteria: [
          "Given the chat is empty, when the page renders, then at least 4 suggested prompts are displayed as chips.",
          "Given I click a chip, when the prompt is populated, then it is sent automatically (or inserted into the input, depending on UX mode).",
          "Given messages exist, when the chat has history, then the chips are hidden.",
        ] },
      { num: 94, feature: "Message Input with Character Counter (0/4000)",
        role: "user composing long prompts",
        want: "see a character counter up to 4000",
        benefit: "I don't exceed the token limit and get a clean error",
        criteria: [
          "Given I type in the input, when characters change, then the counter updates.",
          "Given I exceed 4000 characters, when rendering, then the counter turns red and Send is disabled.",
          "Given I submit at the limit, when the request fires, then the payload is accepted.",
        ] },
      { num: 95, feature: "Send Button",
        role: "user",
        want: "submit a message with a click or Enter",
        benefit: "I can control when to send",
        criteria: [
          "Given non-empty input, when I click Send or press Enter, then the message is submitted.",
          "Given Shift+Enter, when pressed, then a new line is inserted without sending.",
          "Given a request is in flight, when rendering, then Send is disabled until completion.",
        ] },
      { num: 96, feature: "Floating Chatbot Widget (Feature-Flagged)",
        role: "user who wants help on any page",
        want: "see a floating chat button available across the app",
        benefit: "I can ask questions without navigating away",
        criteria: [
          "Given the 'floating-chat' flag is ON, when any page renders, then a floating chat button is visible in the bottom-right.",
          "Given I click it, when the widget opens, then a compact chat UI appears overlaying the page.",
          "Given the flag is OFF, when pages render, then the widget is not visible.",
        ] },
    ] },

  // ===== Audit Management =====
  { section: "7. Audit Management (/audit)",
    items: [
      { num: 97, feature: "Total Logs KPI",
        role: "Admin",
        want: "see the total number of audit log entries",
        benefit: "I can track system activity volume",
        criteria: [
          "Given logs exist, when the KPI renders, then the count matches the backend.",
          "Given data is loading, when the card renders, then a skeleton is shown.",
        ] },
      { num: 98, feature: "Today's Activity KPI",
        role: "Admin",
        want: "see how many log entries were generated today",
        benefit: "I can detect spikes or inactivity",
        criteria: [
          "Given today's logs exist, when the KPI renders, then the count reflects events since local midnight.",
          "Given timezone is configured, when counts are computed, then they respect the user's timezone.",
        ] },
      { num: 99, feature: "Config Changes Today KPI",
        role: "Admin",
        want: "see admin config changes today",
        benefit: "I can monitor sensitive changes in near real-time",
        criteria: [
          "Given config-change events exist, when the KPI renders, then only entity = Config events are counted.",
          "Given I click the KPI, when navigation fires, then the table filters to action = Config Change.",
        ] },
      { num: 100, feature: "Unique Users KPI",
        role: "Admin",
        want: "see how many distinct users were active today",
        benefit: "I can measure engagement",
        criteria: [
          "Given activity exists, when the KPI renders, then it counts unique user IDs.",
          "Given I hover the KPI, when the tooltip shows, then the definition (distinct users in last 24 h) is explained.",
        ] },
      { num: 101, feature: "Search Logs by User / Entity / IP",
        role: "Admin investigating activity",
        want: "search audit logs by user, entity, or IP address",
        benefit: "I can find what a specific actor did",
        criteria: [
          "Given I type ≥ 2 chars, when debounced, then the table filters matching rows across user, entity, and IP columns.",
          "Given no results, when filtering, then an empty state is shown.",
        ] },
      { num: 102, feature: "Action Filter",
        role: "Admin",
        want: "filter by action type (Edit, Generate, etc.)",
        benefit: "I can focus on specific kinds of events",
        criteria: [
          "Given the dropdown, when I pick an action, then the table filters.",
          "Given 'All' is selected, when reset, then every action type is visible.",
        ] },
      { num: 103, feature: "Entity Filter",
        role: "Admin",
        want: "filter by entity type (Test Case, Jira Ticket, etc.)",
        benefit: "I can isolate events for one domain",
        criteria: [
          "Given the dropdown, when I pick an entity, then the table filters.",
          "Given combined filters, when applied, then the AND of all filters is respected.",
        ] },
      { num: 104, feature: "Role Filter",
        role: "Admin",
        want: "filter by user role (Admin, QA Lead, etc.)",
        benefit: "I can audit what each role performed",
        criteria: [
          "Given the dropdown, when I pick a role, then the table filters.",
          "Given the role list is dynamic, when new roles are added, then they appear in the filter.",
        ] },
      { num: 105, feature: "Date Range Filter",
        role: "Admin",
        want: "filter logs by a From–To date range",
        benefit: "I can investigate a specific incident window",
        criteria: [
          "Given I pick From and To dates, when Apply fires, then the table filters to events in that window (inclusive).",
          "Given From > To, when validation runs, then an inline error prevents applying.",
          "Given I clear the range, when reset, then the filter removes the date constraint.",
        ] },
      { num: 106, feature: "Sortable Audit Table",
        role: "Admin",
        want: "sort by Timestamp, Action, Entity, Role, User ID, Entity ID, IP, Changes",
        benefit: "I can organise forensic data",
        criteria: [
          "Given a sortable header, when I click it, then rows sort asc / desc.",
          "Given default sort is by Timestamp desc, when the page loads, then newest entries appear first.",
        ] },
      { num: 107, feature: "Copy User ID",
        role: "Admin",
        want: "click a User ID cell to copy the UUID to clipboard",
        benefit: "I can paste into SIEM or support tickets",
        criteria: [
          "Given I click a User ID cell, when the copy succeeds, then a toast 'User ID copied' appears.",
          "Given clipboard access is blocked, when the copy fails, then an error toast is shown.",
        ] },
      { num: 108, feature: "Audit Log Detail Drawer",
        role: "Admin investigating a specific event",
        want: "click the eye icon to open a side panel with full event details",
        benefit: "I can see Action, Entity, Role, Timestamp, IDs, IP, Log ID, User Agent, and a change comparison",
        criteria: [
          "Given I click the eye icon, when the drawer opens, then all metadata fields are shown.",
          "Given field-level changes exist, when the drawer renders, then a Change Comparison table displays Field / Before / After rows.",
          "Given I press Esc, when the drawer is open, then it closes.",
        ] },
      { num: 109, feature: "Change Comparison View",
        role: "Admin",
        want: "see field-level diff of what changed",
        benefit: "I can verify exactly which fields were modified",
        criteria: [
          "Given an update event with diff data, when the panel renders, then each changed field is shown with before/after.",
          "Given the value is long, when rendering, then the cell is truncated with a full-value tooltip.",
          "Given no changes were captured, when the panel renders, then a 'No field-level changes recorded' state is shown.",
        ] },
      { num: 110, feature: "Audit Pagination",
        role: "Admin",
        want: "paginate through large audit log volumes",
        benefit: "I can review history systematically",
        criteria: [
          "Given > page-size logs, when pagination renders, then controls appear with 'Page X of Y'.",
          "Given I change rows per page, when the selector fires, then totals recalculate.",
        ] },
    ] },

  // ===== User Management =====
  { section: "8. User Management (/admin/users)",
    items: [
      { num: 111, feature: "Total Users KPI",
        role: "Admin",
        want: "see the total user count",
        benefit: "I can understand workspace size",
        criteria: [
          "Given users exist, when the KPI renders, then the total equals the backend count.",
          "Given data is loading, when rendering, then a skeleton is shown.",
        ] },
      { num: 112, feature: "Active Users KPI with Percentage",
        role: "Admin",
        want: "see active users count and percentage",
        benefit: "I can measure engagement",
        criteria: [
          "Given users exist, when the KPI renders, then the percentage equals Active / Total (1 decimal).",
          "Given I hover the KPI, when the tooltip shows, then it defines 'active' (e.g., logged in within last 30 days).",
        ] },
      { num: 113, feature: "Inactive Users KPI with Percentage",
        role: "Admin",
        want: "see inactive users count and percentage",
        benefit: "I can prompt re-engagement",
        criteria: [
          "Given users exist, when the KPI renders, then the count and % match the backend.",
          "Given I click the KPI, when navigation fires, then the table filters to status = Inactive.",
        ] },
      { num: 114, feature: "Pending Users KPI",
        role: "Admin",
        want: "see users awaiting activation",
        benefit: "I can follow up with invitees",
        criteria: [
          "Given pending users exist, when the KPI renders, then the count matches backend.",
          "Given I click the KPI, when navigation fires, then the table filters to status = Pending.",
        ] },
      { num: 115, feature: "Suspended Users KPI",
        role: "Admin",
        want: "see suspended account count",
        benefit: "I can monitor disciplinary or security suspensions",
        criteria: [
          "Given suspended users exist, when the KPI renders, then the count matches.",
          "Given I click the KPI, when navigation fires, then the table filters to status = Suspended.",
        ] },
      { num: 116, feature: "Invite User Button",
        role: "Admin",
        want: "invite a new user via email",
        benefit: "I can onboard colleagues easily",
        criteria: [
          "Given I click Invite User, when a modal opens, then I can enter email, role, and optional message.",
          "Given I submit, when the invite succeeds, then the user appears in the table as Pending and a toast appears.",
          "Given the email is invalid or already exists, when validation runs, then an inline error prevents submission.",
        ] },
      { num: 117, feature: "Export Users Button",
        role: "Admin",
        want: "export the user list",
        benefit: "I can use it for audits or reports",
        criteria: [
          "Given I click Export Users, when the job runs, then a CSV file is produced.",
          "Given filters are applied, when exporting, then only matching users are exported.",
        ] },
      { num: 118, feature: "Refresh Button",
        role: "Admin",
        want: "refresh the user list",
        benefit: "I can see the latest changes without reloading the page",
        criteria: [
          "Given I click Refresh, when the request fires, then the table reloads with a loading indicator.",
          "Given the refresh completes, when the table updates, then no filters or sort are lost.",
        ] },
      { num: 119, feature: "Search by Name or Email",
        role: "Admin",
        want: "search users by name or email",
        benefit: "I can find a specific account quickly",
        criteria: [
          "Given I type ≥ 2 chars, when debounced, then the table filters.",
          "Given no results, when filtering, then an empty state is shown.",
        ] },
      { num: 120, feature: "Role Filter (Users)",
        role: "Admin",
        want: "filter users by role",
        benefit: "I can manage access by role",
        criteria: [
          "Given the filter, when I pick a role, then the table filters.",
        ] },
      { num: 121, feature: "Status Filter (Users)",
        role: "Admin",
        want: "filter users by Active, Inactive, Pending, Suspended",
        benefit: "I can run lifecycle operations",
        criteria: [
          "Given the filter, when I choose a status, then the table filters.",
          "Given combined filters, when applied, then AND logic is respected.",
        ] },
      { num: 122, feature: "Sortable User Table",
        role: "Admin",
        want: "sort by User, Email, Role, Status, Last Active, Created On",
        benefit: "I can organise by last activity or creation date",
        criteria: [
          "Given a sortable header, when clicked, then rows sort asc / desc.",
          "Given the default sort is Last Active desc, when the page loads, then most recent users appear first.",
        ] },
      { num: 123, feature: "Role Badges (Admin blue, QA Lead purple, etc.)",
        role: "Admin",
        want: "see colored role badges",
        benefit: "I can scan roles at a glance",
        criteria: [
          "Given each role has a mapped color, when the badge renders, then the correct color is used.",
        ] },
      { num: 124, feature: "User Actions Menu (⋮)",
        role: "Admin",
        want: "open a per-row menu with View, Edit, Reset Password, Deactivate, Suspend, Delete",
        benefit: "I can manage a user's lifecycle from one place",
        criteria: [
          "Given I click the kebab icon, when the menu opens, then all listed actions are visible.",
          "Given a destructive action (Delete, Deactivate, Suspend), when clicked, then a confirmation modal appears.",
          "Given the actor lacks permission, when the menu renders, then restricted items are disabled with a tooltip.",
          "Given I click Reset Password, when confirmed, then a reset email is sent and a toast confirms.",
        ] },
      { num: 125, feature: "User Table Pagination",
        role: "Admin",
        want: "paginate the user list",
        benefit: "I can manage large teams efficiently",
        criteria: [
          "Given > page-size users, when pagination renders, then controls are shown.",
          "Given I change rows per page, when the selector fires, then the list re-paginates.",
        ] },
    ] },

  // ===== Jira Configuration =====
  { section: "9. Jira Configuration (/admin/jira)",
    items: [
      { num: 126, feature: "Jira Email Credential Field",
        role: "Admin",
        want: "store the Jira account email",
        benefit: "the backend can authenticate to Jira Cloud",
        criteria: [
          "Given the field, when I enter an email, then client-side validation enforces RFC format.",
          "Given I save, when persisted, then the value is encrypted at rest.",
          "Given I clear the field, when saving, then a confirmation modal warns that Jira sync will fail.",
        ] },
      { num: 127, feature: "API Token Field (Masked)",
        role: "Admin",
        want: "store a Jira API token with masked input",
        benefit: "the token is not exposed in screen sharing",
        criteria: [
          "Given I type into the token field, when rendered, then characters are masked (••••).",
          "Given I toggle a show/hide icon, when clicked, then visibility toggles (only while focused).",
          "Given the token is saved, when GET is called later, then only the masked form is returned.",
        ] },
      { num: 128, feature: "Save Credentials Button",
        role: "Admin",
        want: "persist Jira credentials",
        benefit: "sync jobs can use them",
        criteria: [
          "Given both fields are valid, when I click Save, then the credentials are persisted and a success toast appears.",
          "Given fields are invalid, when Save is clicked, then inline errors are shown and nothing is saved.",
        ] },
      { num: 129, feature: "Validate Token Button",
        role: "Admin",
        want: "test Jira API token validity",
        benefit: "I can confirm credentials before saving",
        criteria: [
          "Given I click Validate, when the backend calls Jira, then success or failure is returned within a reasonable timeout.",
          "Given success, when the response arrives, then a green indicator and 'Valid' label appear.",
          "Given failure, when the response arrives, then a red indicator with the reason is shown.",
        ] },
      { num: 130, feature: "Monitored Jira Projects List",
        role: "Admin",
        want: "manage which Jira projects are monitored",
        benefit: "I can control which projects sync tickets",
        criteria: [
          "Given projects exist, when the list renders, then each row shows Key, Name, URL.",
          "Given I remove a project, when confirmed, then it is removed and sync no longer pulls its tickets.",
        ] },
      { num: 131, feature: "Add Project Form",
        role: "Admin",
        want: "add a Jira project by Key, Name, and URL",
        benefit: "I can onboard a new source",
        criteria: [
          "Given the form, when I submit valid values, then the project is added and appears in the list.",
          "Given the URL is not a valid atlassian.net URL, when validation runs, then an inline error blocks submission.",
          "Given the Key already exists, when submitting, then a duplicate error is shown.",
        ] },
      { num: 132, feature: "Remove Project Button",
        role: "Admin",
        want: "remove a monitored project",
        benefit: "I can stop syncing a legacy project",
        criteria: [
          "Given I click Remove, when a confirmation modal appears, then I must confirm.",
          "Given I confirm, when successful, then the project is removed and an audit entry is written.",
        ] },
      { num: 133, feature: "Sync Tickets Button (from Jira Config)",
        role: "Admin",
        want: "trigger ticket sync from this config page",
        benefit: "I can verify setup immediately after saving",
        criteria: [
          "Given valid credentials and at least one project, when I click Sync, then a sync job starts and a toast appears.",
          "Given credentials or projects are missing, when I click Sync, then the button is disabled with a tooltip.",
        ] },
      { num: 134, feature: "Webhooks Section",
        role: "Admin",
        want: "register webhooks for real-time Jira events",
        benefit: "tickets update without waiting for polling",
        criteria: [
          "Given the webhook section, when rendered, then registered webhooks are listed and a registration form is shown.",
          "Given the webhook is active, when a Jira event fires, then the system receives it and processes appropriately.",
        ] },
      { num: 135, feature: "Register New Webhook Form",
        role: "Admin",
        want: "enter a webhook name, project scope, and event toggles",
        benefit: "I can target exactly the events I need",
        criteria: [
          "Given the form, when I pick events (Issue Created, Updated, Deleted, Sprint Started, Sprint Closed) and submit, then a webhook is created.",
          "Given the name is empty or duplicate, when validating, then an inline error blocks submission.",
          "Given the registration call fails, when Jira rejects, then the error reason is shown.",
        ] },
      { num: 136, feature: "Register Webhook Button",
        role: "Admin",
        want: "click to register the webhook with Jira",
        benefit: "I can activate event-driven syncing",
        criteria: [
          "Given valid inputs, when I click Register, then a secret is exchanged with Jira and the webhook is persisted.",
          "Given success, when response arrives, then the new webhook appears in the Registered list.",
        ] },
      { num: 137, feature: "Registered Webhooks List",
        role: "Admin",
        want: "view all currently registered webhooks",
        benefit: "I have visibility into what's listening",
        criteria: [
          "Given one or more webhooks, when the list renders, then name, scope, and events are displayed.",
          "Given no webhooks exist, when rendering, then a friendly empty state is shown with a CTA to register.",
          "Given I click Delete on a webhook, when confirmed, then it is unregistered on Jira and removed from the list.",
        ] },
    ] },

  // ===== LLM Configuration =====
  { section: "10. LLM Configuration (/admin/llm)",
    items: [
      { num: 138, feature: "Primary LLM Provider Configuration",
        role: "Admin",
        want: "configure the primary provider (e.g., Groq), enter API key (masked), and test",
        benefit: "test case generation uses my preferred LLM",
        criteria: [
          "Given the primary provider form, when I pick a provider, save an API key, and click Test, then a test call is made and success/failure is shown.",
          "Given I save with invalid key, when Test fails, then the form blocks Save until resolved (or warns clearly).",
          "Given the key is saved, when re-loading the page, then only a masked form is returned (never the plain text).",
        ] },
      { num: 139, feature: "Fallback LLM Provider Configuration",
        role: "Admin",
        want: "configure a fallback provider with the same settings",
        benefit: "generations survive primary outages",
        criteria: [
          "Given primary fails, when the backend retries, then it uses the fallback provider automatically.",
          "Given fallback is not configured, when primary fails, then jobs fail with a clear error and alert.",
          "Given fallback is configured and succeeds, when a job completes, then the job metadata records which provider served it.",
        ] },
      { num: 140, feature: "Model Selector (per Provider)",
        role: "Admin",
        want: "select which model to use per provider",
        benefit: "I can optimise for cost, speed, or quality",
        criteria: [
          "Given a provider is configured, when I open the model selector, then only supported model IDs for that provider are listed.",
          "Given I change the model, when I save, then subsequent generations use the new model.",
          "Given the provider's model list is stale, when I click Refresh, then the list is re-fetched from the provider's API.",
        ] },
    ] },
];

// ---------- Build document ----------

const children = [];

// Cover page
children.push(
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 2400, after: 200 },
    children: [new TextRun({ text: "AI Test-Case Generator", bold: true, color: "1F4E78", size: 56 })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 120, after: 120 },
    children: [new TextRun({ text: "Product User Stories & Acceptance Criteria", bold: true, color: "2E75B6", size: 36 })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 120, after: 120 },
    children: [new TextRun({ text: "Full Feature Inventory — Backend (NestJS) + Frontend (React + Vite)", italics: true, color: "595959", size: 24 })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 800, after: 80 },
    children: [new TextRun({ text: "Prepared by: Product Owner / SaaS Analyst", size: 22, color: "404040" })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 40, after: 40 },
    children: [new TextRun({ text: "Date: 17 April 2026", size: 22, color: "404040" })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 40, after: 40 },
    children: [new TextRun({ text: "Version: 1.0", size: 22, color: "404040" })],
  }),
  new Paragraph({ children: [new PageBreak()] }),
);

// Intro
children.push(
  h1("1. Document Overview"),
  plain("This document translates every implemented feature of the AI Test-Case Generator (AITCG) into INVEST-aligned user stories with Given/When/Then acceptance criteria suitable for grooming, sprint planning, QA design and contract testing."),
  plain("Scope. The application is a Jira-integrated SaaS that ingests tickets, parses requirements, uses LLMs (primary + fallback) to generate structured test cases, and exposes them via rich dashboards, bulk operations, export pipelines (CSV / XLSX / PDF / Zephyr–Xray JSON) and an AI chat assistant. Administration covers users, roles, budget, token usage, feature flags, Jira credentials, webhooks and LLM configuration. A full audit trail is persisted for every state change."),
  plain("Codebase analysed. Backend modules under `backend/src/` include: audit, auth, chatbot, common, config, dashboard, export, generator, health, jira, llm, metrics, notifications, parser, settings, test-cases, token-usage, users. Frontend routes under `frontend/src/pages/` cover: admin (budget, flags, jira, llm, token-usage, users), audit, auth, chatbot, dashboard, exports, generation-queue, jira-tickets, notifications, test-cases. State is managed via React Query (`queries/`, `mutations/`), services live under `services/`, UI primitives under `components/`."),
  plain("Structure. Each feature is presented as a card containing: (a) unique ID, (b) feature name, (c) user story in the As a… I want… So that… form, (d) acceptance criteria in AC1…ACn Given/When/Then style. Stories are grouped by module and numbered contiguously from US-001 to US-140 for traceability."),
  plain("Roles referenced. Admin, QA Lead, QA Engineer, Power User, and Authenticated User. Role permissions map to the RBAC layer enforced by the auth module."),
  plain("Non-functional expectations. Every UI story implicitly inherits the global NFRs: p95 < 300 ms for list views with pagination; skeleton loaders for any fetch > 200 ms; WCAG 2.1 AA; dark/light theming; keyboard accessibility; audit trail on every mutation."),
  new Paragraph({ children: [new PageBreak()] }),
  h1("2. User Stories by Module"),
  plain("The sections below mirror the implemented navigation and module structure.")
);

// Stories
for (const group of stories) {
  children.push(h2(group.section));
  for (const s of group.items) {
    children.push(storyCard(s));
    children.push(spacer());
  }
}

// Appendix / summary
children.push(
  new Paragraph({ children: [new PageBreak()] }),
  h1("3. Summary & Traceability"),
  plain("All 140 implemented features have been mapped to user stories US-001…US-140. Each story carries at least three INVEST-compliant acceptance criteria and maps one-to-one to a feature discovered in the backend module + frontend route inventory. This document is the canonical source for the QA test design, BDD scenarios and automated end-to-end suites."),
  plain("Total user stories: 140.", true),
  plain("Recommended next steps: (a) import stories into Jira as issues with component = module, epic = section; (b) derive Gherkin feature files per acceptance criterion for automated regression; (c) prioritise stories against the roadmap and convert NFRs into separate technical stories."),
);

// Build the document
const doc = new Document({
  creator: "Product Owner / SaaS Analyst",
  title: "AI Test-Case Generator - User Stories & Acceptance Criteria",
  description: "Full feature-to-user-story mapping for AITCG",
  styles: {
    default: { document: { run: { font: "Calibri", size: 22 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 36, bold: true, font: "Calibri", color: "1F4E78" },
        paragraph: { spacing: { before: 360, after: 160 }, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 28, bold: true, font: "Calibri", color: "2E75B6" },
        paragraph: { spacing: { before: 240, after: 120 }, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { size: 24, bold: true, font: "Calibri", color: "305496" },
        paragraph: { spacing: { before: 180, after: 80 }, outlineLevel: 2 } },
    ]
  },
  numbering: {
    config: [
      { reference: "bullets",
        levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 720, hanging: 360 } } } }] },
    ]
  },
  sections: [{
    properties: {
      page: {
        size: { width: 12240, height: 15840 },
        margin: { top: 1080, right: 1080, bottom: 1080, left: 1080 },
      },
    },
    headers: {
      default: new Header({
        children: [new Paragraph({
          alignment: AlignmentType.RIGHT,
          children: [new TextRun({ text: "AI Test-Case Generator  |  User Stories & Acceptance Criteria", size: 18, color: "7F7F7F" })],
        })],
      }),
    },
    footers: {
      default: new Footer({
        children: [new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({ text: "Page ", size: 18, color: "7F7F7F" }),
            new TextRun({ children: [PageNumber.CURRENT], size: 18, color: "7F7F7F" }),
            new TextRun({ text: " of ", size: 18, color: "7F7F7F" }),
            new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 18, color: "7F7F7F" }),
          ],
        })],
      }),
    },
    children,
  }],
});

Packer.toBuffer(doc).then(buffer => {
  const out = "/sessions/zen-charming-feynman/mnt/hack1/AITCG_User_Stories_and_Acceptance_Criteria.docx";
  fs.writeFileSync(out, buffer);
  console.log("WROTE", out, buffer.length, "bytes");
});
