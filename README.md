# MMM-TodoistSimple

A lightweight MagicMirror module for Todoist that **properly respects manual sort order**.

## Why This Module?

The existing MMM-Todoist module uses the Sync API which doesn't preserve manual task ordering. This module uses the **REST API v2** which returns tasks in their natural display order - exactly as you see them in the Todoist app.

## Features

- **Correct sort order** - Tasks display in the same order as your Todoist app
- **Completed task celebration** - Recently completed tasks show crossed out with a checkmark
- **Keep until midnight option** - Show completed tasks all day, clear at midnight
- **Customizable text sizes** - Separate font sizes for tasks and due dates
- **Priority colors** - Visual indicators for task priority (red/orange/blue/gray)
- **Smart due dates** - Shows "Today", "Tomorrow", weekday names, or dates
- **Fade effect** - Optional fade for long task lists
- **No dependencies** - Uses native fetch (Node 18+)

## Installation

```bash
cd ~/MagicMirror/modules
git clone https://github.com/SrirachaNinja/MMM-TodoistSimple.git
```

No `npm install` required.

## Configuration

Add to your `config.js`:

```javascript
{
    module: "MMM-TodoistSimple",
    position: "top_center",
    header: "Todo",
    config: {
        accessToken: "YOUR_TODOIST_API_TOKEN",
        projectId: "YOUR_PROJECT_ID",

        // Optional settings (defaults shown)
        maximumEntries: 10,
        showDueDate: true,
        showPriority: true,

        // Completed tasks
        showCompleted: true,
        completedDuration: 300000,      // 5 minutes (in ms)
        completedUntilMidnight: false,  // Set true to keep all day

        // Text sizing
        taskFontSize: "1.0em",
        dueDateFontSize: "0.8em",

        // Updates
        updateInterval: 60000,          // 1 minute

        // Fade effect
        fade: true,
        fadePoint: 0.25,
        fadeMinimumOpacity: 0.25
    }
}
```

## Getting Your Todoist Credentials

### API Token
1. Go to [Todoist Settings > Integrations](https://todoist.com/app/settings/integrations)
2. Scroll to "Developer" section
3. Copy your API token

### Project ID
1. Open your project in Todoist web app
2. Look at the URL: `https://todoist.com/app/project/XXXXXXXXXX`
3. The number is your project ID

## Styling

You can customize the appearance with CSS. The module uses the class `todoist-simple`. Example custom CSS:

```css
.todoist-simple {
    max-width: 1100px;
    text-align: left;
}
```

## Comparison with MMM-Todoist

| Feature | MMM-Todoist | MMM-TodoistSimple |
|---------|-------------|-------------------|
| API | Sync API v9 | REST API v2 |
| Manual sort order | Broken | Works correctly |
| Code size | ~23KB | ~8KB |
| Dependencies | request, showdown | None |
| Multi-project | Yes | No (single project) |
| Subtasks | Yes | No |
| Markdown | Yes | No |

## License

MIT
