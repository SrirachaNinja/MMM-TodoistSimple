/* MMM-TodoistSimple
 * A lightweight MagicMirror module for Todoist that respects manual sort order
 * Uses REST API v2 which returns tasks in display order
 */

Module.register("MMM-TodoistSimple", {
    defaults: {
        // Required
        accessToken: "",
        projectId: "",

        // Display
        maximumEntries: 10,
        showDueDate: true,
        showPriority: true,

        // Completed tasks celebration
        showCompleted: true,
        completedDuration: 300000, // 5 minutes in ms
        completedUntilMidnight: false, // Keep completed tasks until midnight

        // Text sizing
        taskFontSize: "1.0em",
        dueDateFontSize: "0.8em",

        // Updates
        updateInterval: 60000, // 1 minute

        // Fade effect
        fade: true,
        fadePoint: 0.25,
        fadeMinimumOpacity: 0.25
    },

    // Track state
    tasks: [],
    previousTaskIds: null,
    completedTasks: [],
    loaded: false,
    error: null,

    start: function() {
        var self = this;
        Log.info("Starting module: " + this.name);

        this.previousTaskIds = new Set();

        if (!this.config.accessToken) {
            this.error = "Missing accessToken in config";
            return;
        }
        if (!this.config.projectId) {
            this.error = "Missing projectId in config";
            return;
        }

        this.fetchTasks();
        setInterval(function() { self.fetchTasks(); }, this.config.updateInterval);

        // Cleanup completed tasks periodically
        setInterval(function() { self.cleanupCompletedTasks(); }, 10000);
    },

    fetchTasks: function() {
        this.sendSocketNotification("FETCH_TASKS", {
            accessToken: this.config.accessToken,
            projectId: this.config.projectId
        });
    },

    socketNotificationReceived: function(notification, payload) {
        if (notification === "TASKS_RESULT") {
            this.detectCompletedTasks(payload);
            this.tasks = payload.slice(0, this.config.maximumEntries);
            this.previousTaskIds = new Set();
            for (var i = 0; i < payload.length; i++) {
                this.previousTaskIds.add(payload[i].id);
            }
            this.loaded = true;
            this.error = null;
            this.updateDom();
        } else if (notification === "FETCH_ERROR") {
            this.error = payload;
            this.updateDom();
        }
    },

    detectCompletedTasks: function(newTasks) {
        if (!this.config.showCompleted || !this.previousTaskIds || this.previousTaskIds.size === 0) return;

        var newTaskIds = new Set();
        for (var i = 0; i < newTasks.length; i++) {
            newTaskIds.add(newTasks[i].id);
        }

        // Find tasks that were in previous list but not in new list
        var self = this;
        this.previousTaskIds.forEach(function(oldId) {
            if (!newTaskIds.has(oldId)) {
                // Find the task data from our current tasks array
                var completedTask = null;
                for (var j = 0; j < self.tasks.length; j++) {
                    if (self.tasks[j].id === oldId) {
                        completedTask = self.tasks[j];
                        break;
                    }
                }
                if (completedTask) {
                    self.completedTasks.push({
                        task: completedTask,
                        completedAt: Date.now()
                    });
                }
            }
        });
    },

    cleanupCompletedTasks: function() {
        var self = this;
        var now = Date.now();
        var before = this.completedTasks.length;

        this.completedTasks = this.completedTasks.filter(function(ct) {
            if (self.config.completedUntilMidnight) {
                // Keep until midnight: check if completed today
                var completedDate = new Date(ct.completedAt);
                var today = new Date();
                return completedDate.getDate() === today.getDate() &&
                       completedDate.getMonth() === today.getMonth() &&
                       completedDate.getFullYear() === today.getFullYear();
            } else {
                // Use duration-based cleanup
                return (now - ct.completedAt) < self.config.completedDuration;
            }
        });

        if (this.completedTasks.length !== before) {
            this.updateDom();
        }
    },

    getDom: function() {
        var self = this;
        var wrapper = document.createElement("div");
        wrapper.className = "todoist-simple";

        if (this.error) {
            wrapper.innerHTML = '<div class="error">Todoist: ' + this.error + '</div>';
            return wrapper;
        }

        if (!this.loaded) {
            wrapper.innerHTML = '<div class="loading dimmed light small">Loading Todoist...</div>';
            return wrapper;
        }

        var allTasks = [];

        // Add completed tasks first (celebration display)
        for (var i = 0; i < this.completedTasks.length; i++) {
            var ct = this.completedTasks[i];
            var completedTask = Object.assign({}, ct.task, { isCompleted: true });
            allTasks.push(completedTask);
        }

        // Add active tasks
        for (var j = 0; j < this.tasks.length; j++) {
            var task = this.tasks[j];
            var activeTask = Object.assign({}, task, { isCompleted: false });
            allTasks.push(activeTask);
        }

        if (allTasks.length === 0) {
            wrapper.innerHTML = '<div class="dimmed light small">No tasks</div>';
            return wrapper;
        }

        var table = document.createElement("table");
        table.className = "small";

        var totalTasks = allTasks.length;
        var fadeStart = Math.floor(totalTasks * this.config.fadePoint);

        for (var k = 0; k < allTasks.length; k++) {
            var currentTask = allTasks[k];
            var row = document.createElement("tr");
            row.className = "task-row" + (currentTask.isCompleted ? " completed" : "");

            // Apply fade effect
            if (this.config.fade && k >= fadeStart) {
                var fadeStep = (1 - this.config.fadeMinimumOpacity) / (totalTasks - fadeStart);
                var opacity = 1 - (k - fadeStart) * fadeStep;
                row.style.opacity = Math.max(opacity, this.config.fadeMinimumOpacity);
            }

            // Priority indicator
            if (this.config.showPriority) {
                var priorityCell = document.createElement("td");
                priorityCell.className = "priority priority-" + currentTask.priority;
                priorityCell.innerHTML = currentTask.isCompleted ? "&#10003;" : "&#9679;";
                row.appendChild(priorityCell);
            } else if (currentTask.isCompleted) {
                var checkCell = document.createElement("td");
                checkCell.className = "checkmark";
                checkCell.innerHTML = "&#10003;";
                row.appendChild(checkCell);
            }

            // Task content
            var contentCell = document.createElement("td");
            contentCell.className = "task-content";
            contentCell.style.fontSize = this.config.taskFontSize;
            contentCell.textContent = currentTask.content;
            row.appendChild(contentCell);

            // Due date
            if (this.config.showDueDate && currentTask.due && !currentTask.isCompleted) {
                var dueCell = document.createElement("td");
                dueCell.className = "due-date";
                dueCell.style.fontSize = this.config.dueDateFontSize;

                var formatted = this.formatDueDate(currentTask.due);
                dueCell.textContent = formatted.text;
                dueCell.classList.add(formatted.className);
                row.appendChild(dueCell);
            }

            table.appendChild(row);
        }

        wrapper.appendChild(table);
        return wrapper;
    },

    formatDueDate: function(due) {
        var dueDate = new Date(due.date);
        var today = new Date();
        today.setHours(0, 0, 0, 0);

        var tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        var dueDateOnly = new Date(dueDate);
        dueDateOnly.setHours(0, 0, 0, 0);

        var diffDays = Math.floor((dueDateOnly - today) / (1000 * 60 * 60 * 24));

        if (diffDays < 0) {
            return { text: "Overdue", className: "overdue" };
        } else if (diffDays === 0) {
            return { text: "Today", className: "today" };
        } else if (diffDays === 1) {
            return { text: "Tomorrow", className: "tomorrow" };
        } else if (diffDays < 7) {
            var weekday = dueDate.toLocaleDateString("en-US", { weekday: "long" });
            return { text: weekday, className: "this-week" };
        } else {
            var formatted = dueDate.toLocaleDateString("en-US", {
                month: "short",
                day: "numeric"
            });
            return { text: formatted, className: "future" };
        }
    },

    getStyles: function() {
        return ["MMM-TodoistSimple.css"];
    }
});
